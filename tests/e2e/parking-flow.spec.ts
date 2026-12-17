import { test, expect, type Page } from "@playwright/test";

async function demoSignIn(page: Page, roleLabel: string) {
  await page.goto("/login");
  await page.getByTestId("demo-account-grid").getByText(roleLabel, { exact: true }).click();
  await page.getByTestId("demo-signin-btn").click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
}

test.describe("ParkFlow TQM End-to-End Critical Flows", () => {
  test("Public landing page hides live capacity counters and keeps locations & tariffs", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Parking Locations & Tariff Portal")).toBeVisible();
    await expect(page.getByText("Parking Locations", { exact: true })).toBeVisible();
    await expect(page.getByText("Current Parking Tariffs")).toBeVisible();
    await expect(page.getByText("LOC-MAIN").first()).toBeVisible();
    // Live slot/capacity counters MUST be removed
    await expect(page.getByText(/Available Slots/i)).toHaveCount(0);
    await expect(page.getByText(/Total Capacity/i)).toHaveCount(0);
  });

  test("Demo login page shows only approved 8 roles and hides removed 8 roles", async ({ page }) => {
    await page.goto("/login");
    const grid = page.getByTestId("demo-account-grid");

    // Active 8 demo roles
    for (const kept of [
      "Global Super Admin",
      "Admin",
      "Parking Manager",
      "Parking Supervisor",
      "Cashier",
      "Valet",
      "Maintenance Staff",
      "Customer",
    ]) {
      await expect(grid.getByText(kept, { exact: true })).toBeVisible();
    }

    // Removed 8 demo roles
    for (const removed of [
      "Area Super Admin (Main)",
      "Area Super Admin (North)",
      "Parking Attendant",
      "Reservation Officer",
      "Entry Operator",
      "Exit Operator",
      "Finance Officer",
      "Auditor / Quality",
    ]) {
      await expect(grid.getByText(removed, { exact: true })).toHaveCount(0);
    }
  });

  test("Cashier complete lifecycle: vehicle entry, QR generation, Print QR Ticket, duplicate rejection, bill, exit & slot release", async ({
    page,
  }) => {
    await demoSignIn(page, "Cashier");

    // Role Quick Actions must be absent
    await expect(page.getByText("Role Quick Actions")).toHaveCount(0);

    // Entry & Exit (QR) must be visible to Cashier
    await page.getByRole("link", { name: "Entry & Exit (QR)" }).click();
    await expect(page).toHaveURL(/\/dashboard\/entry-exit/);

    // Invalid plate must NOT display ticket
    await page.getByPlaceholder(/DL01AB1234/i).fill("ZZ01AB1234");
    await page.getByLabel("Vehicle Category").selectOption({ label: "Four-Wheeler" });
    await page.getByRole("button", { name: /Authorize Entry/i }).click();
    await expect(page.getByText(/Invalid Indian state\/UT code/i)).toBeVisible();
    await expect(page.getByTestId("printable-qr-ticket")).toHaveCount(0);

    // Valid standard Indian plate with lowercase & spaces (normalized)
    const num = Math.floor(1000 + Math.random() * 8999);
    const rawPlate = `ka 05 ab ${num}`;
    const normalizedPlate = `KA05AB${num}`;

    await page.getByPlaceholder(/DL01AB1234/i).fill(rawPlate);
    await page.getByLabel("Vehicle Category").selectOption({ label: "Four-Wheeler" });
    await page.getByRole("button", { name: /Authorize Entry/i }).click();

    await expect(page.getByText("Entry Authorized")).toBeVisible({ timeout: 25000 });

    // Printable QR Ticket must show all required fields + Print QR Ticket button
    const ticket = page.getByTestId("printable-qr-ticket");
    await expect(ticket).toBeVisible();
    await expect(ticket.getByText("ParkFlow TQM")).toBeVisible();
    await expect(ticket.getByAltText("Parking Ticket QR Code")).toBeVisible();
    await expect(ticket.getByText(normalizedPlate)).toBeVisible();
    await expect(ticket.getByText("Four-Wheeler")).toBeVisible();
    await expect(ticket.getByText(/Central Campus Parking Complex/)).toBeVisible();
    await expect(ticket.getByText(/TKT-/)).toBeVisible();
    await expect(ticket.getByText(/SES-/)).toBeVisible();

    // Verify Print QR Ticket button triggers window.print()
    await page.evaluate(() => {
      (window as unknown as { __printed?: boolean }).__printed = false;
      window.print = () => {
        (window as unknown as { __printed?: boolean }).__printed = true;
      };
    });
    const printBtn = page.getByTestId("print-qr-ticket-btn");
    await expect(printBtn).toBeVisible();
    await expect(printBtn).toHaveText(/Print QR Ticket/);
    await printBtn.click();
    const didPrint = await page.evaluate(() => (window as unknown as { __printed?: boolean }).__printed);
    expect(didPrint).toBe(true);

    // Duplicate entry must be rejected and NOT display a new ticket
    await page.getByPlaceholder(/DL01AB1234/i).fill(normalizedPlate);
    await page.getByLabel("Vehicle Category").selectOption({ label: "Four-Wheeler" });
    await page.getByRole("button", { name: /Authorize Entry/i }).click();
    await expect(page.getByText(/already has an active parking session/i)).toBeVisible({ timeout: 25000 });
    await expect(page.getByTestId("printable-qr-ticket")).toHaveCount(0);

    // Exit Verification, Billing & Slot Release as Cashier
    await page.getByRole("button", { name: /Exit Verification & Settlement/i }).click();
    await page.getByPlaceholder(/Scan QR payload/i).fill(normalizedPlate);
    await page.getByRole("button", { name: /Lookup Session/i }).click();
    await expect(page.getByText(/Session & Duration Details/i)).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: /Generate Bill/i }).click();
    await expect(page.getByText("PAID", { exact: true })).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: /Authorize Exit & Release Slot/i }).click();
    await expect(page.getByText(/is now AVAILABLE/i)).toBeVisible({ timeout: 15000 });

    // Cashier cannot access Admin & Audit page
    await page.goto("/dashboard/admin");
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });
});
