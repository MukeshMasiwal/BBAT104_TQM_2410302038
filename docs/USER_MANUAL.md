# ParkFlow TQM — Comprehensive User Manual

**Document ID:** `PF-UM-2026` | **Version:** `v3.2`  
**Project:** Parking Management System (ParkFlow TQM) — BBAT104 Fundamentals of TQM (Academic Session 2026–27)  
**Author:** Mukesh Chandra | **Registration / Roll No:** `2410302038` | **Section:** B (`B.Tech CSE AI & ML`)  
**Assigned Quality Goal:** **Q10 – Improve Documentation**

---

## Document Navigation
- [System Architecture, Scope & SRS Traceability](ARCHITECTURE_AND_SCOPE.md)
- [Standard Operating Procedures (SOP-01 to SOP-09)](SOP_MANUAL.md)
- [TQM Quality Tools Portfolio (SIPOC, CTQ, FMEA, Pareto, Fishbone, PDCA)](TQM_QUALITY_PORTFOLIO.md)
- [Q10 & BBAT104 Quality Audit Report](QUALITY_AUDIT_REPORT.md)
- [Final Demonstration & Viva Guide](VIVA_AND_DEMO_GUIDE.md)

---

## 1. System Overview, Scope & Known Limitations
ParkFlow TQM standardizes multi-location vehicle entry/exit, compatible slot assignment, dynamic billing, reservations/permits, preventive maintenance, complaint handling, and TQM quality reviews across **13 least-privilege RBAC roles**.

- **Operational Facilities Included:** Main Plaza (`LOC-MAIN`) and North Hub (`LOC-NORTH`), covering Two-Wheeler (`2W`), Four-Wheeler (`4W`), and Electric Vehicle (`EV`) zones.
- **Explicit Boundaries:**
  1. Digital UPI and Card transactions run against `TEST_DIGITAL_GATEWAY` (`isTestMode: true`) until live merchant gateway credentials are supplied. Counter `CASH` settlements run without test flags.
  2. Hardware barriers/ANPR scanners integrate via authenticated device event endpoints (`/api/devices/event`) rather than direct proprietary serial drivers.
  3. Sample pre-audit Defect Checksheets are explicitly flagged as Sample Baseline Data and kept distinct from live PostgreSQL KPIs and defects.

---

## 2. Getting Started, Sign-In & Safe Session Termination
1. Open the **Public Portal** (`/`) to review active parking locations, operating hours, and tariff tables (live slot occupancy and capacity counters are kept internal and not displayed publicly).
2. Click **Sign In** (`/login`) to open the authentication console alongside the interactive **Role Permission Matrix**.
3. Enter credentials for your assigned role (or select one of the active demo role cards to inspect permissions and launch a server-authenticated demo session without exposing credentials in client code).
4. Your sidebar (`DashboardShell`) filters dynamically to modules permitted for your role. Server routes independently enforce authorization and return HTTP `403` on unauthorized requests.
5. **Mandatory Shift Sign-Off:** Always click **Logout** in the top header or bottom sidebar before stepping away. This revokes your server-side `LoginSession` row in PostgreSQL immediately.

---

## 3. Complete 13-Role Directory & Workspace Guide

| # | Role | Primary Workspace(s) | Operational & Quality Responsibilities | SOP Ref |
| :-: | :--- | :--- | :--- | :---: |
| 1 | **Global Super Admin** | `/dashboard/platform`, `/dashboard/admin` | Create/manage locations, zones, Global Admins, Area Super Admins, global config & platform audits | SOP-07 |
| 2 | **Area Super Admin** | `/dashboard/area-admin`, `/dashboard/reports` | Manage scoped locations/zones, scoped staff, local tariffs, facility alerts & area complaints/defects | SOP-07 |
| 3 | **Admin** | `/dashboard/admin`, `/dashboard/staff` | Assigned facility user lifecycle, facility-specific alerts, device keys & scoped audit logs | SOP-07/08 |
| 4 | **Parking Manager** | `/dashboard/reports`, `/dashboard/tqm` | Occupancy/revenue trends, recent sessions review, rate approvals, CAPA oversight & KPI verification | SOP-03/09 |
| 5 | **Parking Supervisor** | `/dashboard/maintenance`, `/dashboard/staff` | Verify repaired bays before reopen, oversee shift handovers & approve operational exceptions | SOP-06 |
| 6 | **Cashier** | `/dashboard/entry-exit`, `/dashboard/billing`, `/dashboard/staff` | Exclusive Entry & Exit (QR) console: register arrivals, print QR tickets, generate bills, collect payments, verify exits, release bays & close shift | SOP-01/03/04 |
| 7 | **Valet** | `/dashboard/facility`, `/dashboard/maintenance` | Guide vehicles to allocated bays, assist drivers with parking/retrieval, update slot map & report faults/incidents (no Cashier QR console/billing access) | SOP-02/06 |
| 8 | **Parking Attendant** | `/dashboard/facility`, `/dashboard/maintenance` | Inspect visual bay map, direct vehicles to allocated bays, report damaged bays/obstructions | SOP-02/06 |
| 9 | **Reservation Officer** | `/dashboard/reservations` | Create capacity-checked bookings, handle cancellations/no-shows, issue/renew permits | SOP-02 |
| 10 | **Maintenance Staff** | `/dashboard/maintenance` | Log faulty barriers/sensors (auto-quarantining bays), execute work orders, log repair notes | SOP-06 |
| 11 | **Accounts / Finance Officer** | `/dashboard/billing`, `/dashboard/reports` | Approve/reject Maker-Checker refunds, audit variances, export financial CSVs | SOP-04 |
| 12 | **Auditor / Quality Officer** | `/dashboard/tqm`, `/dashboard/admin` | Track 6 Live DB KPIs, record defects with 5M root causes, verify CAPA closure, inspect audit trail | SOP-08/09 |
| 13 | **Customer / Driver** | `/dashboard/facility`, `/dashboard/customers`, `/dashboard/reservations`, `/dashboard/complaints` | View All/Available slots, register/manage own vehicles (Indian plate validation), book own vehicles, view own sessions & file own complaints | SOP-02/05 |

---

## 4. Core Operational Workflows (Step-by-Step)
*(Full checklists and Poka-Yoke matrices appear in [docs/SOP_MANUAL.md](SOP_MANUAL.md).)*

### 4.1 Vehicle Entry & Signed QR Issuance (`SOP-01`)
1. Go to **Entry & Exit (QR)** → **Vehicle Entry & QR Ticket**.
2. Enter the registration plate (automatically normalized uppercase without spaces/hyphens), choose exact **Vehicle Category** (`Two-Wheeler`, `Four-Wheeler`, `Electric Vehicle`), **Parking Location**, and **Entry Gate**.
3. Click **Authorize Entry & Issue QR Ticket**.
4. Verify the assigned slot number (matching the vehicle category) and print/display the generated QR ticket.
5. **If rejected (`409 DUPLICATE_ACTIVE_SESSION`):** The vehicle already has an active open stay. Locate it under Exit Verification and settle/close it first.

### 4.2 Capacity-Checked Reservations & Permits (`SOP-02`)
1. Open **Reservations & Permits**, choose Location, Vehicle, Customer, and valid time window (`endTime > startTime`).
2. Attempting to book beyond operational capacity for that vehicle category fails cleanly (`409 CAPACITY_EXCEEDED`).
3. Elapsed `CONFIRMED` bookings automatically expire (`EXPIRED`) when reservations are refreshed.

### 4.3 Exit Verification, Settlement & Slot Release (`SOP-03`)
1. In **Exit Verification & Settlement**, scan the QR code or enter the ticket code / plate and click **Lookup Session**.
2. Verify duration and estimated fee (stays `<= 15 min` grace are `₹0`; longer stays round up hourly and cap at `dailyMaxRate`; active permits waive base fee). Check **Lost Ticket Case** if the driver misplaced their ticket.
3. Click **Generate Bill**, select payment method (`CASH`, `UPI`, or `CARD`), and click **Collect Payment**.
4. Once status reads `PAID`, click **Authorize Exit & Release Slot**. The bay resets to `AVAILABLE` and logs `SlotStatusHistory`.
5. **Unpaid Hold (`402`):** Exit is refused until payment completes or a Supervisor/Manager submits **Approve Exceptional Exit** with a mandatory audit reason.

### 4.4 Maker-Checker Refunds (`SOP-04`)
1. In **Billing & Cashier**, select any `SUCCESS` payment, enter refund amount (`<= remaining refundable balance`), and enter a clear reason.
2. A different Finance Officer, Manager, or Admin must approve/reject the request (`403` blocks self-approval).

### 4.5 Maintenance Quarantine & TQM CAPA (`SOP-06` & `SOP-09`)
1. Reporting an asset fault sets the asset `FAULTY` and moves linked `AVAILABLE` bays to `MAINTENANCE`. Reopening requires **Verify & Reopen** by a Supervisor/Manager/Admin.
2. Under **TQM Quality & KPIs**, log defects with location, optional asset, **5M Root Cause**, **Severity**, and CAPA plan; advance progress and click **Verify & Close** once verified.

---

## 5. Quality Checks, Error Recovery & Backup Procedures
- **Error Recovery Playbook:** Interactive copy available inside the app at `/dashboard/help` covering `SLOT_CONFLICT (409)`, `DUPLICATE_ACTIVE_SESSION (409)`, `PAYMENT_PENDING_EXIT_BLOCKED (402)`, `MAKER_CHECKER_VIOLATION (403)`, and `FORBIDDEN_SCOPE (403)`.
- **Monthly / Shift Quality Audit Routine:** Auditors inspect `/dashboard/tqm` (KPI coverage, open Critical/High CAPA items) and `/dashboard/admin` (100% `AuditLog` coverage on entry, exit, refund, scope edits, and reopen approvals).
- **Database Backup & PITR Recovery:**
  ```bash
  # Logical compressed snapshot
  pg_dump "<NEON_DIRECT_CONNECTION_STRING>" -Fc -f parkflow_backup_$(date +%Y%m%d).dump

  # Safe restore into verification/recovery DB
  pg_restore -d "<NEON_DIRECT_CONNECTION_STRING>" --clean --if-exists parkflow_backup_YYYYMMDD.dump
  ```
  Neon PostgreSQL additionally retains continuous WAL Point-in-Time Recovery (PITR) branches in the Neon Console.

---

## 6. Document Control & Version History

| Version | Date | Author | Summary of Revisions |
| :--- | :--- | :--- | :--- |
| `v1.0` | `2026-12-16` | Mukesh Chandra | Initial 10-module functional setup & core DB schema |
| `v2.0` | `2026-12-16` | Mukesh Chandra | Phase-2 audit, initial User Manual, Help/About screens & audit report |
| `v3.0` | `2026-12-16` | Mukesh Chandra | Multi-level Global & Area Super Admin hierarchy (14 RBAC roles) & scope isolation |
| `v3.1` | `2026-12-17` | Mukesh Chandra | Q10 Audit Completion: role directory, SOP cross-links, scope bounds, TQM CAPA & error recovery |
| `v3.2` | `2026-12-17` | Mukesh Chandra | RBAC security & UX update: Cashier-only Entry/Exit QR console + printable QR ticket, unified Valet role (13 RBAC roles), strict customer ownership isolation, Indian plate validation & Global Admin provisioning |
