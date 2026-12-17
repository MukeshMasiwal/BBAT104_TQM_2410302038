import { NextResponse } from "next/server";
import { z } from "zod";
import QRCode from "qrcode";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";
import { DomainError, processVehicleEntry } from "@/lib/parking-service";
import { recordAuditLog } from "@/lib/audit";
import { parseReservationQrPayload } from "@/lib/reservation-qr";

const verifyReservationQrSchema = z.object({
  qrPayload: z.string().min(5, "Reservation QR payload is required"),
  gateId: z.string().uuid().optional(),
  checkIn: z.boolean().optional().default(false),
});

/**
 * Verifies a customer's Reservation QR token against PostgreSQL and optionally checks
 * the vehicle into the facility (`POST /api/reservations/verify`).
 * - Strictly restricted to roles with `M03_ENTRY_EXIT: create` (Cashier only).
 * - Rejects tampered/unknown tokens (`400`/`404`), cancelled or expired bookings (`409`),
 *   wrong-facility scans (`403`), ownership mismatches (`403`), and duplicate active stays (`409`).
 */
export async function POST(request: Request) {
  try {
    const user = await requirePermission("M03_ENTRY_EXIT", "create");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = verifyReservationQrSchema.parse(body);

    const qrToken = parseReservationQrPayload(data.qrPayload);
    if (!qrToken) {
      throw new DomainError(
        "Invalid reservation QR code format. Expected a valid ParkFlow reservation QR pass.",
        "INVALID_RESERVATION_QR",
        400
      );
    }

    const reservation = await prisma.reservation.findUnique({
      where: { qrToken },
      include: {
        customer: true,
        vehicle: { include: { category: true } },
        location: true,
        slot: true,
      },
    });

    if (!reservation) {
      throw new DomainError(
        "Reservation QR code not recognized in database.",
        "RESERVATION_NOT_FOUND",
        404
      );
    }

    // Enforce facility location scope
    assertLocationAccess(scope, reservation.locationId);

    // Enforce customer-vehicle ownership integrity
    if (reservation.vehicle.customerId && reservation.vehicle.customerId !== reservation.customerId) {
      throw new AuthorizationError(
        "Forbidden: reservation vehicle does not match booking customer ownership",
        403
      );
    }

    const now = new Date();
    if (reservation.status === "CONFIRMED" && reservation.endTime < now) {
      await prisma.reservation.update({
        where: { id: reservation.id },
        data: { status: "EXPIRED" },
      });
      throw new DomainError(
        `Reservation ${reservation.reservationCode} has expired and cannot be used for entry.`,
        "RESERVATION_EXPIRED",
        409
      );
    }

    if (reservation.status === "CANCELLED") {
      throw new DomainError(
        `Reservation ${reservation.reservationCode} was cancelled and cannot be used for entry.`,
        "RESERVATION_CANCELLED",
        409
      );
    }

    if (reservation.status === "EXPIRED") {
      throw new DomainError(
        `Reservation ${reservation.reservationCode} has expired and cannot be used for entry.`,
        "RESERVATION_EXPIRED",
        409
      );
    }

    if (reservation.status === "CHECKED_IN") {
      throw new DomainError(
        `Reservation ${reservation.reservationCode} has already been checked in.`,
        "RESERVATION_ALREADY_USED",
        409
      );
    }

    if (reservation.status !== "CONFIRMED") {
      throw new DomainError(
        `Reservation ${reservation.reservationCode} is ${reservation.status} and cannot be used for entry.`,
        "RESERVATION_INVALID_STATUS",
        409
      );
    }

    // Prevent duplicate active parking sessions for the same vehicle
    const existingActive = await prisma.parkingSession.findFirst({
      where: {
        vehicleId: reservation.vehicleId,
        status: { in: ["ACTIVE", "PAYMENT_PENDING", "PAID"] },
      },
    });
    if (existingActive) {
      throw new DomainError(
        `Vehicle ${reservation.vehicle.registrationNumber} already has an active parking session (${existingActive.sessionCode}). Duplicate active sessions are not allowed.`,
        "DUPLICATE_ACTIVE_SESSION",
        409
      );
    }

    if (data.checkIn) {
      const entryResult = await processVehicleEntry({
        registrationNumber: reservation.vehicle.registrationNumber,
        vehicleCategoryId: reservation.vehicle.categoryId,
        locationId: reservation.locationId,
        gateId: data.gateId,
        preferredSlotId: reservation.slotId ?? undefined,
        reservationId: reservation.id,
        operatorId: user.id,
        operatorEmail: user.email,
      });

      const qrDataUrl = await QRCode.toDataURL(entryResult.ticket.qrPayload, {
        width: 240,
        margin: 2,
      });

      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        locationId: reservation.locationId,
        action: "RESERVATION_QR_CHECKIN",
        module: "M03_ENTRY_EXIT",
        entityType: "Reservation",
        entityId: reservation.id,
        details: {
          reservationCode: reservation.reservationCode,
          sessionCode: entryResult.session.sessionCode,
          vehicle: reservation.vehicle.registrationNumber,
          slot: entryResult.slot.slotNumber,
        },
      });

      return NextResponse.json(
        {
          valid: true,
          checkedIn: true,
          reservation: {
            id: reservation.id,
            reservationCode: reservation.reservationCode,
            status: "CHECKED_IN",
            customerName: reservation.customer.fullName,
            vehicleRegistrationNumber: reservation.vehicle.registrationNumber,
            vehicleCategoryName: reservation.vehicle.category.name,
            locationName: reservation.location.name,
            locationCode: reservation.location.code,
          },
          ...entryResult,
          qrDataUrl,
        },
        { status: 201 }
      );
    }

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      locationId: reservation.locationId,
      action: "RESERVATION_QR_VERIFIED",
      module: "M03_ENTRY_EXIT",
      entityType: "Reservation",
      entityId: reservation.id,
      details: {
        reservationCode: reservation.reservationCode,
        vehicle: reservation.vehicle.registrationNumber,
      },
    });

    return NextResponse.json({
      valid: true,
      checkedIn: false,
      reservation: {
        id: reservation.id,
        reservationCode: reservation.reservationCode,
        status: reservation.status,
        customerName: reservation.customer.fullName,
        vehicleRegistrationNumber: reservation.vehicle.registrationNumber,
        vehicleCategoryId: reservation.vehicle.categoryId,
        vehicleCategoryName: reservation.vehicle.category.name,
        locationId: reservation.locationId,
        locationName: reservation.location.name,
        locationCode: reservation.location.code,
        slotId: reservation.slotId,
        slotNumber: reservation.slot?.slotNumber ?? null,
        startTime: reservation.startTime.toISOString(),
        endTime: reservation.endTime.toISOString(),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
