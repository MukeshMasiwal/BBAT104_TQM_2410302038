# Phase-2 Quality & Security Audit Report

**Project:** ParkFlow TQM — Parking Management System  
**Student:** Mukesh Chandra | **Roll No:** `2410302038` | **Section:** B | **Course:** B.Tech CSE (AI & ML)  
**Quality Goal:** Q10 – Improve Documentation  
**Audit Date:** 2026-12-16  

---

## 1. Test Execution Summary

| Suite | Command | Result |
| :--- | :--- | :--- |
| Unit Tests (Vitest) | `npm test` | **10/10 Passed** |
| Live Neon DB Integration & Security Audit | `npx tsx tests/integration/audit.ts` | **7/7 Passed** |
| Playwright E2E & Responsive UI Audit | `npx playwright test --reporter=list` | **6/6 Passed** |
| Static Analysis & Build | `npm run lint && npx tsc --noEmit && npm run build` | **Passed (0 errors)** |

---

## 2. Detailed Test Case Matrix

| Test Case ID | Module | Test Scenario | Expected Result | Actual Result | Pass/Fail | Defect Severity | Corrective Action | Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **AUD-01** | M01/M02/M03/M05 | Complete vehicle lifecycle: Registration → 2W Entry → QR Ticket → Lookup → 90m Bill → Unpaid Exit Blocked → Idempotent Cash Payment → Exit → Slot Released | Compatible 2W slot (`A-01`) allocated; bill ₹40.00 generated; unpaid exit blocked; duplicate payment deduplicated; exit closes session (`CLOSED`) and releases slot to `AVAILABLE`; closed QR scan rejected | Executed against Neon DB: `Plate KA02W3934 -> Slot A-01 -> Bill ₹40 -> CLOSED & Released` | **PASS** | None (earlier `P2028` timeout fixed) | Increased Prisma `$transaction` `timeout` to `20000ms` and parallelized pre-entry queries | `tests/integration/audit.ts` (`AUD-01`) |
| **AUD-02** | M02/M03 | Concurrent slot allocation (`Promise.all` racing 2 vehicles for identical `preferredSlotId`) | Exactly 1 request wins the slot; second request fails with `SLOT_CONFLICT` | `1 succeeded, 1 rejected with SLOT_CONFLICT on slot B-02` | **PASS** | None | Atomic `updateMany({ where: { id, status: 'AVAILABLE' } })` + `activeSlotId` unique constraint | `tests/integration/audit.ts` (`AUD-02`) |
| **AUD-03** | M03 | Invalid QR / ticket lookup (`TKT-INVALID-99999`) | Rejected with `SESSION_NOT_FOUND` (HTTP 404) | Rejected with `No matching parking session found` | **PASS** | None | None required | `tests/integration/audit.ts` (`AUD-03`) |
| **AUD-04** | Database | Mid-transaction failure rollback | Zero partial rows persisted in PostgreSQL | Simulated failure rolled back `BackupLog` insert cleanly | **PASS** | None | None required | `tests/integration/audit.ts` (`AUD-04`) |
| **AUD-05** | M10 | Audit trail completeness for Entry, Payment, Exit | Audit records persisted with actor, module, entity, timestamp | `Verified 9 critical transaction audit logs in PostgreSQL` | **PASS** | None | None required | `tests/integration/audit.ts` (`AUD-05`) |
| **AUD-06** | M10 RBAC | Least-privilege enforcement across all 13 roles | Restricted actions denied to non-privileged roles; allowed to authorized roles | Verified permissions for Customer, Maintenance, Attendant, Reservation, Finance, Auditor, Super Admin | **PASS** | None | None required | `tests/integration/audit.ts` (`AUD-06`) |
| **AUD-07** | Security | Secret & environment variable exposure scan across client components | 0 occurrences of `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, or credentials in `src/components/` | First run flagged `DIRECT_URL` placeholder in `help-client.tsx`; fixed and re-verified `0 exposed secrets` across 20 files | **PASS** | Low | Replaced `$DIRECT_URL` doc placeholder with `<NEON_DIRECT_CONNECTION_STRING>` | `tests/integration/audit.ts` (`AUD-07`) |
| **UNIT-01..10** | M01/M05/M10 | Billing grace period, hourly ceiling, daily max cap, lost ticket penalty, permit waiver, negative duration guard, plate normalization, RBAC checks | All 10 unit assertions pass | `10/10 passed` in Vitest | **PASS** | None | None required | `tests/unit/core.test.ts` |
| **E2E-01** | Public / M01 | Public landing page live availability & tariffs | Displays available/total slots and rate table | Rendered and verified in Chromium | **PASS** | None | None required | `tests/e2e/parking-flow.spec.ts` |
| **E2E-02** | M03 / Auth | Entry Operator login, vehicle entry, QR generation, duplicate rejection, logout | QR ticket generated, duplicate plate rejected, logout redirects to `/login` | Passed in Chromium | **PASS** | None | None required | `tests/e2e/parking-flow.spec.ts` |
| **E2E-03** | M10 RBAC | Cashier attempts direct navigation to `/dashboard/admin` | Server blocks access and redirects to `/dashboard` | Redirected to `/dashboard` | **PASS** | None | None required | `tests/e2e/parking-flow.spec.ts` |
| **UI-Q10** | Q10 Docs | Help/FAQ search (`refund`), accordion expand, About page (`Mukesh Chandra`, `2410302038`, `Q10 – Improve Documentation`) | Search filters FAQs, accordion reveals answer, About displays exact student/project info | Passed on Desktop (`1440x900`) | **PASS** | Low | Updated test to expand collapsed shadcn `AccordionItem` after filtering | `docs/evidence/help-desktop.png`, `docs/evidence/about-desktop.png` |
| **UI-ROLES** | M07 / TQM | Auditor views TQM KPIs; Maintenance Staff views Maintenance & Assets on Laptop (`1280x720`) | Role-specific navigation and data load cleanly | Passed in Chromium | **PASS** | None | None required | `docs/evidence/tqm-laptop.png` |
| **UI-RESP** | Responsive | Tablet (`768x1024`) and Mobile (`375x812`) drawer navigation, Reports page, and Logout | Mobile drawer opens, navigates to Reports, logout works | Passed across Tablet & Mobile viewports | **PASS** | None | None required | `docs/evidence/dashboard-tablet.png`, `docs/evidence/mobile-drawer.png` |
