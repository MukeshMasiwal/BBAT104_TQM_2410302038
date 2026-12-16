import { test, expect } from "@playwright/test";

test.describe("Multi-Area Data Isolation & Cross-Area Penetration Audit", () => {
  test("Area Super Admin (Main) cannot view or mutate North location via any API route", async ({ page }) => {
    // 1. Fetch LOC-NORTH id via Global Super Admin first
    await page.goto("/login");
    await page.getByText("Global Super Admin", { exact: true }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    const { locNorthId, northSlotId, northName } = await page.evaluate(async () => {
      const p = await (await fetch("/api/platform")).json();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const north = p.locations.find((l: any) => l.code === "LOC-NORTH");
      const slot = north.floors[0].zones[0].slots[0];
      return { locNorthId: north.id, northSlotId: slot.id, northName: north.name };
    });

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);

    // 2. Log in as Area Super Admin (Main) — assigned ONLY to LOC-MAIN
    await page.getByText("Area Super Admin (Main)", { exact: true }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    const checks = await page.evaluate(
      async ({ locNorthId, northSlotId, northName }) => {
        // Facility overview must only contain LOC-MAIN, never LOC-NORTH
        const fac = await (await fetch("/api/facility/overview")).json();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const hasNorthInFacility = fac.locations.some((l: any) => l.id === locNorthId || l.name === northName);

        // Cross-area slot PATCH -> 403
        const slotPatch = await fetch("/api/facility/slots", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ slotId: northSlotId, status: "BLOCKED", reason: "Cross-area attack" }),
        });

        // Cross-area reservations GET & POST -> 403
        const resGet = await fetch(`/api/reservations?locationId=${locNorthId}`);
        const resPost = await fetch("/api/reservations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            customerId: "11111111-1111-4111-8111-111111111111",
            vehicleId: "11111111-1111-4111-8111-111111111111",
            locationId: locNorthId,
            startTime: new Date(Date.now() + 3600000).toISOString(),
            endTime: new Date(Date.now() + 7200000).toISOString(),
          }),
        });

        // Cross-area entry POST -> 403
        const entryPost = await fetch("/api/sessions/entry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            registrationNumber: "DL01XX9999",
            vehicleCategoryId: "11111111-1111-4111-8111-111111111111",
            locationId: locNorthId,
          }),
        });

        // Cross-area reports & CSV export -> 403
        const repGet = await fetch(`/api/reports?locationId=${locNorthId}`);
        const repCsv = await fetch(`/api/reports?locationId=${locNorthId}&format=csv`);

        // Cross-area rates POST -> 403
        const ratePost = await fetch("/api/billing/rates", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            locationId: locNorthId,
            vehicleCategoryId: "11111111-1111-4111-8111-111111111111",
            name: "Rogue Rate",
            graceMinutes: 10,
            hourlyRate: 999,
            dailyMaxRate: 9999,
            lostTicketFee: 500,
            taxPercent: 0,
          }),
        });

        // Cross-area area-admin GET -> 403
        const areaGet = await fetch(`/api/area-admin?locationId=${locNorthId}`);

        // Platform Control Centre -> 403
        const platGet = await fetch("/api/platform");

        return {
          hasNorthInFacility,
          slotPatch: slotPatch.status,
          resGet: resGet.status,
          resPost: resPost.status,
          entryPost: entryPost.status,
          repGet: repGet.status,
          repCsv: repCsv.status,
          ratePost: ratePost.status,
          areaGet: areaGet.status,
          platGet: platGet.status,
        };
      },
      { locNorthId, northSlotId, northName }
    );

    expect(checks.hasNorthInFacility).toBe(false);
    expect(checks.slotPatch).toBe(403);
    expect(checks.resGet).toBe(403);
    expect(checks.resPost).toBe(403);
    expect(checks.entryPost).toBe(403);
    expect(checks.repGet).toBe(403);
    expect(checks.repCsv).toBe(403);
    expect(checks.ratePost).toBe(403);
    expect(checks.areaGet).toBe(403);
    expect(checks.platGet).toBe(403);

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });
});
