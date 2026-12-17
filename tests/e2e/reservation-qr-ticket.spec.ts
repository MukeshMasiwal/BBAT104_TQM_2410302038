import { test, expect, type Page } from "@playwright/test";
import jsQR from "jsqr";
import { PNG } from "pngjs";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function demoSignIn(page: Page, roleLabel: string) {
  await page.goto("/login");
  await page.getByTestId("demo-account-grid").getByText(roleLabel, { exact: true }).click();
  await page.getByTestId("demo-signin-btn").click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
}

function toLocalInput(offsetMs: number): string {
  const d = new Date(Date.now() + offsetMs);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

test.describe("Customer Downloadable Reservation QR Ticket — Full Lifecycle & Security E2E", () => {
  test("End-to-end: booking confirmation, PDF/PNG downloads, real QR scan, history retrieval, cross-customer 403, cancelled/expired rejection & Cashier gate check-in", async ({
    page,
    browser,
  }) => {
    test.setTimeout(90000);
    const createdReservationIds: string[] = [];
    const secondCustEmail = `other.cust.${Date.now()}@parkflow.local`;
    let secondUserId: string | null = null;

    try {
      // 1. Sign in as Customer -> Reservations & Parking Permits
      await demoSignIn(page, "Customer");
      await page.getByRole("link", { name: "Reservations & Permits" }).click();
      await expect(page).toHaveURL(/\/dashboard\/reservations/);

      // Failed booking (endTime before startTime) MUST NOT offer a QR ticket
      const badStart = toLocalInput(7200000);
      const badEnd = toLocalInput(3600000);
      await page.locator('input[type="datetime-local"]').nth(0).fill(badStart);
      await page.locator('input[type="datetime-local"]').nth(1).fill(badEnd);
      await page.getByRole("button", { name: "Confirm Booking" }).click();
      await expect(page.getByText(/End time must be after start time/i)).toBeVisible();
      await expect(page.getByTestId("download-qr-pdf-btn")).toHaveCount(0);

      // Count reservations before valid booking
      const beforeCount = await page.evaluate(async () => {
        const d = await (await fetch("/api/reservations")).json();
        return (d.items || []).length;
      });

      // 2. Create a valid reservation (using own vehicle DL01AB1234)
      const goodStart = toLocalInput(30 * 60000);
      const goodEnd = toLocalInput(3 * 3600000);
      await page.locator('input[type="datetime-local"]').nth(0).fill(goodStart);
      await page.locator('input[type="datetime-local"]').nth(1).fill(goodEnd);
      await page.getByRole("button", { name: "Confirm Booking" }).click();

      // Booking confirmation + prominent Download QR Ticket & View QR Ticket buttons
      const banner = page.getByTestId("booking-confirmation-banner");
      await expect(banner).toBeVisible({ timeout: 15000 });
      await expect(banner).toContainText(/Reservation RES-/);
      await expect(page.getByTestId("download-qr-pdf-btn")).toBeVisible();
      await expect(page.getByTestId("download-qr-png-btn")).toBeVisible();
      await expect(page.getByTestId("view-qr-ticket-btn")).toBeVisible();

      // Open View QR Ticket modal & verify ALL required live DB contents
      await page.getByTestId("view-qr-ticket-btn").click();
      const modal = page.getByTestId("reservation-qr-modal");
      await expect(modal).toBeVisible();
      await expect(modal.getByText("ParkFlow TQM")).toBeVisible();
      await expect(modal.getByText("Mukesh Chandra")).toBeVisible();
      await expect(modal.getByText("DL01AB1234")).toBeVisible();
      await expect(modal.getByText("Four-Wheeler")).toBeVisible();
      await expect(modal.getByText(/Central Campus Parking Complex/)).toBeVisible();
      await expect(modal.getByText("CONFIRMED").first()).toBeVisible();
      await expect(modal.getByText(/Instructions for Facility Entry/i)).toBeVisible();
      await modal.getByLabel("Close ticket preview").click();
      await expect(modal).toHaveCount(0);

      // Fetch reservation record ID & code from customer's list
      const latestRes = await page.evaluate(async () => {
        const d = await (await fetch("/api/reservations")).json();
        return d.items[0];
      });
      expect(latestRes).toBeTruthy();
      createdReservationIds.push(latestRes.id);

      // 3. Verify PDF & PNG downloads via authenticated request context + repeated downloads create zero duplicates
      const pdfRes1 = await page.request.get(`/api/reservations/${latestRes.id}/ticket?format=pdf`);
      expect(pdfRes1.status()).toBe(200);
      expect(pdfRes1.headers()["content-type"]).toContain("application/pdf");
      expect(pdfRes1.headers()["content-disposition"]).toContain(latestRes.reservationCode);
      const pdfBuf = await pdfRes1.body();
      expect(pdfBuf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
      expect(pdfBuf.byteLength).toBeGreaterThan(2000);

      const pngRes1 = await page.request.get(`/api/reservations/${latestRes.id}/ticket?format=png`);
      expect(pngRes1.status()).toBe(200);
      expect(pngRes1.headers()["content-type"]).toContain("image/png");
      const pngBuf = await pngRes1.body();
      expect(pngBuf[0]).toBe(0x89);
      expect(pngBuf[1]).toBe(0x50);
      expect(pngBuf[2]).toBe(0x4e);
      expect(pngBuf[3]).toBe(0x47);

      // Repeat PDF & PNG downloads and assert NO duplicate reservations created
      const pdfRes2 = await page.request.get(`/api/reservations/${latestRes.id}/ticket?format=pdf`);
      const pngRes2 = await page.request.get(`/api/reservations/${latestRes.id}/ticket?format=png`);
      expect(pdfRes2.status()).toBe(200);
      expect(pngRes2.status()).toBe(200);

      const afterRepeatCount = await page.evaluate(async () => {
        const d = await (await fetch("/api/reservations")).json();
        return (d.items || []).length;
      });
      expect(afterRepeatCount).toBe(beforeCount + 1);

      // 4. Literally SCAN the downloaded PNG QR image bytes with pngjs + jsQR!
      const parsedPng = PNG.sync.read(pngBuf);
      const scannedQr = jsQR(
        new Uint8ClampedArray(parsedPng.data),
        parsedPng.width,
        parsedPng.height
      );
      expect(scannedQr).not.toBeNull();
      const scannedPayload = scannedQr!.data;
      expect(scannedPayload).toMatch(/^PF-RES-V1:[A-Za-z0-9_-]{16,128}$/);
      // Must NOT expose PII, passwords, or internal DB UUID inside QR payload
      expect(scannedPayload).not.toContain("Mukesh");
      expect(scannedPayload).not.toContain("9876543210");
      expect(scannedPayload).not.toContain(latestRes.id);

      // 5. Retrieve the SAME ticket later from Reservation History
      await page.reload();
      const historyBtn = page.getByTestId(`history-qr-btn-${latestRes.reservationCode}`);
      await expect(historyBtn).toBeVisible({ timeout: 15000 });
      await historyBtn.click();
      await expect(page.getByTestId("reservation-qr-modal")).toBeVisible();
      await expect(page.getByTestId("reservation-qr-modal").getByText(latestRes.reservationCode)).toBeVisible();
      await page.getByTestId("reservation-qr-modal").getByLabel("Close ticket preview").click();

      // Customer CANNOT call Cashier's /api/reservations/verify -> 403
      const custVerifyStatus = (
        await page.request.post("/api/reservations/verify", {
          data: { qrPayload: scannedPayload, checkIn: false },
        })
      ).status();
      expect(custVerifyStatus).toBe(403);

      // 6. Cross-customer security test: create a second customer and verify 403 on JSON, PNG, and PDF!
      const customerRole = await prisma.role.findUniqueOrThrow({ where: { code: "CUSTOMER" } });
      const secondUser = await prisma.user.create({
        data: {
          email: secondCustEmail,
          name: "Other Test Customer",
          passwordHash: await bcrypt.hash("OtherCust@123", 10),
          isActive: true,
          userRoles: { create: { roleId: customerRole.id } },
          customerProfile: {
            create: {
              fullName: "Other Test Customer",
              phone: "9000011111",
              email: secondCustEmail,
              isGuest: false,
            },
          },
        },
      });
      secondUserId = secondUser.id;

      const otherCtx = await browser.newContext();
      const otherPage = await otherCtx.newPage();
      await otherPage.goto("/login");
      await otherPage.getByPlaceholder("user@parkflow.local").fill(secondCustEmail);
      await otherPage.getByPlaceholder("••••••••").fill("OtherCust@123");
      await otherPage.getByRole("button", { name: "Sign In", exact: true }).click();
      await expect(otherPage).toHaveURL(/\/dashboard/, { timeout: 15000 });

      expect((await otherPage.request.get(`/api/reservations/${latestRes.id}/ticket?format=json`)).status()).toBe(403);
      expect((await otherPage.request.get(`/api/reservations/${latestRes.id}/ticket?format=png`)).status()).toBe(403);
      expect((await otherPage.request.get(`/api/reservations/${latestRes.id}/ticket?format=pdf`)).status()).toBe(403);
      await otherCtx.close();

      // 7. Create a second reservation and CANCEL it -> ticket unavailable (UI + API 409) + Cashier verify rejected (409)
      const cancelResCreate = await page.request.post("/api/reservations", {
        data: {
          customerId: latestRes.customerId,
          vehicleId: latestRes.vehicleId,
          locationId: latestRes.locationId,
          startTime: new Date(Date.now() + 5 * 3600000).toISOString(),
          endTime: new Date(Date.now() + 7 * 3600000).toISOString(),
        },
      });
      expect(cancelResCreate.status()).toBe(201);
      const cancelResData = await cancelResCreate.json();
      createdReservationIds.push(cancelResData.reservation.id);
      const cancelledQrPayload = cancelResData.ticket.qrPayload;

      await page.reload();
      await page.getByTestId(`cancel-res-btn-${cancelResData.reservation.reservationCode}`).click();
      await expect(
        page.getByTestId(`ticket-unavailable-${cancelResData.reservation.reservationCode}`)
      ).toBeVisible({ timeout: 15000 });
      await expect(
        page.getByTestId(`ticket-unavailable-${cancelResData.reservation.reservationCode}`)
      ).toContainText(/cancelled/i);

      expect((await page.request.get(`/api/reservations/${cancelResData.reservation.id}/ticket?format=pdf`)).status()).toBe(409);
      expect((await page.request.get(`/api/reservations/${cancelResData.reservation.id}/ticket?format=png`)).status()).toBe(409);

      // 8. Create an EXPIRED reservation directly in DB -> ticket rejected (409) + Cashier verify rejected (409)
      const expiredToken = `expired_tok_${Date.now()}_abcdef123456`;
      const expiredBooking = await prisma.reservation.create({
        data: {
          reservationCode: `RES-EXP-${Date.now().toString().slice(-5)}`,
          qrToken: expiredToken,
          customerId: latestRes.customerId,
          vehicleId: latestRes.vehicleId,
          locationId: latestRes.locationId,
          startTime: new Date(Date.now() - 4 * 3600000),
          endTime: new Date(Date.now() - 3600000),
          status: "CONFIRMED", // intentionally CONFIRMED in DB to test auto-expiry enforcement
        },
      });
      createdReservationIds.push(expiredBooking.id);
      const expiredQrPayload = `PF-RES-V1:${expiredToken}`;

      expect((await page.request.get(`/api/reservations/${expiredBooking.id}/ticket?format=pdf`)).status()).toBe(409);

      // Logout Customer
      await page.getByTestId("header-logout-btn").click();
      await expect(page).toHaveURL(/\/login/);

      // 9 & 10. Cashier verifies valid scanned QR, rejects cancelled & expired QRs, checks in via entry workflow, blocks duplicate active session, and closes exit!
      await demoSignIn(page, "Cashier");
      await page.getByRole("link", { name: "Entry & Exit (QR)" }).click();
      await expect(page).toHaveURL(/\/dashboard\/entry-exit/);

      // Cancelled QR rejected by Cashier verify -> 409
      const verifyCancelled = await page.request.post("/api/reservations/verify", {
        data: { qrPayload: cancelledQrPayload, checkIn: false },
      });
      expect(verifyCancelled.status()).toBe(409);

      // Expired QR rejected by Cashier verify -> 409
      const verifyExpired = await page.request.post("/api/reservations/verify", {
        data: { qrPayload: expiredQrPayload, checkIn: false },
      });
      expect(verifyExpired.status()).toBe(409);

      // Valid scanned QR verified via Cashier UI -> identifies exact reservation!
      await page.getByPlaceholder(/Scan or paste Reservation QR token/i).fill(scannedPayload);
      await page.getByTestId("verify-res-qr-btn").click();
      const verifiedCard = page.getByTestId("verified-reservation-card");
      await expect(verifiedCard).toBeVisible({ timeout: 15000 });
      await expect(verifiedCard).toContainText(latestRes.reservationCode);
      await expect(verifiedCard).toContainText("Mukesh Chandra");
      await expect(verifiedCard).toContainText("DL01AB1234");

      // Check in via Cashier UI -> creates active ParkingSession & Gate QR Ticket
      await page.getByTestId("checkin-res-qr-btn").click();
      await expect(page.getByTestId("printable-qr-ticket")).toBeVisible({ timeout: 25000 });
      await expect(page.getByTestId("printable-qr-ticket")).toContainText("DL01AB1234");

      // Re-using the same Reservation QR MUST be rejected (no duplicate active session!)
      const reuseRes = await page.request.post("/api/reservations/verify", {
        data: { qrPayload: scannedPayload, checkIn: true },
      });
      expect(reuseRes.status()).toBe(409);

      // Complete exit & slot release cleanly so DL01AB1234 is free again
      await page.getByRole("button", { name: /Exit Verification & Settlement/i }).click();
      await page.getByPlaceholder(/Scan QR payload/i).fill("DL01AB1234");
      await page.getByRole("button", { name: /Lookup Session/i }).click();
      await expect(page.getByText(/Session & Duration Details/i)).toBeVisible({ timeout: 15000 });
      await page.getByRole("button", { name: /Generate Bill/i }).click();
      await expect(page.getByText("PAID", { exact: true })).toBeVisible({ timeout: 15000 });
      await page.getByRole("button", { name: /Authorize Exit & Release Slot/i }).click();
      await expect(page.getByText(/is now AVAILABLE/i)).toBeVisible({ timeout: 15000 });

      await page.getByTestId("header-logout-btn").click();
      await expect(page).toHaveURL(/\/login/);
    } finally {
      // Clean up temporary test reservations & second customer user
      if (createdReservationIds.length > 0) {
        await prisma.parkingSession.updateMany({
          where: { reservationId: { in: createdReservationIds } },
          data: { reservationId: null, isSampleData: true },
        });
        await prisma.reservation.deleteMany({
          where: { id: { in: createdReservationIds } },
        });
      }
      if (secondUserId) {
        await prisma.customer.deleteMany({ where: { userId: secondUserId } });
        await prisma.user.deleteMany({ where: { id: secondUserId } });
      }
      await prisma.$disconnect();
    }
  });
});
