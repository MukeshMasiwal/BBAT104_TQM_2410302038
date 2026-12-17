import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";
import { DomainError } from "@/lib/parking-service";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";
import { isCustomerOnly } from "@/lib/rbac";
import {
  buildReservationQrPayload,
  generateReservationQrDataUrl,
  generateReservationQrToken,
  getReservationTicketEligibility,
  RESERVATION_ARRIVAL_INSTRUCTIONS,
} from "@/lib/reservation-qr";

const createReservationSchema = z.object({
  customerId: z.string().uuid().optional(),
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
 * Lists reservations within the caller's authorized location/ownership scope (`GET /api/reservations`).
 * Customers receive strictly their own reservations; staff receive scoped location reservations.
 */
export async function GET(request: Request) {
  try {
    const user = await requirePermission("M04_RESERVATIONS", "view");
    const isCustomer = isCustomerOnly(user.roles);
    const scope = isCustomer
      ? { level: "GLOBAL" as const, locationIds: null, zoneIds: null }
      : await getUserScopeContext(user);
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "";
    const locationId = searchParams.get("locationId");

    if (locationId && !isCustomer) {
      assertLocationAccess(scope, locationId);
    }

    let ownerFilter: Record<string, unknown> = {};
    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!ownCustomer) {
        return NextResponse.json({ items: [] });
      }
      ownerFilter = { customerId: ownCustomer.id };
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
        ...ownerFilter,
        status: "CONFIRMED",
        endTime: { lt: now },
      },
      data: { status: "EXPIRED" },
    });

    const items = await prisma.reservation.findMany({
      where: {
        ...locFilter,
        ...ownerFilter,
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

    // Expose eligibility metadata without leaking raw qrToken in list responses
    const enrichedItems = items.map((item) => {
      const { qrToken: _hiddenToken, ...safeItem } = item;
      void _hiddenToken;
      const eligibility = getReservationTicketEligibility(item, now);
      return {
        ...safeItem,
        ticketEligible: eligibility.eligible,
        ticketUnavailableReason: eligibility.reason ?? null,
      };
    });

    return NextResponse.json({ items: enrichedItems });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Creates a capacity-checked reservation (`POST /api/reservations`).
 * Enforces strict backend vehicle & customer ownership checks for Customer accounts
 * to prevent cross-customer vehicle access via direct API requests.
 */
export async function POST(request: Request) {
  try {
    const user = await requirePermission("M04_RESERVATIONS", "create");
    const isCustomer = isCustomerOnly(user.roles);
    const scope = isCustomer
      ? { level: "GLOBAL" as const, locationIds: null, zoneIds: null }
      : await getUserScopeContext(user);
    const body = await request.json();
    const data = createReservationSchema.parse(body);

    if (!isCustomer) {
      assertLocationAccess(scope, data.locationId);
    }

    const start = new Date(data.startTime);
    const end = new Date(data.endTime);
    if (end <= start) {
      throw new DomainError("End time must be after start time", "INVALID_WINDOW", 400);
    }
    if (end <= new Date()) {
      throw new DomainError("Reservation end time must be in the future", "INVALID_WINDOW", 400);
    }

    const vehicle = await prisma.vehicle.findUnique({ where: { id: data.vehicleId } });
    if (!vehicle) throw new DomainError("Vehicle not found", "VEHICLE_NOT_FOUND", 404);

    let resolvedCustomerId: string;
    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!ownCustomer) {
        throw new AuthorizationError(
          "Forbidden: customer profile is required before creating reservations",
          403
        );
      }
      if (data.customerId && data.customerId !== ownCustomer.id) {
        throw new AuthorizationError(
          "Forbidden: cannot create a reservation for another customer account",
          403
        );
      }
      if (!vehicle.customerId || vehicle.customerId !== ownCustomer.id) {
        throw new AuthorizationError(
          "Forbidden: you can only create reservations for vehicles belonging to your own account",
          403
        );
      }
      resolvedCustomerId = ownCustomer.id;
    } else {
      if (!data.customerId) {
        throw new DomainError("Customer is required", "CUSTOMER_REQUIRED", 400);
      }
      resolvedCustomerId = data.customerId;
    }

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

    const qrToken = generateReservationQrToken();
    const reservation = await prisma.reservation.create({
      data: {
        reservationCode: generateCode("RES"),
        qrToken,
        customerId: resolvedCustomerId,
        vehicleId: data.vehicleId,
        locationId: data.locationId,
        slotId: data.slotId || null,
        startTime: start,
        endTime: end,
        status: "CONFIRMED",
        notes: data.notes || null,
      },
      include: {
        customer: true,
        vehicle: { include: { category: true } },
        location: true,
        slot: true,
      },
    });

    const qrPayload = buildReservationQrPayload(qrToken);
    const qrDataUrl = await generateReservationQrDataUrl(qrPayload);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      locationId: data.locationId,
      action: "RESERVATION_CREATED",
      module: "M04_RESERVATIONS",
      entityType: "Reservation",
      entityId: reservation.id,
      details: { reservationCode: reservation.reservationCode, startTime: start, endTime: end },
    });

    const { qrToken: _omitted, ...safeReservation } = reservation;
    void _omitted;

    return NextResponse.json(
      {
        reservation: {
          ...safeReservation,
          ticketEligible: true,
          ticketUnavailableReason: null,
        },
        ticket: {
          id: reservation.id,
          reservationCode: reservation.reservationCode,
          status: reservation.status,
          customerName: reservation.customer.fullName,
          vehicleRegistrationNumber: reservation.vehicle.registrationNumber,
          vehicleCategoryName: reservation.vehicle.category.name,
          locationName: reservation.location.name,
          locationCode: reservation.location.code,
          locationAddress: reservation.location.address,
          slotNumber: reservation.slot?.slotNumber ?? null,
          startTime: reservation.startTime.toISOString(),
          endTime: reservation.endTime.toISOString(),
          qrPayload,
          qrDataUrl,
          instructions: RESERVATION_ARRIVAL_INSTRUCTIONS,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requirePermission("M04_RESERVATIONS", "edit");
    const isCustomer = isCustomerOnly(user.roles);
    const scope = isCustomer
      ? { level: "GLOBAL" as const, locationIds: null, zoneIds: null }
      : await getUserScopeContext(user);
    const body = await request.json();
    const data = updateReservationSchema.parse(body);

    const existing = await prisma.reservation.findUnique({ where: { id: data.id } });
    if (!existing) {
      throw new DomainError("Reservation not found", "RESERVATION_NOT_FOUND", 404);
    }

    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!ownCustomer || existing.customerId !== ownCustomer.id) {
        throw new AuthorizationError(
          "Forbidden: you can only modify your own reservations",
          403
        );
      }
    } else {
      assertLocationAccess(scope, existing.locationId);
    }

    const updated = await prisma.reservation.update({
      where: { id: data.id },
      data: { status: data.status },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      locationId: existing.locationId,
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
