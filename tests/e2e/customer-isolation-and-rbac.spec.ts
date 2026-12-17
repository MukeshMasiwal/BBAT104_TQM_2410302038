import { test, expect, type Page } from "@playwright/test";

async function demoSignIn(page: Page, roleLabel: string) {
  await page.goto("/login");
  await page.getByTestId("demo-account-grid").getByText(roleLabel, { exact: true }).click();
  await page.getByTestId("demo-signin-btn").click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
}

test.describe("Customer Data Isolation, Vehicle Validation & Valet/Entry-Exit RBAC E2E", () => {
  test("Customer dashboard hides internal incidents/faults, restricts slot filters, isolates all data & blocks cross-customer API attacks", async ({
    page,
  }) => {
    // First grab another vehicle ID (synthetic QA vehicle not owned by customer@parkflow.local) via Admin
    await demoSignIn(page, "Admin");
    const foreignVehicleId = await page.evaluate(async () => {
      const vData = await (await fetch("/api/vehicles?pageSize=50")).json();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const foreign = (vData.items || []).find((v: any) => v.registrationNumber !== "DL01AB1234" && v.registrationNumber !== "MH12XY9876");
      return foreign?.id ?? null;
    });
    expect(foreignVehicleId).toBeTruthy();

    // Admin must NOT see Entry & Exit (QR)
    await expect(page.getByRole("link", { name: "Entry & Exit (QR)" })).toHaveCount(0);
    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);

    // Now sign in as Customer
    await demoSignIn(page, "Customer");

    // 5A & 6: Overview hides Open Incidents, Open Faults, and Role Quick Actions
    await expect(page.getByText(/Open Incidents/i)).toHaveCount(0);
    await expect(page.getByText(/Open Faults/i)).toHaveCount(0);
    await expect(page.getByText("Role Quick Actions")).toHaveCount(0);
    await expect(page.getByText("My Recent Parking Sessions")).toBeVisible();

    // 9: Entry & Exit (QR) hidden & direct route redirects
    await expect(page.getByRole("link", { name: "Entry & Exit (QR)" })).toHaveCount(0);
    await page.goto("/dashboard/entry-exit");
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });

    // 5C: Facility & Live Slot Map has ONLY All and Available filters
    await page.getByRole("link", { name: "Facility & Slots" }).click();
    await expect(page).toHaveURL(/\/dashboard\/facility/);
    const filterGroup = page.getByTestId("facility-status-filters");
    await expect(filterGroup).toBeVisible({ timeout: 15000 });
    const filterButtons = await filterGroup.locator("button").allInnerTexts();
    expect(filterButtons).toEqual(["All", "Available"]);
    await filterGroup.getByRole("button", { name: "Available" }).click();
    await filterGroup.getByRole("button", { name: "All" }).click();

    // 5D: Customer & Vehicle Registry — only own vehicles visible, validates Indian formats
    await page.getByRole("link", { name: "Customers & Vehicles" }).click();
    await expect(page).toHaveURL(/\/dashboard\/customers/);
    await expect(page.getByText("DL01AB1234")).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("MH12XY9876")).toBeVisible();

    // Check backend GET /api/vehicles returns ONLY own vehicles (never foreignVehicleId)
    const apiIsolation = await page.evaluate(async (otherVehId) => {
      const vehiclesRes = await (await fetch("/api/vehicles?pageSize=50")).json();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const hasForeignVehicle = (vehiclesRes.items || []).some((v: any) => v.id === otherVehId);

      // Invalid state code rejected on backend
      const badState = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: "Mukesh Chandra",
          registrationNumber: "ZZ01AB1234",
          categoryId: vehiclesRes.categories[0].id,
        }),
      });

      // Missing characters rejected on backend
      const shortPlate = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: "Mukesh Chandra",
          registrationNumber: "DL01AB12",
          categoryId: vehiclesRes.categories[0].id,
        }),
      });

      // Illegal characters NOT silently mutated into valid plate
      const dirtyPlate = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: "Mukesh Chandra",
          registrationNumber: "DL@01!AB1234",
          categoryId: vehiclesRes.categories[0].id,
        }),
      });

      // Duplicate registration rejected -> 409
      const dupPlate = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: "Mukesh Chandra",
          registrationNumber: "dl 01 ab 1234",
          categoryId: vehiclesRes.categories[0].id,
        }),
      });

      // Valid Bharat Series registration with lowercase & spaces accepted & normalized
      const bhNum = Math.floor(1000 + Math.random() * 8999);
      const bhCreate = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: "Mukesh Chandra",
          registrationNumber: `23 bh ${bhNum} ab`,
          categoryId: vehiclesRes.categories[1].id,
          make: "Tata",
          model: "Nexon",
        }),
      });
      const bhBody = await bhCreate.json();

      // Clean up newly created test BH vehicle (own vehicle delete works -> 200)
      let ownDeleteStatus = 0;
      if (bhBody?.vehicle?.id) {
        ownDeleteStatus = (await fetch(`/api/vehicles?id=${bhBody.vehicle.id}`, { method: "DELETE" })).status;
      }

      // Attempt to delete ANOTHER customer's vehicle -> 403
      const foreignDeleteStatus = (
        await fetch(`/api/vehicles?id=${otherVehId}`, { method: "DELETE" })
      ).status;

      // 5E: Attempt to reserve ANOTHER customer's vehicle via direct API -> 403
      const fac = await (await fetch("/api/facility/overview")).json();
      const locId = fac.locations[0].id;
      const foreignReserve = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          vehicleId: otherVehId,
          locationId: locId,
          startTime: new Date(Date.now() + 3600000).toISOString(),
          endTime: new Date(Date.now() + 7200000).toISOString(),
        }),
      });

      // 5F: Complaints GET returns ONLY own complaints (no global/unowned/other complaints)
      const cmpData = await (await fetch("/api/complaints")).json();
      const hasNorthInternalComplaint = (cmpData.complaints || []).some(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (c: any) => c.subject === "North Gate Barrier Sensor Issue"
      );

      // 5B: Sessions GET returns ONLY own sessions
      const sessData = await (await fetch("/api/sessions")).json();
      const hasUnownedSession = (sessData.items || []).some(
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (s: any) => s.vehicle?.customer?.email !== "customer@parkflow.local"
      );

      // Direct entry API -> 403
      const entryStatus = (
        await fetch("/api/sessions/entry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            registrationNumber: "DL01AB1234",
            vehicleCategoryId: vehiclesRes.categories[0].id,
            locationId: locId,
          }),
        })
      ).status;

      return {
        hasForeignVehicle,
        badStateStatus: badState.status,
        shortPlateStatus: shortPlate.status,
        dirtyPlateStatus: dirtyPlate.status,
        dupPlateStatus: dupPlate.status,
        bhCreateStatus: bhCreate.status,
        bhNormalized: bhBody?.vehicle?.registrationNumber,
        ownDeleteStatus,
        foreignDeleteStatus,
        foreignReserveStatus: foreignReserve.status,
        hasNorthInternalComplaint,
        hasUnownedSession,
        entryStatus,
      };
    }, foreignVehicleId);

    expect(apiIsolation.hasForeignVehicle).toBe(false);
    expect(apiIsolation.badStateStatus).toBe(400);
    expect(apiIsolation.shortPlateStatus).toBe(400);
    expect(apiIsolation.dirtyPlateStatus).toBe(400);
    expect(apiIsolation.dupPlateStatus).toBe(409);
    expect(apiIsolation.bhCreateStatus).toBe(201);
    expect(apiIsolation.bhNormalized).toMatch(/^23BH\d{4}AB$/);
    expect(apiIsolation.ownDeleteStatus).toBe(200);
    expect(apiIsolation.foreignDeleteStatus).toBe(403);
    expect(apiIsolation.foreignReserveStatus).toBe(403);
    expect(apiIsolation.hasNorthInternalComplaint).toBe(false);
    expect(apiIsolation.hasUnownedSession).toBe(false);
    expect(apiIsolation.entryStatus).toBe(403);

    // 5E: Reservations UI vehicle selector ONLY contains customer's own vehicles
    await page.getByRole("link", { name: "Reservations & Permits" }).click();
    await expect(page).toHaveURL(/\/dashboard\/reservations/);
    const vehicleOptions = await page.getByLabel("Vehicle").locator("option").allInnerTexts();
    expect(vehicleOptions.length).toBe(2);
    expect(vehicleOptions.some((o) => o.includes("DL01AB1234"))).toBe(true);
    expect(vehicleOptions.some((o) => o.includes("MH12XY9876"))).toBe(true);

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Valet role works with assigned permissions and is blocked from Entry/Exit QR console & Cashier billing", async ({
    page,
  }) => {
    await demoSignIn(page, "Valet");

    // Role Quick Actions absent
    await expect(page.getByText("Role Quick Actions")).toHaveCount(0);

    // Entry & Exit (QR) and Billing & Cashier MUST be hidden
    await expect(page.getByRole("link", { name: "Entry & Exit (QR)" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Billing & Cashier" })).toHaveCount(0);

    // Facility & Slots and Maintenance MUST be visible
    await expect(page.getByRole("link", { name: "Facility & Slots" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Maintenance & Assets" })).toBeVisible();

    // Direct route to /dashboard/entry-exit redirects to /dashboard
    await page.goto("/dashboard/entry-exit");
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });

    // API permissions enforced on backend
    const valetApi = await page.evaluate(async () => ({
      facility: (await fetch("/api/facility/overview")).status,
      maintenance: (await fetch("/api/maintenance")).status,
      complaints: (await fetch("/api/complaints")).status,
      entry: (
        await fetch("/api/sessions/entry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        })
      ).status,
      exit: (
        await fetch("/api/sessions/exit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        })
      ).status,
      lookup: (await fetch("/api/sessions/lookup?q=DL01AB1234")).status,
      sessions: (await fetch("/api/sessions")).status,
      billing: (await fetch("/api/billing/pay")).status,
    }));

    expect(valetApi.facility).toBe(200);
    expect(valetApi.maintenance).toBe(200);
    expect(valetApi.complaints).toBe(200);
    expect(valetApi.entry).toBe(403);
    expect(valetApi.exit).toBe(403);
    expect(valetApi.lookup).toBe(403);
    expect(valetApi.sessions).toBe(403);
    expect(valetApi.billing).toBe(403);

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });
});
