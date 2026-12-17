import "dotenv/config";
import assert from "node:assert/strict";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import { prisma } from "../../src/lib/prisma";
import {
  buildReservationQrPayload,
  generateReservationQrPngBuffer,
  generateReservationQrToken,
  generateReservationTicketPdf,
  getReservationTicketEligibility,
  parseReservationQrPayload,
  RESERVATION_ARRIVAL_INSTRUCTIONS,
} from "../../src/lib/reservation-qr";
import { authorizeVehicleExit, processVehicleEntry } from "../../src/lib/parking-service";
import { generateCode } from "../../src/lib/utils";

async function runReservationQrIntegration() {
  const customerUser = await prisma.user.findUniqueOrThrow({
    where: { email: "customer@parkflow.local" },
    include: { customerProfile: true },
  });
  assert.ok(customerUser.customerProfile, "Seeded customer profile required");
  const customer = customerUser.customerProfile;

  const cashier = await prisma.user.findUniqueOrThrow({
    where: { email: "cashier@parkflow.local" },
  });
  const locMain = await prisma.parkingLocation.findUniqueOrThrow({
    where: { code: "LOC-MAIN" },
  });
  const vehicle = await prisma.vehicle.findUniqueOrThrow({
    where: { registrationNumber: "DL01AB1234" },
    include: { category: true },
  });

  // 1. Create a real confirmed reservation with secure QR token
  const qrToken = generateReservationQrToken();
  const reservation = await prisma.reservation.create({
    data: {
      reservationCode: generateCode("RES"),
      qrToken,
      customerId: customer.id,
      vehicleId: vehicle.id,
      locationId: locMain.id,
      startTime: new Date(Date.now() + 15 * 60000),
      endTime: new Date(Date.now() + 3 * 3600000),
      status: "CONFIRMED",
    },
  });

  try {
    // 2. Build QR PNG & decode via jsQR; confirm zero PII/passwords/DB UUID
    const qrPayload = buildReservationQrPayload(qrToken);
    assert.ok(!qrPayload.includes(customer.fullName), "QR payload must not contain customer name");
    assert.ok(!qrPayload.includes(customer.phone), "QR payload must not contain phone");
    assert.ok(!qrPayload.includes(reservation.id), "QR payload must not expose internal DB UUID");

    const pngBuf = await generateReservationQrPngBuffer(qrPayload);
    const png = PNG.sync.read(pngBuf);
    const decoded = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
    assert.ok(decoded, "Generated PNG QR must decode cleanly");
    assert.equal(decoded.data, qrPayload);

    const parsedToken = parseReservationQrPayload(decoded.data);
    assert.equal(parsedToken, qrToken);

    const foundByToken = await prisma.reservation.findUnique({ where: { qrToken: parsedToken! } });
    assert.equal(foundByToken?.id, reservation.id, "Scanned QR must resolve exact DB reservation");
    console.log("✅ [RQR-01] Scanned PNG QR decodes cleanly and identifies exact DB reservation");

    // 3. PDF generation with real DB values
    const pdfBytes = await generateReservationTicketPdf(
      {
        id: reservation.id,
        reservationCode: reservation.reservationCode,
        status: reservation.status,
        customerName: customer.fullName,
        vehicleRegistrationNumber: vehicle.registrationNumber,
        vehicleCategoryName: vehicle.category.name,
        locationName: locMain.name,
        locationCode: locMain.code,
        locationAddress: locMain.address,
        slotNumber: null,
        startTime: reservation.startTime.toISOString(),
        endTime: reservation.endTime.toISOString(),
        qrPayload,
        instructions: RESERVATION_ARRIVAL_INSTRUCTIONS,
      },
      pngBuf
    );
    assert.equal(Buffer.from(pdfBytes.slice(0, 5)).toString("ascii"), "%PDF-");
    console.log(`✅ [RQR-02] Generated printable PDF ticket (${pdfBytes.byteLength} bytes)`);

    // 4. Entry check-in linked to reservation + duplicate active session prevention
    const entry = await processVehicleEntry({
      registrationNumber: vehicle.registrationNumber,
      vehicleCategoryId: vehicle.categoryId,
      locationId: locMain.id,
      reservationId: reservation.id,
      operatorId: cashier.id,
      operatorEmail: cashier.email,
    });

    const updatedRes = await prisma.reservation.findUniqueOrThrow({ where: { id: reservation.id } });
    assert.equal(updatedRes.status, "CHECKED_IN", "Reservation must transition to CHECKED_IN on entry");

    await assert.rejects(
      () =>
        processVehicleEntry({
          registrationNumber: vehicle.registrationNumber,
          vehicleCategoryId: vehicle.categoryId,
          locationId: locMain.id,
          reservationId: reservation.id,
          operatorId: cashier.id,
          operatorEmail: cashier.email,
        }),
      /already has an active parking session/i
    );
    console.log("✅ [RQR-03] Entry workflow links reservation -> CHECKED_IN and blocks duplicate active sessions");

    // Clean up active session & release slot
    await authorizeVehicleExit({
      sessionId: entry.session.id,
      operatorId: cashier.id,
      operatorEmail: cashier.email,
      exceptionApprovedBy: cashier.id,
      exceptionReason: "Reservation QR integration test cleanup",
    });

    // 5. Cancelled and expired eligibility checks
    const cancelledRes = await prisma.reservation.update({
      where: { id: reservation.id },
      data: { status: "CANCELLED" },
    });
    assert.equal(getReservationTicketEligibility(cancelledRes).eligible, false);

    const expiredRes = await prisma.reservation.update({
      where: { id: reservation.id },
      data: { status: "CONFIRMED", endTime: new Date(Date.now() - 60000) },
    });
    assert.equal(getReservationTicketEligibility(expiredRes).eligible, false);
    console.log("✅ [RQR-04] Cancelled and expired reservations rejected as ineligible");
  } finally {
    // Clean up test reservation and session reference so genuine customer history stays tidy
    await prisma.parkingSession.updateMany({
      where: { reservationId: reservation.id },
      data: { reservationId: null, isSampleData: true },
    });
    await prisma.reservation.delete({ where: { id: reservation.id } }).catch(() => {});
  }

  console.log("ALL RESERVATION QR INTEGRATION TESTS PASSED!");
  await prisma.$disconnect();
}

runReservationQrIntegration().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
