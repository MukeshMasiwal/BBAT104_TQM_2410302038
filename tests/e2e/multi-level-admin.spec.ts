import { test, expect, type Page } from "@playwright/test";

async function demoSignIn(page: Page, roleLabel: string) {
  await page.goto("/login");
  await page.getByTestId("demo-account-grid").getByText(roleLabel, { exact: true }).click();
  await page.getByTestId("demo-signin-btn").click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
}

async function credentialSignIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByPlaceholder("user@parkflow.local").fill(email);
  await page.getByPlaceholder("••••••••").fill(password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
}

test.describe("Multi-Level Platform Administration & Global Super Admin Security E2E", () => {
  test("Global Super Admin dashboard restrictions, sidebar exclusions, and Create Global Admin flow", async ({
    page,
  }) => {
    await demoSignIn(page, "Global Super Admin");

    // Role Quick Actions removed
    await expect(page.getByText("Role Quick Actions")).toHaveCount(0);

    // Sidebar exclusions: Staff & Shifts, Billing & Cashier, Entry & Exit (QR) MUST be hidden
    await expect(page.getByRole("link", { name: "Staff & Shifts" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Billing & Cashier" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Entry & Exit (QR)" })).toHaveCount(0);

    // Direct API access to excluded modules MUST be blocked with 403
    const blockedApis = await page.evaluate(async () => ({
      staff: (await fetch("/api/staff")).status,
      billingPay: (await fetch("/api/billing/pay")).status,
      entry: (
        await fetch("/api/sessions/entry", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        })
      ).status,
      sessions: (await fetch("/api/sessions")).status,
      healthEndpointStillWorks: (await fetch("/api/health")).status,
    }));
    expect(blockedApis.staff).toBe(403);
    expect(blockedApis.billingPay).toBe(403);
    expect(blockedApis.entry).toBe(403);
    expect(blockedApis.sessions).toBe(403);
    expect(blockedApis.healthEndpointStillWorks).toBe(200);

    // Global Control Centre UI checks
    await page.getByRole("link", { name: "Global Control Centre" }).click();
    await expect(page).toHaveURL(/\/dashboard\/platform/);
    await expect(page.getByText("Area-Wise Performance Comparison")).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("cell", { name: "LOC-MAIN" }).first()).toBeVisible();
    await expect(page.getByRole("cell", { name: "LOC-NORTH" }).first()).toBeVisible();

    // Facility-specific Administrative Alerts & System/Neon DB Health MUST be hidden
    await expect(page.getByText("Administrative Alert")).toHaveCount(0);
    await expect(page.getByText("System & Neon DB Health")).toHaveCount(0);

    // Dedicated Create Global Admin card MUST be visible
    await expect(page.getByTestId("create-global-admin-card")).toBeVisible();

    // Verify Global Admin creation API + duplicate rejection + no credential exposure + audit log
    const uniqueEmail = `global.qa.${Date.now()}@parkflow.local`;
    const createResult = await page.evaluate(async (email) => {
      const res1 = await fetch("/api/platform/global-admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "QA Global Admin",
          email,
          password: "StrongPassword123",
        }),
      });
      const body1 = await res1.json();

      // Duplicate check -> 409
      const res2 = await fetch("/api/platform/global-admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "QA Global Admin Dup",
          email,
          password: "StrongPassword123",
        }),
      });

      // Immediately suspend QA Global Admin so only primary remains active for last-admin test
      if (body1?.user?.id) {
        await fetch("/api/platform/area-admins", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "TOGGLE_STATUS", userId: body1.user.id, isActive: false }),
        });
      }

      // Check audit log recorded GLOBAL_ADMIN_CREATED
      const plat = await (await fetch("/api/platform")).json();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const hasAudit = (plat.recentAudits || []).some((a: any) => a.action === "GLOBAL_ADMIN_CREATED");

      return {
        status1: res1.status,
        body1,
        status2: res2.status,
        hasAudit,
        hasAlertsInPayload: "alerts" in plat,
        hasHealthInPayload: "health" in plat,
      };
    }, uniqueEmail);

    expect(createResult.status1).toBe(201);
    expect(createResult.body1.user.email).toBe(uniqueEmail);
    expect(createResult.body1.user.roleCode).toBe("SUPER_ADMIN");
    expect(JSON.stringify(createResult.body1)).not.toContain("StrongPassword123");
    expect(JSON.stringify(createResult.body1)).not.toContain("passwordHash");
    expect(createResult.status2).toBe(409);
    expect(createResult.hasAudit).toBe(true);
    expect(createResult.hasAlertsInPayload).toBe(false);
    expect(createResult.hasHealthInPayload).toBe(false);

    // Attempt to suspend last active Global Super Admin -> must return 400 error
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

  test("Facility Admin sees only own facility alerts and cannot escalate to Global Super Admin", async ({
    page,
  }) => {
    await demoSignIn(page, "Admin");

    await page.getByRole("link", { name: "Admin & Audit" }).click();
    await expect(page).toHaveURL(/\/dashboard\/admin/);

    // Facility Admin for LOC-MAIN must see LOC-MAIN alert and NEVER LOC-NORTH alerts
    const adminCheck = await page.evaluate(async () => {
      const data = await (await fetch("/api/admin")).json();
      const escalateRes = await fetch("/api/platform/global-admins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Escalated Admin",
          email: `esc.admin.${Date.now()}@parkflow.local`,
          password: "StrongPassword123",
        }),
      });
      return {
        alerts: data.alerts || [],
        escalateStatus: escalateRes.status,
      };
    });

    expect(adminCheck.alerts.length).toBeGreaterThan(0);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(adminCheck.alerts.every((a: any) => a.locationCode === "LOC-MAIN")).toBe(true);
    expect(adminCheck.escalateStatus).toBe(403);

    await expect(page.getByTestId("facility-admin-alerts")).toBeVisible();
    await expect(page.getByText(/\[LOC-MAIN\]/).first()).toBeVisible();

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Area Super Admin sees only assigned area & is blocked from cross-area/global APIs", async ({
    page,
  }) => {
    // Area Super Admin is removed from demo cards, so sign in with standard email/password form
    await credentialSignIn(page, "area.main@parkflow.local", "Admin@123");

    // Global Control Centre link must not be shown
    await expect(page.getByRole("link", { name: "Global Control Centre" })).toHaveCount(0);

    await page.getByRole("link", { name: "Area Admin Console" }).click();
    await expect(page).toHaveURL(/\/dashboard\/area-admin/);
    await expect(page.getByText(/Central Campus Parking Complex/)).toBeVisible({ timeout: 15000 });

    // Direct API call to Global Control Centre & Global Admin creation must return 403
    const checks = await page.evaluate(async () => {
      const platformStatus = (await fetch("/api/platform")).status;
      const globalCreateStatus = (
        await fetch("/api/platform/global-admins", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: "Rogue Global",
            email: `rogue.global.${Date.now()}@parkflow.local`,
            password: "StrongPassword123",
          }),
        })
      ).status;
      const area = await (await fetch("/api/area-admin")).json();
      const escalationStatus = (
        await fetch("/api/area-admin", {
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
        })
      ).status;
      return { platformStatus, globalCreateStatus, escalationStatus };
    });

    expect(checks.platformStatus).toBe(403);
    expect(checks.globalCreateStatus).toBe(403);
    expect(checks.escalationStatus).toBe(403);

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });
});
