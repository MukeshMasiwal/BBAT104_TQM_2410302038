import { test, expect, type Page } from "@playwright/test";

async function demoSignIn(page: Page, roleLabel: string) {
  await page.goto("/login");
  await page.getByTestId("demo-account-grid").getByText(roleLabel, { exact: true }).click();
  await page.getByTestId("demo-signin-btn").click();
  await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
}

test.describe("Phase-2 Quality & Responsive UI Audit", () => {
  test("Q10 Help/FAQ search & About page student details", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await demoSignIn(page, "Admin");

    // Help & FAQ + Interactive Role Quick-Guide (including Valet) + Error Recovery Playbook
    await page.getByRole("link", { name: "Help & FAQ" }).click();
    await expect(page).toHaveURL(/\/dashboard\/help/);
    await expect(page.getByText("Error Handling & Exception Recovery Playbook")).toBeVisible();
    await page.getByLabel("Select role quick guide").selectOption("VALET");
    await expect(page.getByText(/Guide vehicles to allocated bays/i)).toBeVisible();
    await page.getByPlaceholder("Search help topics...").fill("refund");
    await page.getByRole("button", { name: /Why can't I approve a refund/i }).click();
    await expect(page.getByText(/Maker-Checker/i)).toBeVisible();
    await page.screenshot({ path: "docs/evidence/help-desktop.png", fullPage: false });

    // About Page
    await page.getByRole("link", { name: "About Project" }).click();
    await expect(page).toHaveURL(/\/dashboard\/about/);
    await expect(page.getByText("Mukesh Chandra")).toBeVisible();
    await expect(page.getByText("2410302038")).toBeVisible();
    await expect(page.getByText("Q10 – Improve Documentation", { exact: true })).toBeVisible();
    await expect(page.getByText("13 RBAC roles", { exact: true })).toBeVisible();
    await expect(page.getByText("Document & System Version History")).toBeVisible();
    await page.screenshot({ path: "docs/evidence/about-desktop.png", fullPage: false });

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Multi-role access verification (Auditor via credentials, Maintenance Staff)", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 }); // Laptop

    // Auditor (removed from demo cards, still active via credentials) -> TQM Quality & KPIs
    await page.goto("/login");
    await page.getByPlaceholder("user@parkflow.local").fill("auditor@parkflow.local");
    await page.getByPlaceholder("••••••••").fill("Staff@123");
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
    await page.getByRole("link", { name: "TQM Quality & KPIs" }).click();
    await expect(page).toHaveURL(/\/dashboard\/tqm/);
    await expect(page.getByText("Parking Slot Utilization")).toBeVisible({ timeout: 15000 });
    await page.getByRole("button", { name: "FMEA Matrix" }).click();
    await expect(page.getByText("PFM-01")).toBeVisible();
    await page.getByRole("button", { name: "Pareto & Checksheet" }).click();
    await expect(page.getByText("Sample Pre-Audit Baseline Data")).toBeVisible();
    await page.getByRole("button", { name: "PDCA Cycle" }).click();
    await expect(page.getByText("1. PLAN")).toBeVisible();
    await page.screenshot({ path: "docs/evidence/tqm-laptop.png", fullPage: false });
    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);

    // Maintenance Staff -> Maintenance & Assets
    await demoSignIn(page, "Maintenance Staff");
    await page.getByRole("link", { name: "Maintenance & Assets" }).click();
    await expect(page).toHaveURL(/\/dashboard\/maintenance/);
    await expect(page.getByText("Report Equipment / Slot Fault")).toBeVisible({ timeout: 15000 });
    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Tablet (768x1024) and Mobile (375x812) responsive layout & navigation", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 }); // Tablet
    await demoSignIn(page, "Parking Manager");
    await expect(page.getByText("Role Quick Actions")).toHaveCount(0);
    await page.screenshot({ path: "docs/evidence/dashboard-tablet.png", fullPage: false });

    // Mobile viewport
    await page.setViewportSize({ width: 375, height: 812 });
    await page.getByLabel("Open navigation").click();
    await expect(page.getByRole("link", { name: "Reports & Analytics" })).toBeVisible();
    await page.screenshot({ path: "docs/evidence/mobile-drawer.png", fullPage: false });
    await page.getByRole("link", { name: "Reports & Analytics" }).click();
    await expect(page).toHaveURL(/\/dashboard\/reports/);
    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Customer role access to Help/About docs and Public Portal tariffs", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.getByText("Parking Locations & Tariff Portal")).toBeVisible();
    await expect(page.getByText("LOC-MAIN").first()).toBeVisible();

    await demoSignIn(page, "Customer");
    await page.getByRole("link", { name: "Help & FAQ" }).click();
    await expect(page).toHaveURL(/\/dashboard\/help/);
    await page.getByRole("link", { name: "About Project" }).click();
    await expect(page).toHaveURL(/\/dashboard\/about/);
    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });
});
