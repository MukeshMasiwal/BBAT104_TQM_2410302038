# ParkFlow TQM — Parking Management System

**Course:** BBAT104 – Fundamentals of Total Quality Management  
**Student:** Mukesh Chandra | **Roll No:** `2410302038` | **Section:** B | **Course:** B.Tech CSE (AI & ML)  
**Assigned TQM Quality Goal:** **Q10 – Improve Documentation**  
**Stack:** Next.js 16 (App Router, TypeScript, Tailwind CSS, shadcn/ui) · Neon PostgreSQL · Prisma ORM · Vitest · Playwright

---

## Quick Navigation
- [Complete User Manual](docs/USER_MANUAL.md)
- [Phase-2 Quality & Security Audit Report](docs/QUALITY_AUDIT_REPORT.md)
- In-App Documentation: `/dashboard/help` (Help & FAQ) · `/dashboard/about` (About & Student Details)

---

## 1. Architecture & Modules Implemented

<details open>
<summary><strong>Click to expand/collapse: All 10 SRS Modules + TQM Quality</strong></summary>

| Module | Description | Route / API |
| :--- | :--- | :--- |
| **M01** | Customer & Vehicle Registry (validation, duplicate plate detection) | `/dashboard/customers`, `/api/customers`, `/api/vehicles` |
| **M02** | Parking Facility & Live Slot Map (floors, zones, atomic allocation, blocking) | `/dashboard/facility`, `/api/facility/overview`, `/api/facility/slots` |
| **M03** | Entry, Exit & QR Ticket Console (QR generation, lookup, lost-ticket, exception exit) | `/dashboard/entry-exit`, `/api/sessions/*` |
| **M04** | Reservations & Permits (overlap & capacity checks, auto-expiry, passes) | `/dashboard/reservations`, `/api/reservations`, `/api/permits` |
| **M05** | Fee Calculation, Billing & Cashier (grace period, caps, idempotent payment, maker-checker refunds) | `/dashboard/billing`, `/api/billing/*` |
| **M06** | Staff, Shifts & Cashier Closing (role assignment, cash variance) | `/dashboard/staff`, `/api/staff`, `/api/shifts` |
| **M07** | Maintenance & Asset Management (fault reporting, auto-blocking, supervisor verification) | `/dashboard/maintenance`, `/api/maintenance` |
| **M08** | Reports & Analytics (Recharts visualization, live DB metrics, CSV export) | `/dashboard/reports`, `/api/reports` |
| **M09** | Complaints, Incidents & Support (case lifecycle & activity updates) | `/dashboard/complaints`, `/api/complaints` |
| **M10** | System Administration & Audit Logs (user lifecycle, device keys, tamper-resistant audit log) | `/dashboard/admin`, `/api/admin`, `/api/devices/event` |
| **TQM** | Defect Register, CAPA & Live KPIs (HOQ H1–H12 traceability) | `/dashboard/tqm`, `/api/tqm` |
| **Q10** | Interactive Help/FAQ, User Manual & About Project | `/dashboard/help`, `/dashboard/about`, `docs/USER_MANUAL.md` |

</details>

---

## 2. Database ER Diagram (Core Entities)

<details>
<summary><strong>Click to view Mermaid ER Diagram</strong></summary>

```mermaid
erDiagram
    User ||--o{ UserRole : has
    Role ||--o{ UserRole : assigned_to
    User ||--o| Staff : profile
    User ||--o| Customer : profile
    Customer ||--o{ Vehicle : owns
    VehicleCategory ||--o{ Vehicle : classifies
    ParkingLocation ||--o{ ParkingFloor : contains
    ParkingFloor ||--o{ ParkingZone : contains
    ParkingZone ||--o{ ParkingSlot : contains
    SlotCategory ||--o{ ParkingSlot : categorizes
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

## 3. Local Setup Instructions

<details>
<summary><strong>Click to view Local Setup & Commands</strong></summary>

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in your Neon PostgreSQL pooled (`DATABASE_URL`) and direct (`DIRECT_URL`) connection strings, plus `AUTH_SECRET`.
3. **Run Prisma migrations & seed:**
   ```bash
   npx prisma migrate deploy
   npx prisma db seed
   ```
4. **Start development server:**
   ```bash
   npm run dev
   ```

</details>

---

## 4. Demo Accounts (Development & Academic Evaluation Only)

<details>
<summary><strong>Click to view all 13 Role Demo Credentials</strong></summary>

> **Security Note:** These accounts are for local/academic demonstration only. Change or disable them before any live production deployment.

| Role | Email | Password |
| :--- | :--- | :--- |
| Super Admin | `superadmin@parkflow.local` | `Admin@123` |
| Admin | `admin@parkflow.local` | `Admin@123` |
| Parking Manager | `manager@parkflow.local` | `Staff@123` |
| Parking Supervisor | `supervisor@parkflow.local` | `Staff@123` |
| Entry Operator | `entry@parkflow.local` | `Staff@123` |
| Exit Operator | `exit@parkflow.local` | `Staff@123` |
| Cashier | `cashier@parkflow.local` | `Staff@123` |
| Parking Attendant | `attendant@parkflow.local` | `Staff@123` |
| Reservation Officer | `reservation@parkflow.local` | `Staff@123` |
| Maintenance Staff | `maintenance@parkflow.local` | `Staff@123` |
| Finance Officer | `finance@parkflow.local` | `Staff@123` |
| Auditor / Quality | `auditor@parkflow.local` | `Staff@123` |
| Customer / Driver | `customer@parkflow.local` | `Customer@123` |

</details>

---

## 5. Deployment to Vercel + Neon

<details>
<summary><strong>Click to view Vercel + Neon Deployment Steps</strong></summary>

1. Push this repository to GitHub.
2. Import the repository in **Vercel**.
3. Set the following Environment Variables in Vercel Project Settings:
   - `DATABASE_URL` (Neon pooled connection string)
   - `DIRECT_URL` (Neon unpooled/direct connection string)
   - `AUTH_SECRET` (32+ char random secret)
   - `NEXT_PUBLIC_APP_URL` (your Vercel deployment URL)
4. Vercel runs `npm run build` automatically. Ensure `npx prisma migrate deploy` has been run against your production Neon branch.

</details>

---

## 6. Testing & Quality Verification

- **Unit Tests (Vitest):** `npm test`
- **Integration & Security Audit:** `npx tsx tests/integration/audit.ts`
- **End-to-End & Responsive UI Tests (Playwright):** `npm run test:e2e`
- **Lint & Typecheck:** `npm run lint && npx tsc --noEmit`
