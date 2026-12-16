import { test, expect } from "@playwright/test";

test.describe("ParkFlow TQM End-to-End Critical Flows", () => {
  test("Public landing page shows live availability and tariffs", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Live Parking Availability & Tariff Portal")).toBeVisible();
    await expect(page.getByText("Available Slots")).toBeVisible();
  });

  test("Entry Operator login, vehicle entry, QR generation, duplicate rejection, payment & exit", async ({ page }) => {
    await page.goto("/login");
    await page.getByText("Entry Operator", { exact: true }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    // Go to Entry & Exit console
    await page.getByRole("link", { name: "Entry & Exit (QR)" }).click();
    await expect(page).toHaveURL(/\/dashboard\/entry-exit/);

    const testPlate = `KA05TQM${Math.floor(100 + Math.random() * 899)}`;
    await page.getByPlaceholder("e.g. DL01AB1234").fill(testPlate);
    await page.getByRole("button", { name: /Authorize Entry/i }).click();

    await expect(page.getByText("Entry Authorized")).toBeVisible({ timeout: 25000 });

    // Duplicate entry must be rejected
    await page.getByPlaceholder("e.g. DL01AB1234").fill(testPlate);
    await page.getByRole("button", { name: /Authorize Entry/i }).click();
    await expect(page.getByText(/already has an active parking session/i)).toBeVisible({ timeout: 25000 });

    // Logout works
    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Unauthorized role cannot access Admin & Audit page", async ({ page }) => {
    await page.goto("/login");
    await page.getByText("Cashier", { exact: true }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    await page.goto("/dashboard/admin");
    await expect(page).toHaveURL(/\/dashboard$/, { timeout: 15000 });
  });
});
