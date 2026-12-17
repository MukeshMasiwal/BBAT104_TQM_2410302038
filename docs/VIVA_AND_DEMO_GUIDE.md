# ParkFlow TQM — Final Demonstration & Viva Readiness Guide

**Course:** BBAT104 – Fundamentals of Total Quality Management (2026–27)  
**Student:** Mukesh Chandra | **Reg. No:** `2410302038` | **Goal:** Q10 – Improve Documentation  
**Live Deployment:** https://bbat-104-tqm-2410302038.vercel.app

---

## 1. 7-Minute Live Evaluation Demonstration Flow

1. **Public Portal & Transparency (`/`):**
   - Point out active parking location cards (`LOC-MAIN`, `LOC-NORTH`), operating hours, and location-labelled tariff table (without exposing live capacity/occupancy statistics publicly).
2. **Role-Based Governance (`/login`):**
   - Click different demo role cards (`Global Super Admin`, `Admin`, `Cashier`, `Valet`, `Customer`) to show live inspection of exact RBAC permissions before server-side demo sign-in (with zero passwords in frontend code).
3. **Multi-Level Isolation (`/dashboard/platform` → `/dashboard/area-admin`):**
   - Demonstrate how Global Super Admin views consolidated locations & Area Admin assignments, while Area Super Admin Main is strictly confined to `LOC-MAIN` (`403` on foreign location access).
4. **End-to-End Vehicle Lifecycle (`/dashboard/entry-exit` → `/dashboard/billing`):**
   - Register a vehicle → show atomic compatible slot claim + QR pass generation → show duplicate vehicle rejection (`409`) → lookup QR/plate at exit → show unpaid gate hold (`402`) → settle via Cash (`CASH_COUNTER`) or Test UPI (`TEST_DIGITAL_GATEWAY`) → authorize exit & show slot freed to `AVAILABLE`.
5. **TQM Quality Hub & Q10 Documentation (`/dashboard/tqm`, `/dashboard/help`, `/dashboard/about`):**
   - Demonstrate Live DB KPIs alongside Interactive **SIPOC & CTQ**, **FMEA Matrix**, **Pareto Checksheet** (explicitly labelled Sample Baseline Data), **PDCA Cycle**, and live Defect/CAPA closure (`Verify & Close`).
   - Open `/dashboard/help` → switch the **13-role Quick-Guide** selector, search FAQs (`refund`), and display the Error Recovery Playbook.
   - Open `/dashboard/about` → verify `Mukesh Chandra`, `2410302038`, `Q10 – Improve Documentation`, Scope Boundaries, and Document Version History.

---

## 2. Anticipated Examiner Viva Questions & Verified Evidence Answers

| Examiner Question | Direct Verified Answer | Evidence Reference |
| :--- | :--- | :--- |
| **Why is Quality Goal Q10 prioritized on this project?** | Poor documentation causes operator guesswork, unclear exception recovery (`26%` of sample baseline defects), and unstandardized audits. Q10 embeds living SOPs right inside operational workflows. | `docs/TQM_QUALITY_PORTFOLIO.md` (§5–6), `/dashboard/help` |
| **How does your system actually prevent double slot allocation?** | Entry wraps slot selection inside an ACID transaction with an atomic conditional update (`AVAILABLE -> OCCUPIED`) and a PostgreSQL unique active-slot constraint (`activeSlotId`), verified by concurrent race testing. | `src/lib/parking-service.ts`, `tests/integration/audit.ts` (`AUD-02`) |
| **Where do you distinguish sample data from real operational metrics?** | KPI cards on `/dashboard/tqm` compute live counts (`Live DB`), `Defect` records carry `isSampleData`, digital payments flag `isTestMode: true`, and the Pre-Audit Checksheet (`N=50`) is labelled `Sample Pre-Audit Baseline Data`. | `/dashboard/tqm`, `src/lib/payment-provider.ts` |
| **How do you verify all 13 roles rather than hiding buttons?** | Every API handler and Server Component invokes `requirePermission(module, action)` + `getUserScopeContext(user)` + customer ownership checks server-side and returns HTTP `403` / redirects even on direct API or URL tampering. | `src/lib/auth.ts`, `src/lib/scope.ts`, `tests/e2e/cross-area-isolation.spec.ts` |
| **What was your highest Process FMEA risk and reduction?** | `PFM-01` (Simultaneous bay claim: `S=8, O=4, D=5`, Initial RPN `160`) reduced by `90.0%` to Residual RPN `16` (`8×1×2`); total portfolio RPN dropped `89.1%` (`1,248 → 136`). | `docs/TQM_QUALITY_PORTFOLIO.md` (§3), `tests/unit/` |

---

## 3. Evidence Artifact Quick Map

| Artifact | Purpose | Path |
| :--- | :--- | :--- |
| Presentation Deck | 26-slide Process & TQM presentation | `docs/ParkFlow_TQM_Final_Presentation.pptx` |
| Live UI Screenshots | 11 portal captures (`1440×900`) for reports | `docs/screenshots/01_*.png` .. `11_*.png` |
| Test Screenshots | Automated Playwright E2E responsive captures | `docs/evidence/*.png` |
| Audit Report | Full Compliance Matrix, CAPA Plan & Marks Estimate | `docs/QUALITY_AUDIT_REPORT.md` |
