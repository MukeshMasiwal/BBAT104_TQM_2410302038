# ParkFlow TQM — Standard Operating Procedures (SOP Manual)

**Document ID:** `PF-SOP-2026` | **Version:** `v3.2` | **Effective Date:** `2026-12-17`  
**Owner:** Mukesh Chandra (Roll No: `2410302038`) | **Quality Goal:** Q10 – Improve Documentation  

---

## SOP Index
- **SOP-01:** Vehicle Entry, Permit Check, Bay Allocation & QR Issuance (`M01`, `M02`, `M03`)
- **SOP-02:** Advance Reservations, Capacity Checks & Permit Management (`M04`)
- **SOP-03:** Vehicle Exit Verification, Dynamic Billing & Bay Release (`M03`, `M05`)
- **SOP-04:** Maker-Checker Refunds & Cashier Shift Closing (`M05`, `M06`)
- **SOP-05:** Customer Complaints, Escalation & Case Closure (`M09`)
- **SOP-06:** Maintenance Fault Quarantine & Supervisor Reopen Audit (`M07`)
- **SOP-07:** Global & Area Super Admin Governance & Scope Isolation (`M10`)
- **SOP-08:** Error Recovery, Backup/PITR & Security Incident Response (`M10`)
- **SOP-09:** TQM Defect Inspection, Checksheet Review & CAPA Verification (`TQM`)

---

### SOP-01: Vehicle Entry, Permit Check, Compatible Bay Allocation & QR Issuance
- **Responsible Roles:** Cashier (exclusive Entry & Exit QR Console operator)
- **Workspace:** `/dashboard/entry-exit` → *Vehicle Entry & QR Ticket*
1. Normalize and validate the driver's registration plate (Indian Standard, Legacy, or Bharat Series formats; spaces/hyphens normalized automatically without mutating illegal characters). Explicitly select **Two-Wheeler**, **Four-Wheeler**, or **Electric Vehicle**.
2. Select the active **Parking Location** and **Entry Gate** (leave Preferred Bay empty for automatic compatible selection).
3. Submit **Authorize Entry & Issue QR Ticket**.
4. **Automated Poka-Yoke Controls:**
   - Rejects blacklisted plates (`403 VEHICLE_BLACKLISTED`) and already-parked vehicles (`409 DUPLICATE_ACTIVE_SESSION`).
   - Checks active location permits (`Permit`) and confirmed reservations (`CONFIRMED`).
   - Atomically claims a compatible `AVAILABLE` slot (`updateMany` where `status = 'AVAILABLE'`). Concurrent double-claim attempts fail safely with `409 SLOT_CONFLICT`.
5. **Output:** Unique `ParkingSession` (`SES-...`), signed QR `Ticket` (`TKT-...`), `SlotStatusHistory` (`AVAILABLE → OCCUPIED`), and a print-formatted QR ticket via **Print QR Ticket**.

---

### SOP-02: Advance Reservations, Capacity Checks & Permit Management
- **Responsible Roles:** Reservation Officer, Customer / Driver, Parking Manager
- **Workspace:** `/dashboard/reservations`
1. Verify Customer and Vehicle profiles exist in `/dashboard/customers`.
2. Choose Location, start/end timestamps (`endTime > startTime`), and optional slot preference.
3. Submit reservation. Server enforces capacity ceiling (number of active compatible bays strictly greater than overlapping `CONFIRMED`/`PENDING`/`CHECKED_IN` reservations).
4. **Auto-Expiry Rule:** Any `CONFIRMED` reservation whose `endTime` has elapsed transitions automatically to `EXPIRED` during reservation retrieval, preventing ghost capacity lockouts.
5. **Permits:** Monthly, Annual, and Corporate passes bound to `(customerId, vehicleId, locationId)` automatically waive standard hourly parking fees upon vehicle entry/exit during their validity window.

---

### SOP-03: Vehicle Exit Verification, Dynamic Billing & Bay Release
- **Responsible Roles:** Cashier (exclusive Entry & Exit QR Console & payment collection)
- **Workspace:** `/dashboard/entry-exit` & `/dashboard/billing`
1. Scan the customer's QR pass using camera/handheld scanner OR type the Ticket Code (`TKT-...`) / Registration Number in **Lookup Session**.
2. **Guard:** Closed sessions (`CLOSED` / `EXCEPTION_CLOSED`) immediately reject with `409 SESSION_ALREADY_CLOSED` to block ticket reuse.
3. Check duration preview (within `15m` grace → ₹0; beyond grace → hourly ceiling capped at Daily Max). If the ticket is lost, select **Lost Ticket Case (adds penalty fee)** to include `lostTicketFee`.
4. Click **Generate Bill**. Collect Cash or Test-Mode Digital (UPI/Card) payment via unique `idempotencyKey`.
5. Once bill is `PAID`/`WAIVED`/`Permit-covered`, click **Authorize Exit & Release Slot**.
6. **Unpaid Gate Hold:** If payment is pending, exit blocks (`402`) unless an authorized Supervisor/Manager submits an **Exceptional Exit Approval** with mandatory written reason (logged to `AuditLog` + `EXCEPTION_CLOSED`).

---

### SOP-04: Maker-Checker Refunds & Cashier Shift Closing
- **Responsible Roles:** Cashier (Maker), Finance Officer / Manager / Admin (Checker)
- **Workspace:** `/dashboard/billing` & `/dashboard/staff`
1. To initiate a refund: select a `SUCCESS` payment in **Billing & Cashier**, enter refund amount (`<= remaining refundable balance`), and enter reason.
2. **Dual-Control Separation:** The requester cannot approve or reject their own refund (`403 MAKER_CHECKER_VIOLATION`). A second authorized approver reviews and marks `APPROVED` (atomically setting Refund `PROCESSED`, Payment `REFUNDED`, Bill `REFUNDED`) or `REJECTED`.
3. **Shift Closing (`/dashboard/staff`):** At shift end, Cashier counts physical cash collected (`CASH` payments net of cash refunds), enters declared closing float, and records any variance alongside shift notes.

---

### SOP-05: Customer Complaints, Escalation & Case Closure
- **Responsible Roles:** Customer (own cases only), Valet, Parking Attendant, Maintenance Staff, Supervisor, Manager
- **Workspace:** `/dashboard/complaints`
1. Log complaint linked to the exact **Parking Location** (`LOC-MAIN` / `LOC-NORTH`), category, priority (`LOW`–`URGENT`), subject, and description.
2. Staff within that location scope post timestamped investigation notes (`ComplaintUpdate`) and transition status (`OPEN → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED`).
3. Escalate vehicle damage, gate disputes, or unresolved SLA breaches (`ESCALATED`) to Parking Supervisor or Manager.

---

### SOP-06: Maintenance Fault Quarantine & Supervisor Reopen Audit
- **Responsible Roles:** Maintenance Staff, Parking Attendant, Parking Supervisor, Parking Manager
- **Workspace:** `/dashboard/maintenance`
1. Select faulty hardware/asset (`Asset`) and submit fault report (`POST /api/maintenance`).
2. **Fail-Safe Auto-Quarantine:** Asset becomes `FAULTY` and any linked `AVAILABLE` parking bay transitions to `MAINTENANCE`, removing it from automatic entry allocation.
3. Maintenance updates `WorkOrder` (`IN_PROGRESS` → repair notes).
4. **Verification Gate:** Returning the repaired asset to `OPERATIONAL` and slot to `AVAILABLE` requires `verifyReopen = true` submitted by an authorized **Supervisor, Manager, or Admin**.

---

### SOP-07: Global & Area Super Admin Governance & Scope Isolation
- **Responsible Roles:** Global Super Admin (`SUPER_ADMIN`), Area Super Admin (`AREA_SUPER_ADMIN`)
- **Workspaces:** `/dashboard/platform` & `/dashboard/area-admin`
1. **Global Super Admin:** Creates parking locations/zones, provisions Area Super Admin accounts, assigns/transfers active location or zone scopes, monitors platform KPIs/audit logs, and revokes compromised login sessions.
2. **Safety Guard:** System blocks deactivation or deletion of the last active Global Super Admin.
3. **Area Super Admin:** Strictly isolated server-side (`assertLocationAccess` / `assertZoneAccess`). Any attempt to query or mutate another location's slots, tariffs, sessions, complaints, or TQM defects returns `403`. Removing all scope assignments immediately revokes data visibility (fail-closed).

---

### SOP-08: Error Recovery, Backup/PITR & Security Incident Response
1. **Concurrent Slot Conflict (`409`):** Instruct operator to re-submit without preferred slot (auto-allocator picks next free bay).
2. **Duplicate Payment Retry:** Retry with identical request/idempotency reference; backend safely returns the original settled receipt (`deduplicated: true`) without double charging.
3. **Accidental Scope Exposure / Account Compromise:** Global Super Admin deactivates the user and revokes `LoginSession` rows; all server requests reject immediately on next request.
4. **Database Backup & Recovery:**
   - **PITR:** Create a recovery branch directly from Neon Console to any pre-incident WAL timestamp.
   - **Logical Dump:** `pg_dump "<NEON_DIRECT_CONNECTION_STRING>" -Fc -f parkflow_backup.dump`
   - **Restore:** `pg_restore -d "<NEON_DIRECT_CONNECTION_STRING>" --clean --if-exists parkflow_backup.dump`

---

### SOP-09: TQM Quality Inspection, Defect Logging & CAPA Verification
- **Responsible Roles:** Auditor / Quality Officer, Parking Manager, Parking Supervisor
- **Workspace:** `/dashboard/tqm`
1. Inspect live operational KPIs (`KPI-01`..`KPI-06`: Slot Utilization, Reservation Fulfilment, Complaint Resolution Rate, Exception Incidents, Session Volume, Audit Coverage) weekly.
2. Log process deviations in **Defect Register & CAPA** specifying Location, optional Asset, **5M Root Cause**, **Severity**, and **Corrective Action Plan**.
3. Track execution (`OPEN → IN_PROGRESS`), verify root-cause elimination, and click **Verify & Close** (`VERIFIED`) so closure timestamps (`verifiedAt`) and `AuditLog` entries preserve full quality auditability.
