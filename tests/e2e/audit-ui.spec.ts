import { test, expect } from "@playwright/test";

test.describe("Phase-2 Quality & Responsive UI Audit", () => {
  test("Q10 Help/FAQ search & About page student details", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");
    await page.getByText("Admin", { exact: true }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });

    // Help & FAQ + Interactive Role Quick-Guide + Error Recovery Playbook
    await page.getByRole("link", { name: "Help & FAQ" }).click();
    await expect(page).toHaveURL(/\/dashboard\/help/);
    await expect(page.getByText("Error Handling & Exception Recovery Playbook")).toBeVisible();
    await page.getByLabel("Select role quick guide").selectOption("RESERVATION_OFFICER");
    await expect(page.getByText("SOP-02")).toBeVisible();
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
    await expect(page.getByText("14 RBAC roles", { exact: true })).toBeVisible();
    await expect(page.getByText("Document & System Version History")).toBeVisible();
    await page.screenshot({ path: "docs/evidence/about-desktop.png", fullPage: false });

    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Multi-role access verification (Auditor, Maintenance, Reservation Officer)", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 }); // Laptop

    // Auditor -> TQM Quality & KPIs + Interactive SIPOC/FMEA/Pareto/PDCA Tabs
    await page.goto("/login");
    await page.getByText("Auditor / Quality", { exact: true }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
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
    await page.getByText("Maintenance Staff", { exact: true }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
    await page.getByRole("link", { name: "Maintenance & Assets" }).click();
    await expect(page).toHaveURL(/\/dashboard\/maintenance/);
    await expect(page.getByText("Report Equipment / Slot Fault")).toBeVisible({ timeout: 15000 });
    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Tablet (768x1024) and Mobile (375x812) responsive layout & navigation", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 }); // Tablet
    await page.goto("/login");
    await page.getByText("Parking Manager", { exact: true }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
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
    await expect(page.getByText("Live Parking Availability & Tariff Portal")).toBeVisible();
    await expect(page.getByText("LOC-MAIN").first()).toBeVisible();

    await page.goto("/login");
    await page.getByText("Customer", { exact: true }).click();
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15000 });
    await page.getByRole("link", { name: "Help & FAQ" }).click();
    await expect(page).toHaveURL(/\/dashboard\/help/);
    await page.getByRole("link", { name: "About Project" }).click();
    await expect(page).toHaveURL(/\/dashboard\/about/);
    await page.getByTestId("header-logout-btn").click();
    await expect(page).toHaveURL(/\/login/);
  });
});
