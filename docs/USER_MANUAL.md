# ParkFlow TQM — Complete User Manual

**Project:** Parking Management System (ParkFlow TQM)  
**Author:** Mukesh Chandra | Roll No: 2410302038 | B.Tech CSE (AI & ML), Section B  
**Quality Goal:** Q10 – Improve Documentation  

---

## 1. Getting Started & Authentication
1. Open the public portal (`/`) to view live slot availability, facility operating hours, and current tariffs.
2. Click **Sign In** (`/login`).
3. Enter your assigned email and password (or select a role card in evaluation mode) and click **Sign In**.
4. Your sidebar navigation automatically adapts to your assigned role's permissions.
5. Always use the **Logout** button in the top bar or sidebar when ending your shift; this revokes your active session in PostgreSQL.

---

## 2. Role-Based Quick Guides

| Role | Primary Workspace | Key Responsibilities |
| :--- | :--- | :--- |
| **Super Admin / Admin** | `/dashboard/admin`, `/dashboard/staff` | Manage users, toggle account status, inspect audit logs, configure system settings |
| **Parking Manager** | `/dashboard/reports`, `/dashboard/billing` | Monitor occupancy/revenue, approve rate plans, oversee TQM KPIs |
| **Parking Supervisor** | `/dashboard/entry-exit`, `/dashboard/facility` | Approve exceptional exits, verify maintenance repairs, manage shifts |
| **Entry Operator** | `/dashboard/entry-exit` | Register arriving vehicles, allocate compatible slots, issue QR tickets |
| **Exit Operator** | `/dashboard/entry-exit` | Scan QR / lookup plate, verify settlement, authorize exit & release slot |
| **Cashier** | `/dashboard/billing`, `/dashboard/staff` | Collect Cash/UPI/Card payments, issue receipts, close cashier shift |
| **Parking Attendant** | `/dashboard/facility` | Monitor live slot map, report obstructions/faults |
| **Reservation Officer** | `/dashboard/reservations` | Create advance bookings (capacity-checked), issue monthly/annual passes |
| **Maintenance Staff** | `/dashboard/maintenance` | Log equipment faults, update work orders, request supervisor verification |
| **Finance Officer** | `/dashboard/billing`, `/dashboard/reports` | Approve/reject refunds (maker-checker), export revenue CSV |
| **Auditor / Quality Officer** | `/dashboard/tqm`, `/dashboard/admin` | Review audit trail, track defects/CAPA, monitor HOQ KPIs |
| **Customer / Driver** | `/`, `/dashboard/reservations` | View availability/rates, manage own vehicles/reservations/complaints |

---

## 3. Core Operational Workflows

### 3.1 Vehicle Entry & QR Issuance (M03)
1. Navigate to **Entry & Exit (QR)** → **Vehicle Entry & QR Ticket**.
2. Enter the **Vehicle Registration Number** (e.g., `DL01AB1234`), select the exact **Vehicle Category** (Two-Wheeler, Four-Wheeler, or Electric Vehicle), **Parking Location**, and **Entry Gate**.
3. Click **Authorize Entry & Issue QR Ticket**.
4. The system atomically allocates a compatible `AVAILABLE` slot, creates a `ParkingSession`, and displays the printable **QR Ticket**.
5. *Poka-Yoke Control:* Attempting to enter a vehicle that already has an active session is rejected with HTTP `409`.

### 3.2 Exit Verification, Billing & Slot Release (M03 + M05)
1. Open **Exit Verification & Settlement**.
2. Enter or scan the **QR payload**, **Ticket Code** (`TKT-...`), or **Vehicle Registration Number** and click **Lookup Session**.
3. Review the computed duration and estimated fee. If the customer lost their ticket, check **Lost Ticket Case (adds penalty fee)**.
4. Click **Generate Bill**.
5. Select the **Payment Method** (`CASH`, `UPI`, or `CARD`) and click **Collect Payment**.
6. Once the bill status is `PAID`, click **Authorize Exit & Release Slot**. The session closes and the slot returns to `AVAILABLE`.
7. *Poka-Yoke Control:* Unpaid exits are blocked unless a Supervisor/Manager submits an **Approve Exceptional Exit** with a mandatory reason.

### 3.3 Maker-Checker Refunds (M05)
1. In **Billing & Cashier**, select a `SUCCESS` payment, enter the refund amount and reason, and submit.
2. A second authorized user (Finance Officer / Manager / Admin) must click **Approve** or **Reject**. Self-approval is blocked by the backend.

### 3.4 Maintenance & Slot Reopening (M07)
1. In **Maintenance & Assets**, select a faulty asset and submit a fault report. Linked available slots automatically transition to `MAINTENANCE`.
2. After repair, a Supervisor or Manager must click **Verify & Reopen** before the slot returns to `AVAILABLE`.

---

## 4. Database Backup & Recovery Procedure (M10)
- **Automated WAL / PITR:** Neon PostgreSQL supports instant Point-in-Time Recovery branching via the Neon Console.
- **Manual Logical Backup:**
  ```bash
  pg_dump "$DIRECT_URL" -Fc -f backup_$(date +%Y%m%d).dump
  ```
- **Manual Restore:**
  ```bash
  pg_restore -d "$DIRECT_URL" --clean --if-exists backup_YYYYMMDD.dump
  ```
