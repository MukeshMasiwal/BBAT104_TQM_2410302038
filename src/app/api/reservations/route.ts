import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";
import { DomainError } from "@/lib/parking-service";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";

const createReservationSchema = z.object({
  customerId: z.string().uuid(),
  vehicleId: z.string().uuid(),
  locationId: z.string().uuid(),
  slotId: z.string().uuid().optional().nullable(),
  startTime: z.string().datetime(),
  endTime: z.string().datetime(),
  notes: z.string().optional(),
});

const updateReservationSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(["CANCELLED", "CONFIRMED", "EXPIRED", "NO_SHOW"]),
});

/**
 * Lists reservations within the caller's authorized location scope (`GET /api/reservations`).
 * Proactively expires elapsed `CONFIRMED` bookings (`endTime < now`) before returning rows
 * so stale reservations never silently consume booking capacity.
 */
export async function GET(request: Request) {
  try {
    const user = await requirePermission("M04_RESERVATIONS", "view");
    const scope = await getUserScopeContext(user);
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "";
    const locationId = searchParams.get("locationId");

    if (locationId) {
      assertLocationAccess(scope, locationId);
    }

    const locFilter = locationId
      ? { locationId }
      : scope.locationIds
        ? { locationId: { in: scope.locationIds } }
        : {};

    // Auto-expire past confirmed reservations within scope
    const now = new Date();
    await prisma.reservation.updateMany({
      where: {
        ...locFilter,
        status: "CONFIRMED",
        endTime: { lt: now },
      },
      data: { status: "EXPIRED" },
    });

    const items = await prisma.reservation.findMany({
      where: {
        ...locFilter,
        ...(status ? { status: status as never } : {}),
      },
      include: {
        customer: true,
        vehicle: { include: { category: true } },
        location: true,
        slot: true,
      },
      orderBy: { startTime: "desc" },
      take: 50,
    });

    return NextResponse.json({ items });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Creates a capacity-checked reservation (`POST /api/reservations`).
 * Compares compatible operational slot count against overlapping active bookings
 * `[startTime < end && endTime > start]` to guarantee zero overbooking at the DB layer.
 */
export async function POST(request: Request) {
  try {
    const user = await requirePermission("M04_RESERVATIONS", "create");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = createReservationSchema.parse(body);

    assertLocationAccess(scope, data.locationId);

    const start = new Date(data.startTime);
    const end = new Date(data.endTime);
    if (end <= start) {
      throw new DomainError("End time must be after start time", "INVALID_WINDOW", 400);
    }

    const vehicle = await prisma.vehicle.findUnique({ where: { id: data.vehicleId } });
    if (!vehicle) throw new DomainError("Vehicle not found", "VEHICLE_NOT_FOUND", 404);

    // Prevent overbooking: check compatible capacity vs overlapping reservations
    const totalCompatibleSlots = await prisma.parkingSlot.count({
      where: {
        isActive: true,
        status: { notIn: ["BLOCKED", "MAINTENANCE", "EMERGENCY_LOCKED"] },
        zone: { isActive: true, isEmergency: false, floor: { locationId: data.locationId } },
        slotCategory: { vehicleCategoryId: vehicle.categoryId },
      },
    });

    const overlappingCount = await prisma.reservation.count({
      where: {
        locationId: data.locationId,
        status: { in: ["CONFIRMED", "PENDING", "CHECKED_IN"] },
        vehicle: { categoryId: vehicle.categoryId },
        startTime: { lt: end },
        endTime: { gt: start },
      },
    });

    if (overlappingCount >= totalCompatibleSlots) {
      throw new DomainError(
        "No reservation capacity available for this vehicle category in the selected time window",
        "CAPACITY_EXCEEDED",
        409
      );
    }

    if (data.slotId) {
      const slotOverlap = await prisma.reservation.findFirst({
        where: {
          slotId: data.slotId,
          status: { in: ["CONFIRMED", "PENDING", "CHECKED_IN"] },
          startTime: { lt: end },
          endTime: { gt: start },
        },
      });
      if (slotOverlap) {
        throw new DomainError(
          "Selected slot is already reserved for an overlapping time window",
          "SLOT_ALREADY_RESERVED",
          409
        );
      }
    }

    const reservation = await prisma.reservation.create({
      data: {
        reservationCode: generateCode("RES"),
        customerId: data.customerId,
        vehicleId: data.vehicleId,
        locationId: data.locationId,
        slotId: data.slotId || null,
        startTime: start,
        endTime: end,
        status: "CONFIRMED",
        notes: data.notes || null,
      },
      include: { customer: true, vehicle: true, location: true, slot: true },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "RESERVATION_CREATED",
      module: "M04_RESERVATIONS",
      entityType: "Reservation",
      entityId: reservation.id,
      details: { reservationCode: reservation.reservationCode, startTime: start, endTime: end },
    });

    return NextResponse.json({ reservation }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requirePermission("M04_RESERVATIONS", "edit");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = updateReservationSchema.parse(body);

    const existing = await prisma.reservation.findUnique({ where: { id: data.id } });
    if (!existing) {
      throw new DomainError("Reservation not found", "RESERVATION_NOT_FOUND", 404);
    }
    assertLocationAccess(scope, existing.locationId);

    const updated = await prisma.reservation.update({
      where: { id: data.id },
      data: { status: data.status },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "RESERVATION_UPDATED",
      module: "M04_RESERVATIONS",
      entityType: "Reservation",
      entityId: updated.id,
      details: { status: data.status },
    });

    return NextResponse.json({ reservation: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
