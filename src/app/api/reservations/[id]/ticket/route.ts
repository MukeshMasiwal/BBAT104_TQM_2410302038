import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";
import { isCustomerOnly } from "@/lib/rbac";
import { DomainError } from "@/lib/parking-service";
import {
  buildReservationQrPayload,
  generateReservationQrDataUrl,
  generateReservationQrPngBuffer,
  generateReservationQrToken,
  generateReservationTicketPdf,
  getReservationTicketEligibility,
  RESERVATION_ARRIVAL_INSTRUCTIONS,
  type ReservationTicketData,
} from "@/lib/reservation-qr";

const uuidSchema = z.string().uuid();

/**
 * Authenticated, ownership-enforced reservation QR ticket endpoint (`GET /api/reservations/[id]/ticket`).
 * Supports `?format=json` (preview), `?format=png` (scannable PNG image), and `?format=pdf` (printable A5 PDF).
 * - Strictly blocks cross-customer access (`403`).
 * - Blocks cancelled, expired, completed, no-show, or unconfirmed reservations (`409`).
 * - Idempotent read-only downloads: repeated downloads never create duplicate reservations.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requirePermission("M04_RESERVATIONS", "view");
    const isCustomer = isCustomerOnly(user.roles);
    const { id } = await context.params;

    if (!uuidSchema.safeParse(id).success) {
      throw new DomainError("Invalid reservation ID", "INVALID_ID", 400);
    }

    const { searchParams } = new URL(request.url);
    const format = (searchParams.get("format") || "json").toLowerCase();
    if (!["json", "png", "pdf"].includes(format)) {
      throw new DomainError("Unsupported ticket format. Use json, png, or pdf.", "INVALID_FORMAT", 400);
    }

    const reservation = await prisma.reservation.findUnique({
      where: { id },
      include: {
        customer: true,
        vehicle: { include: { category: true } },
        location: true,
        slot: true,
      },
    });

    if (!reservation) {
      throw new DomainError("Reservation not found", "RESERVATION_NOT_FOUND", 404);
    }

    // Strict ownership or facility-scope authorization
    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!ownCustomer || reservation.customerId !== ownCustomer.id) {
        throw new AuthorizationError(
          "Forbidden: you are not authorized to view or download another customer's reservation QR ticket",
          403
        );
      }
    } else {
      const scope = await getUserScopeContext(user);
      assertLocationAccess(scope, reservation.locationId);
    }

    // Auto-expire elapsed CONFIRMED reservations before issuing any ticket
    const now = new Date();
    let effectiveStatus = reservation.status;
    if (reservation.status === "CONFIRMED" && reservation.endTime < now) {
      await prisma.reservation.update({
        where: { id: reservation.id },
        data: { status: "EXPIRED" },
      });
      effectiveStatus = "EXPIRED";
    }

    const eligibility = getReservationTicketEligibility(
      { status: effectiveStatus, endTime: reservation.endTime },
      now
    );
    if (!eligibility.eligible) {
      return NextResponse.json(
        {
          error: eligibility.reason || "QR ticket is unavailable for this reservation status.",
          eligible: false,
          status: effectiveStatus,
        },
        { status: 409 }
      );
    }

    // Ensure token exists (backfills pre-migration rows without creating duplicates)
    let qrToken = reservation.qrToken;
    if (!qrToken) {
      qrToken = generateReservationQrToken();
      await prisma.reservation.update({
        where: { id: reservation.id },
        data: { qrToken },
      });
    }

    const qrPayload = buildReservationQrPayload(qrToken);
    const ticketData: ReservationTicketData = {
      id: reservation.id,
      reservationCode: reservation.reservationCode,
      status: effectiveStatus,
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
      instructions: RESERVATION_ARRIVAL_INSTRUCTIONS,
    };

    const safeFileBase = `ParkFlow-Reservation-${reservation.reservationCode}`;

    if (format === "png") {
      const pngBuffer = await generateReservationQrPngBuffer(qrPayload);
      return new NextResponse(new Uint8Array(pngBuffer), {
        status: 200,
        headers: {
          "Content-Type": "image/png",
          "Content-Disposition": `attachment; filename="${safeFileBase}.png"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    if (format === "pdf") {
      const pngBuffer = await generateReservationQrPngBuffer(qrPayload);
      const pdfBytes = await generateReservationTicketPdf(ticketData, pngBuffer);
      return new NextResponse(Buffer.from(pdfBytes), {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${safeFileBase}.pdf"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    const qrDataUrl = await generateReservationQrDataUrl(qrPayload);
    return NextResponse.json(
      {
        eligible: true,
        ticket: {
          ...ticketData,
          qrDataUrl,
        },
      },
      {
        status: 200,
        headers: { "Cache-Control": "private, no-store" },
      }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
