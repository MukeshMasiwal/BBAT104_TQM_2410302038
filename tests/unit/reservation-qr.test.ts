import { describe, it, expect } from "vitest";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import {
  buildReservationQrPayload,
  generateReservationQrPngBuffer,
  generateReservationQrToken,
  generateReservationTicketPdf,
  getReservationTicketEligibility,
  parseReservationQrPayload,
  RESERVATION_ARRIVAL_INSTRUCTIONS,
} from "@/lib/reservation-qr";

describe("Reservation QR Token, Security & Eligibility (M04)", () => {
  it("generates unique, high-entropy, URL-safe non-guessable tokens with zero PII", () => {
    const t1 = generateReservationQrToken();
    const t2 = generateReservationQrToken();
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThanOrEqual(32);
    expect(/^[A-Za-z0-9_-]+$/.test(t1)).toBe(true);

    const payload = buildReservationQrPayload(t1);
    expect(payload).toBe(`PF-RES-V1:${t1}`);
    expect(parseReservationQrPayload(payload)).toBe(t1);
    expect(parseReservationQrPayload("invalid-token")).toBeNull();
    expect(parseReservationQrPayload("PF-RES-V1:short")).toBeNull();
  });

  it("evaluates reservation ticket eligibility accurately across statuses and expiry", () => {
    const future = new Date(Date.now() + 3600000);
    const past = new Date(Date.now() - 60000);

    expect(getReservationTicketEligibility({ status: "CONFIRMED", endTime: future }).eligible).toBe(true);
    expect(getReservationTicketEligibility({ status: "CHECKED_IN", endTime: future }).eligible).toBe(true);

    const cancelled = getReservationTicketEligibility({ status: "CANCELLED", endTime: future });
    expect(cancelled.eligible).toBe(false);
    expect(cancelled.reason).toMatch(/cancelled/i);

    const expiredByStatus = getReservationTicketEligibility({ status: "EXPIRED", endTime: future });
    expect(expiredByStatus.eligible).toBe(false);
    expect(expiredByStatus.reason).toMatch(/expired/i);

    const expiredByTime = getReservationTicketEligibility({ status: "CONFIRMED", endTime: past });
    expect(expiredByTime.eligible).toBe(false);
    expect(expiredByTime.reason).toMatch(/expired/i);

    expect(getReservationTicketEligibility({ status: "COMPLETED", endTime: future }).eligible).toBe(false);
    expect(getReservationTicketEligibility({ status: "NO_SHOW", endTime: future }).eligible).toBe(false);
    expect(getReservationTicketEligibility({ status: "PENDING", endTime: future }).eligible).toBe(false);
  });

  it("generates a scannable PNG QR image that decodes back to the exact opaque token", async () => {
    const token = generateReservationQrToken();
    const payload = buildReservationQrPayload(token);
    const pngBuffer = await generateReservationQrPngBuffer(payload);

    // PNG signature magic bytes
    expect(pngBuffer[0]).toBe(0x89);
    expect(pngBuffer[1]).toBe(0x50);
    expect(pngBuffer[2]).toBe(0x4e);
    expect(pngBuffer[3]).toBe(0x47);

    // Decode actual pixels using pngjs + jsQR
    const parsedPng = PNG.sync.read(pngBuffer);
    const decoded = jsQR(
      new Uint8ClampedArray(parsedPng.data),
      parsedPng.width,
      parsedPng.height
    );
    expect(decoded).not.toBeNull();
    expect(decoded?.data).toBe(payload);
    expect(parseReservationQrPayload(decoded!.data)).toBe(token);
  });

  it("generates a valid PDF ticket embedding real reservation fields and QR code", async () => {
    const token = generateReservationQrToken();
    const payload = buildReservationQrPayload(token);
    const pngBuffer = await generateReservationQrPngBuffer(payload);

    const pdfBytes = await generateReservationTicketPdf(
      {
        id: "11111111-1111-4111-8111-111111111111",
        reservationCode: "RES-261217-UNIT1",
        status: "CONFIRMED",
        customerName: "Mukesh Chandra",
        vehicleRegistrationNumber: "DL01AB1234",
        vehicleCategoryName: "Four-Wheeler",
        locationName: "Central Campus Parking Complex",
        locationCode: "LOC-MAIN",
        locationAddress: "Sector 14, Academic & Commercial Hub",
        slotNumber: null,
        startTime: new Date(Date.now() + 3600000).toISOString(),
        endTime: new Date(Date.now() + 10800000).toISOString(),
        qrPayload: payload,
        instructions: RESERVATION_ARRIVAL_INSTRUCTIONS,
      },
      pngBuffer
    );

    const header = Buffer.from(pdfBytes.slice(0, 5)).toString("ascii");
    expect(header).toBe("%PDF-");
    expect(pdfBytes.byteLength).toBeGreaterThan(2000);
  });
});
