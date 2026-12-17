import crypto from "crypto";
import QRCode from "qrcode";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { ReservationStatus } from "@prisma/client";

export const RESERVATION_QR_PREFIX = "PF-RES-V1:";

export const RESERVATION_ARRIVAL_INSTRUCTIONS =
  "Present this QR code to the Cashier at the parking facility entry gate. Your booking status, vehicle registration, and facility location will be verified against the database before slot allocation. Do not share this pass with others.";

export interface ReservationTicketEligibility {
  eligible: boolean;
  reason?: string;
}

export interface ReservationTicketData {
  id: string;
  reservationCode: string;
  status: ReservationStatus;
  customerName: string;
  vehicleRegistrationNumber: string;
  vehicleCategoryName: string;
  locationName: string;
  locationCode: string;
  locationAddress: string;
  slotNumber: string | null;
  startTime: string;
  endTime: string;
  qrPayload: string;
  instructions: string;
}

/**
 * Generates a cryptographically random, non-guessable 192-bit URL-safe token.
 */
export function generateReservationQrToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

/**
 * Builds the opaque QR payload.
 * Contains ONLY the version prefix and secure random token — zero PII, passwords, or internal DB IDs.
 */
export function buildReservationQrPayload(qrToken: string): string {
  return `${RESERVATION_QR_PREFIX}${qrToken}`;
}

/**
 * Parses and validates the syntax of a scanned reservation QR payload.
 * Returns the opaque token if well-formed, or null otherwise.
 */
export function parseReservationQrPayload(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith(RESERVATION_QR_PREFIX)) {
    return null;
  }
  const token = trimmed.slice(RESERVATION_QR_PREFIX.length).trim();
  if (!/^[A-Za-z0-9_-]{16,128}$/.test(token)) {
    return null;
  }
  return token;
}

/**
 * Evaluates whether a reservation is eligible to display/download a valid QR ticket.
 */
export function getReservationTicketEligibility(
  reservation: { status: ReservationStatus; endTime: Date | string },
  now = new Date()
): ReservationTicketEligibility {
  const end = new Date(reservation.endTime);

  if (reservation.status === "CANCELLED") {
    return {
      eligible: false,
      reason: "This reservation was cancelled. Its QR ticket is no longer valid.",
    };
  }
  if (reservation.status === "EXPIRED" || end < now) {
    return {
      eligible: false,
      reason: "This reservation has expired. Expired reservation QR tickets cannot be used.",
    };
  }
  if (reservation.status === "NO_SHOW") {
    return {
      eligible: false,
      reason: "This reservation was marked as no-show and is no longer valid.",
    };
  }
  if (reservation.status === "COMPLETED") {
    return {
      eligible: false,
      reason: "This reservation has already been completed.",
    };
  }
  if (reservation.status === "PENDING") {
    return {
      eligible: false,
      reason: "QR tickets are only issued after booking confirmation.",
    };
  }
  return { eligible: true };
}

/**
 * Generates a crisp, high-contrast PNG Buffer of the reservation QR code.
 */
export async function generateReservationQrPngBuffer(qrPayload: string): Promise<Buffer> {
  return QRCode.toBuffer(qrPayload, {
    type: "png",
    width: 420,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#0F172A",
      light: "#FFFFFF",
    },
  });
}

/**
 * Generates a base64 PNG Data URL for instant in-app ticket preview.
 */
export async function generateReservationQrDataUrl(qrPayload: string): Promise<string> {
  return QRCode.toDataURL(qrPayload, {
    width: 320,
    margin: 2,
    errorCorrectionLevel: "M",
    color: {
      dark: "#0F172A",
      light: "#FFFFFF",
    },
  });
}

/** Sanitizes text to safe WinAnsi characters supported by PDF standard fonts. */
function pdfSafeText(value: string): string {
  return value.replace(/[^\x20-\x7E]/g, " ").replace(/\s+/g, " ").trim();
}

function formatDateTimeForPdf(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return pdfSafeText(
    d.toLocaleString("en-IN", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    })
  );
}

function wrapText(text: string, maxCharsPerLine: number): string[] {
  const words = pdfSafeText(text).split(" ");
  const lines: string[] = [];
  let current = "";
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxCharsPerLine) {
      current += ` ${w}`;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates a clean, print-friendly A5 PDF reservation QR ticket using real DB data.
 */
export async function generateReservationTicketPdf(
  ticket: ReservationTicketData,
  pngBuffer: Buffer
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`ParkFlow TQM Reservation Ticket - ${ticket.reservationCode}`);
  pdfDoc.setAuthor("ParkFlow TQM");
  pdfDoc.setSubject("Confirmed Parking Reservation QR Ticket");

  // A5 Portrait (420 x 595 pt) — clean on both mobile screens and desktop print
  const width = 420;
  const height = 595;
  const page = pdfDoc.addPage([width, height]);

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontMono = await pdfDoc.embedFont(StandardFonts.CourierBold);

  const slate900 = rgb(0.06, 0.09, 0.16);
  const slate700 = rgb(0.2, 0.25, 0.33);
  const slate500 = rgb(0.39, 0.45, 0.55);
  const slate200 = rgb(0.89, 0.91, 0.94);
  const slate50 = rgb(0.97, 0.98, 0.99);
  const blue700 = rgb(0.11, 0.31, 0.85);
  const emerald700 = rgb(0.02, 0.47, 0.34);
  const emerald50 = rgb(0.93, 0.99, 0.96);
  const white = rgb(1, 1, 1);

  // Outer frame
  page.drawRectangle({
    x: 16,
    y: 16,
    width: width - 32,
    height: height - 32,
    borderColor: slate200,
    borderWidth: 1.2,
    color: white,
  });

  // Branded Header Banner
  const headerH = 66;
  const headerY = height - 16 - headerH;
  page.drawRectangle({
    x: 16,
    y: headerY,
    width: width - 32,
    height: headerH,
    color: slate900,
  });

  // PF Logo badge
  page.drawRectangle({
    x: 32,
    y: headerY + 17,
    width: 32,
    height: 32,
    color: blue700,
  });
  page.drawText("PF", {
    x: 40,
    y: headerY + 28,
    size: 13,
    font: fontBold,
    color: white,
  });

  page.drawText("ParkFlow TQM", {
    x: 74,
    y: headerY + 37,
    size: 15,
    font: fontBold,
    color: white,
  });
  page.drawText("CONFIRMED RESERVATION QR TICKET", {
    x: 74,
    y: headerY + 21,
    size: 8.5,
    font: fontRegular,
    color: rgb(0.79, 0.84, 0.9),
  });

  // Status badge on right of header
  const statusLabel = pdfSafeText(ticket.status);
  const badgeW = Math.max(66, statusLabel.length * 6.5 + 16);
  page.drawRectangle({
    x: width - 32 - badgeW,
    y: headerY + 23,
    width: badgeW,
    height: 20,
    color: emerald50,
  });
  page.drawText(statusLabel, {
    x: width - 32 - badgeW + 10,
    y: headerY + 29,
    size: 8.5,
    font: fontBold,
    color: emerald700,
  });

  // Reservation ID Strip
  const idStripY = headerY - 30;
  page.drawRectangle({
    x: 28,
    y: idStripY,
    width: width - 56,
    height: 24,
    color: slate50,
    borderColor: slate200,
    borderWidth: 0.8,
  });
  page.drawText("RESERVATION ID", {
    x: 38,
    y: idStripY + 8,
    size: 8,
    font: fontBold,
    color: slate500,
  });
  page.drawText(pdfSafeText(ticket.reservationCode), {
    x: width - 38 - ticket.reservationCode.length * 6.6,
    y: idStripY + 8,
    size: 10.5,
    font: fontMono,
    color: slate900,
  });

  // Embedded Scannable QR Code
  const qrImage = await pdfDoc.embedPng(pngBuffer);
  const qrSize = 152;
  const qrX = (width - qrSize) / 2;
  const qrY = idStripY - qrSize - 18;

  page.drawRectangle({
    x: qrX - 8,
    y: qrY - 8,
    width: qrSize + 16,
    height: qrSize + 16,
    borderColor: slate900,
    borderWidth: 1,
    color: white,
  });
  page.drawImage(qrImage, {
    x: qrX,
    y: qrY,
    width: qrSize,
    height: qrSize,
  });

  // Details table
  const cursorY = qrY - 24;
  const rows: [string, string][] = [
    ["Customer Name", pdfSafeText(ticket.customerName)],
    ["Vehicle Number", pdfSafeText(ticket.vehicleRegistrationNumber)],
    ["Vehicle Category", pdfSafeText(ticket.vehicleCategoryName)],
    ["Parking Location", pdfSafeText(`${ticket.locationName} (${ticket.locationCode})`)],
    ["Facility Address", pdfSafeText(ticket.locationAddress)],
    ["Start Date & Time", formatDateTimeForPdf(ticket.startTime)],
    ["End Date & Time", formatDateTimeForPdf(ticket.endTime)],
    ["Booking Status", pdfSafeText(ticket.status)],
    ["Allocated Slot", pdfSafeText(ticket.slotNumber || "Assigned at gate check-in")],
  ];

  const rowHeight = 19;
  const tableX = 28;
  const tableW = width - 56;
  const tableTop = cursorY + 8;
  const tableHeight = rows.length * rowHeight + 8;

  page.drawRectangle({
    x: tableX,
    y: tableTop - tableHeight,
    width: tableW,
    height: tableHeight,
    color: slate50,
    borderColor: slate200,
    borderWidth: 0.8,
  });

  for (let i = 0; i < rows.length; i++) {
    const [label, val] = rows[i];
    const y = cursorY - i * rowHeight - 6;
    if (i > 0) {
      page.drawLine({
        start: { x: tableX + 8, y: y + 13 },
        end: { x: tableX + tableW - 8, y: y + 13 },
        thickness: 0.5,
        color: slate200,
      });
    }
    page.drawText(label, {
      x: tableX + 10,
      y,
      size: 8.5,
      font: fontBold,
      color: slate500,
    });
    const displayVal = val.length > 36 ? `${val.slice(0, 33)}...` : val;
    page.drawText(displayVal, {
      x: tableX + 125,
      y,
      size: 8.8,
      font: label === "Vehicle Number" ? fontMono : fontRegular,
      color: slate900,
    });
  }

  // Instructions Box
  const instLines = wrapText(ticket.instructions, 64);
  const instBoxH = 22 + instLines.length * 11;
  const instBoxY = tableTop - tableHeight - instBoxH - 10;

  page.drawRectangle({
    x: tableX,
    y: instBoxY,
    width: tableW,
    height: instBoxH,
    color: rgb(0.94, 0.96, 1),
    borderColor: rgb(0.75, 0.84, 0.99),
    borderWidth: 0.8,
  });

  page.drawText("ENTRY GATE INSTRUCTIONS", {
    x: tableX + 10,
    y: instBoxY + instBoxH - 14,
    size: 7.5,
    font: fontBold,
    color: blue700,
  });

  instLines.forEach((line, idx) => {
    page.drawText(line, {
      x: tableX + 10,
      y: instBoxY + instBoxH - 26 - idx * 10.5,
      size: 7.8,
      font: fontRegular,
      color: slate700,
    });
  });

  // Footer
  page.drawText(
    pdfSafeText(`ParkFlow TQM Official Pass  |  Generated: ${formatDateTimeForPdf(new Date().toISOString())}`),
    {
      x: 28,
      y: 26,
      size: 7,
      font: fontRegular,
      color: slate500,
    }
  );

  return pdfDoc.save();
}
