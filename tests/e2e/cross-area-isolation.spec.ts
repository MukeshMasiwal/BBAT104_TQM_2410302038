import { test, expect } from "@playwright/test";

test.describe("Multi-Area Data Isolation & Cross-Area Penetration Audit", () => {
  test("Area Super Admin (Main) cannot view or mutate North location via any API route", async ({ page }) => {
    // 1. Fetch LOC-NORTH id via Global Super Admin first
    await page.goto("/login");
    await page.getByTestId("demo-account-grid").getByText("Global Super Admin", { exact: true }).click();
    await page.getByTestId("demo-signin-btn").click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    const { locNorthId, northSlotId, northName, northComplaintId, northDefectId } = await page.evaluate(async () => {
      const p = await (await fetch("/api/platform")).json();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const north = p.locations.find((l: any) => l.code === "LOC-NORTH");
      const slot = north.floors[0].zones[0].slots[0];

      // Create a complaint and defect in LOC-NORTH as Global Super Admin
      const cmpRes = await (
        await fetch("/api/complaints", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            locationId: north.id,
            category: "SECURITY_INCIDENT",
            priority: "HIGH",
            subject: "North Gate Barrier Sensor Issue",
            description: "North annex barrier sensor misfired during audit",
          }),
        })
      ).json();

      const defRes = await (
        await fetch("/api/tqm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            locationId: north.id,
            title: "North Annex Loop Delay",
            module: "M03_ENTRY_EXIT",
            rootCauseCat: "Hardware",
            severity: "MEDIUM",
            description: "North annex entry loop latency above 2s",
          }),
        })
      ).json();

      return {
        locNorthId: north.id,
        northSlotId: slot.id,
        northName: north.name,
        northComplaintId: cmpRes.complaint.id,
        northDefectId: defRes.defect.id,
      };
    });

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);

    // 2. Log in as Area Super Admin (Main) via credentials — assigned ONLY to LOC-MAIN
    await page.getByPlaceholder("user@parkflow.local").fill("area.main@parkflow.local");
    await page.getByPlaceholder("••••••••").fill("Admin@123");
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    const checks = await page.evaluate(
      async ({ locNorthId, northSlotId, northName, northComplaintId, northDefectId }) => {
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

        // Cross-area Complaints isolation
        const cmpList = await (await fetch("/api/complaints")).json();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const hasNorthComplaint = cmpList.complaints.some((c: any) => c.id === northComplaintId);
        const cmpGetCross = await fetch(`/api/complaints?locationId=${locNorthId}`);
        const cmpPostCross = await fetch("/api/complaints", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            locationId: locNorthId,
            category: "BILLING_DISPUTE",
            priority: "LOW",
            subject: "Cross-area complaint",
            description: "Should be blocked",
          }),
        });
        const cmpPatchCross = await fetch("/api/complaints", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: northComplaintId, status: "RESOLVED" }),
        });

        // Cross-area TQM Defect isolation
        const tqmList = await (await fetch("/api/tqm")).json();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const hasNorthDefect = tqmList.defects.some((d: any) => d.id === northDefectId);
        const tqmGetCross = await fetch(`/api/tqm?locationId=${locNorthId}`);
        const tqmPostCross = await fetch("/api/tqm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            locationId: locNorthId,
            title: "Cross-area defect",
            module: "M03_ENTRY_EXIT",
            rootCauseCat: "Process",
            severity: "LOW",
            description: "Should be blocked",
          }),
        });

        // Shared Customer & Vehicle endpoints remain globally accessible
        const vehiclesOk = (await fetch("/api/vehicles?pageSize=5")).ok;
        const customersOk = (await fetch("/api/customers?pageSize=5")).ok;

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
          hasNorthComplaint,
          cmpGetCross: cmpGetCross.status,
          cmpPostCross: cmpPostCross.status,
          cmpPatchCross: cmpPatchCross.status,
          hasNorthDefect,
          tqmGetCross: tqmGetCross.status,
          tqmPostCross: tqmPostCross.status,
          vehiclesOk,
          customersOk,
        };
      },
      { locNorthId, northSlotId, northName, northComplaintId, northDefectId }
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
    expect(checks.hasNorthComplaint).toBe(false);
    expect(checks.cmpGetCross).toBe(403);
    expect(checks.cmpPostCross).toBe(403);
    expect(checks.cmpPatchCross).toBe(403);
    expect(checks.hasNorthDefect).toBe(false);
    expect(checks.tqmGetCross).toBe(403);
    expect(checks.tqmPostCross).toBe(403);
    expect(checks.vehiclesOk).toBe(true);
    expect(checks.customersOk).toBe(true);

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });
});
