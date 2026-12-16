import { test, expect } from "@playwright/test";

test.describe("Multi-Level Platform Administration E2E", () => {
  test("Global Super Admin views Control Centre & cannot deactivate last Global Super Admin", async ({ page }) => {
    await page.goto("/login");
    await page.getByText("Global Super Admin", { exact: true }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    await page.getByRole("link", { name: "Global Control Centre" }).click();
    await expect(page).toHaveURL(/\/dashboard\/platform/);
    await expect(page.getByText("Area-Wise Performance Comparison")).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("cell", { name: "LOC-MAIN" }).first()).toBeVisible();
    await expect(page.getByRole("cell", { name: "LOC-NORTH" }).first()).toBeVisible();

    // Attempt to suspend last active Global Super Admin -> must return 400 error alert
    const suspendResult = await page.evaluate(async () => {
      const me = await (await fetch("/api/auth/me")).json();
      const res = await fetch("/api/platform/area-admins", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "TOGGLE_STATUS", userId: me.user.id, isActive: false }),
      });
      return { status: res.status, body: await res.json() };
    });
    expect(suspendResult.status).toBe(400);
    expect(suspendResult.body.error).toMatch(/last active Global Super Admin/i);

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Area Super Admin sees only assigned area & is blocked from cross-area/global APIs", async ({ page }) => {
    await page.goto("/login");
    await page.getByText("Area Super Admin (Main)", { exact: true }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    // Global Control Centre link must not be shown
    await expect(page.getByRole("link", { name: "Global Control Centre" })).toHaveCount(0);

    await page.getByRole("link", { name: "Area Admin Console" }).click();
    await expect(page).toHaveURL(/\/dashboard\/area-admin/);
    await expect(page.getByText(/Central Campus Parking Complex/)).toBeVisible({ timeout: 15000 });

    // Direct API call to Global Control Centre must return 403
    const platformStatus = await page.evaluate(async () => (await fetch("/api/platform")).status);
    expect(platformStatus).toBe(403);

    // Direct API call attempting privilege escalation to SUPER_ADMIN must return 403
    const escalationStatus = await page.evaluate(async () => {
      const area = await (await fetch("/api/area-admin")).json();
      const res = await fetch("/api/area-admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "STAFF",
          locationId: area.selectedLocationId,
          name: "Rogue Admin",
          email: `rogue.${Date.now()}@parkflow.local`,
          password: "Password@123",
          roleCode: "SUPER_ADMIN",
          department: "Ops",
          designation: "Hacker",
        }),
      });
      return res.status;
    });
    expect(escalationStatus).toBe(403);

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });
});
