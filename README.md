# ParkFlow TQM — Parking Management System

**Course:** BBAT104 – Fundamentals of Total Quality Management (Academic Session 2026–27)  
**Student:** Mukesh Chandra | **Registration / Roll No:** `2410302038` | **Section:** B | **Course:** B.Tech CSE (AI & ML)  
**Baseline System:** Parking Management System | **Assigned TQM Quality Goal:** **Q10 – Improve Documentation**  
**Live Portal:** https://bbat-104-tqm-2410302038.vercel.app

---

## Documentation Hub (Interactive Quick Navigation)
- [Comprehensive User Manual (`v3.1`)](docs/USER_MANUAL.md)
- [Standard Operating Procedures (`SOP-01` to `SOP-09`)](docs/SOP_MANUAL.md)
- [System Architecture Flowchart, Scope Limits & SRS Traceability](docs/ARCHITECTURE_AND_SCOPE.md)
- [TQM Quality Tools Portfolio (SIPOC, CTQ, FMEA, Checksheet, Pareto, Fishbone, PDCA)](docs/TQM_QUALITY_PORTFOLIO.md)
- [BBAT104 Quality Audit & Compliance Report](docs/QUALITY_AUDIT_REPORT.md)
- [Final Demonstration & Viva Readiness Guide](docs/VIVA_AND_DEMO_GUIDE.md)
- **In-App Screens:** `/dashboard/help` (Searchable 14-FAQ, Role Quick-Guide & Error Playbook) · `/dashboard/about` (Project Info, Q10 Checklist & Version History) · `/dashboard/tqm` (Live KPIs, Defect/CAPA Workflow & SQC Toolkit)

---

## 1. Mandatory Q10 Features (All 5 Implemented & Verified)

| # | Q10 Deliverable | Implementation | Verification Link |
| :-: | :--- | :--- | :--- |
| 1 | **Interactive README** | Collapsible workflow/ER diagrams, 14-role directory, setup & troubleshooting sections | `README.md` |
| 2 | **Comprehensive User Manual** | 14-role guide, SOP-01..09 runbooks, error recovery, backup/PITR & version control | [docs/USER_MANUAL.md](docs/USER_MANUAL.md) |
| 3 | **Help / FAQ Screen** | Searchable 14-FAQ knowledge base, 14-role SOP Quick-Guide selector & recovery matrix | `/dashboard/help` |
| 4 | **About Page** | Student metadata, 2026–27 BBAT104 info, Q10 scope limits & document version table | `/dashboard/about` |
| 5 | **Inline Code Comments** | JSDoc invariants across Auth/RBAC, Scope Isolation, Billing/Refunds, Ops & Audit | `src/lib/*`, `src/app/api/*` |

---

## 2. Operational Process Flowchart & Architecture

<details open>
<summary><strong>Click to expand/collapse: End-to-End Entry-to-Exit Process Flow & SRS Modules</strong></summary>

```mermaid
flowchart LR
    A[Portal / Role Login] --> B[Scope & RBAC Guard]
    B --> C[Plate & Class Entry M01]
    C --> D{Active Stay?}
    D -->|Yes 409| E[Resolve Active Stay]
    D -->|No| F[Atomic Compatible Bay Lock M02]
    F --> G[Signed QR Ticket Issued M03]
    G --> H[Exit Scan / Plate Lookup]
    H --> I[Grace, Ceiling & Daily Cap Fee M05]
    I --> J{Paid / Permit / Override?}
    J -->|No 402| K[Cashier Settlement Cash / Test Digital]
    K --> J
    J -->|Yes| L[Close Session & Release Bay M03]
    L --> M[Live KPIs, AuditLog & TQM CAPA]
```

| Module | Description | Route / API |
| :--- | :--- | :--- |
| **Platform & Area** | Multi-Level Global (`SUPER_ADMIN`) & Scoped (`AREA_SUPER_ADMIN`) Control Centres | `/dashboard/platform`, `/dashboard/area-admin`, `/api/platform/*` |
| **M01** | Customer & Vehicle Registry (validation, duplicate plate detection) | `/dashboard/customers`, `/api/customers`, `/api/vehicles` |
| **M02** | Parking Facility & Live Slot Map (floors, zones, atomic allocation, blocking) | `/dashboard/facility`, `/api/facility/overview`, `/api/facility/slots` |
| **M03** | Entry, Exit & QR Ticket Console (QR generation, camera/manual lookup, lost-ticket, exception exit) | `/dashboard/entry-exit`, `/api/sessions/*` |
| **M04** | Reservations & Permits (capacity overlap guard, auto-expiry, passes) | `/dashboard/reservations`, `/api/reservations`, `/api/permits` |
| **M05** | Fee Calculation, Billing & Cashier (grace period, daily caps, idempotency, maker-checker refunds) | `/dashboard/billing`, `/api/billing/*` |
| **M06** | Staff, Shifts & Cashier Closing (role assignment, cash variance) | `/dashboard/staff`, `/api/staff`, `/api/shifts` |
| **M07** | Maintenance & Asset Management (fault reporting, auto-quarantine, supervisor verification) | `/dashboard/maintenance`, `/api/maintenance` |
| **M08** | Reports & Analytics (Recharts visualization, live DB metrics, CSV export) | `/dashboard/reports`, `/api/reports` |
| **M09** | Complaints, Incidents & Support (location-scoped case lifecycle & activity notes) | `/dashboard/complaints`, `/api/complaints` |
| **M10** | System Administration & Audit Logs (user lifecycle, device keys, tamper-resistant audit log) | `/dashboard/admin`, `/api/admin`, `/api/devices/event` |
| **TQM** | Live KPIs, Defect/CAPA Workflow, SIPOC, CTQ, FMEA, Pareto Checksheet & PDCA | `/dashboard/tqm`, `/api/tqm` |

</details>

---

## 3. Database Entity Relationship Diagram

<details>
<summary><strong>Click to view Core Normalized Relational Model (Neon PostgreSQL)</strong></summary>

```mermaid
erDiagram
    User ||--o{ UserRole : has
    Role ||--o{ UserRole : assigned_to
    User ||--o{ AdminScopeAssignment : scoped_by
    ParkingLocation ||--o{ AdminScopeAssignment : governs
    Customer ||--o{ Vehicle : owns
    VehicleCategory ||--o{ Vehicle : classifies
    ParkingLocation ||--o{ ParkingFloor : contains
    ParkingFloor ||--o{ ParkingZone : contains
    ParkingZone ||--o{ ParkingSlot : contains
    Vehicle ||--o{ ParkingSession : enters
    ParkingSlot ||--o{ ParkingSession : hosts
    ParkingSession ||--o| Ticket : issues
    ParkingSession ||--o| Bill : generates
    Bill ||--o{ Payment : settled_by
    Payment ||--o| Receipt : produces
    Payment ||--o{ Refund : refunded_via
    Asset ||--o{ MaintenanceRequest : has
    MaintenanceRequest ||--o{ WorkOrder : spawns
    Defect ||--o{ CorrectiveAction : tracked_by
```

</details>

---

## 4. TQM Quality & Process Highlights
- **HOQ Priority Focus (`7,254` pts):** Top technical drivers are **H8 Roles, Approvals & Audit (`13.6%`)**, **H12 Complaints & Support (`12.9%`)**, and **H7 Payments & Reconciliation (`9.7%`)**.
- **FMEA Risk Reduction (`-89.1%`):** 12 process failure modes (`PFM-01`–`PFM-12`) reduced from `1,248` initial RPN to `136` residual RPN via Poka-Yoke database locks (`activeSlotId`, `activeVehicleId`), unpaid exit holds (`402`), Maker-Checker refund separation (`403`), and area isolation (`403`).
- **Explicit Data & Integration Boundaries:** Digital UPI/Card payments run through `TEST_DIGITAL_GATEWAY` (`isTestMode: true`) and hardware barriers/ANPR run through device API identities until live commercial credentials/hardware are connected. Pre-audit Pareto checksheet data is explicitly tagged as Sample Baseline Data.

---

## 5. Local Setup, Troubleshooting & Testing

<details>
<summary><strong>Click to view Installation, Environment Variables & Commands</strong></summary>

1. **Install dependencies:** `npm install`
2. **Configure `.env`:** Copy `.env.example` to `.env` with Neon `DATABASE_URL` (pooled), `DIRECT_URL` (unpooled), `AUTH_SECRET`, and `NEXT_PUBLIC_APP_URL`.
3. **Apply schema & idempotent seed:**
   ```bash
   npx prisma migrate deploy
   npx prisma db seed
   ```
4. **Run locally:** `npm run dev`
5. **Run verification checks:**
   - Unit tests: `npm test`
   - Integration & DB security checks: `npx tsx tests/integration/audit.ts` & `npx tsx tests/integration/multi-level-admin.ts`
   - Playwright E2E suite: `npm run test:e2e`
   - Typecheck, lint & production build: `npx tsc --noEmit && npm run lint && npm run build`

**Common Setup Troubleshooting:**
- *Prisma client mismatch after schema pull:* Run `npx prisma generate`.
- *Vercel build error:* Ensure build uses `prisma generate && next build` (configured in `package.json`) and migrations are applied cleanly to Neon PostgreSQL.

</details>

---

## 6. Evaluation Demo Accounts (14 RBAC Roles — 15 Seeded Logins)

<details>
<summary><strong>Click to view all 14 Role Credentials (Development & Academic Evaluation Only)</strong></summary>

> **Security Note:** Seeded credentials are strictly for local/academic demonstration (`npx prisma db seed` protects existing users via `upsert`).

| # | Role | Email | Password | Scope |
| :-: | :--- | :--- | :--- | :--- |
| 1 | Global Super Admin (`SUPER_ADMIN`) | `superadmin@parkflow.local` | `Admin@123` | `GLOBAL` |
| 2 | Area Super Admin (`AREA_SUPER_ADMIN`) | `area.main@parkflow.local` | `Admin@123` | `LOC-MAIN` |
| 3 | Area Super Admin (`AREA_SUPER_ADMIN`) | `area.north@parkflow.local` | `Admin@123` | `LOC-NORTH` |
| 4 | Admin (`ADMIN`) | `admin@parkflow.local` | `Admin@123` | Site Ops |
| 5 | Parking Manager | `manager@parkflow.local` | `Staff@123` | Site Ops |
| 6 | Parking Supervisor | `supervisor@parkflow.local` | `Staff@123` | Site Ops |
| 7 | Security / Entry Operator | `entry@parkflow.local` | `Staff@123` | Gate Entry |
| 8 | Exit Operator | `exit@parkflow.local` | `Staff@123` | Gate Exit |
| 9 | Cashier | `cashier@parkflow.local` | `Staff@123` | Billing |
| 10 | Parking Attendant | `attendant@parkflow.local` | `Staff@123` | Facility Map |
| 11 | Reservation Officer | `reservation@parkflow.local` | `Staff@123` | Bookings |
| 12 | Maintenance Staff | `maintenance@parkflow.local` | `Staff@123` | Assets & WO |
| 13 | Accounts / Finance Officer | `finance@parkflow.local` | `Staff@123` | Refunds & CSV |
| 14 | Auditor / Quality Officer | `auditor@parkflow.local` | `Staff@123` | TQM & Audit |
| 15 | Customer / Driver | `customer@parkflow.local` | `Customer@123` | Portal Self-Service |

</details>
