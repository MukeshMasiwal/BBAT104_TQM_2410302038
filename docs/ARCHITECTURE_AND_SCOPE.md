# System Architecture Flowchart, Operational Scope & SRS Traceability

**System:** ParkFlow TQM — Parking Management System  
**Course:** BBAT104 – Fundamentals of Total Quality Management (Academic Session 2026–27)  
**Student:** Mukesh Chandra | **Registration No:** `2410302038` | **Goal:** Q10 – Improve Documentation  

---

## 1. System Overview & Project Objectives
ParkFlow TQM transforms an isolated baseline parking logbook into a **process-standardized, quality-governed multi-facility Parking Management System**. Its primary TQM objectives are:
1. Eliminate simultaneous bay double-allocations and duplicate active vehicle stays through **Poka-Yoke (mistake-proofing)** process controls.
2. Guarantee financial integrity across fee grace periods, hourly ceilings, daily caps, lost-ticket penalties, and **dual-control (Maker-Checker) refunds**.
3. Enforce least-privilege separation of duties across **14 organizational roles** with strict **location/zone scope isolation** between Global and Area administrators.
4. Fulfill **Quality Goal Q10 (Improve Documentation)** by embedding living SOPs, Role Quick-Guides, searchable FAQs, inline business-rule notes, and auditable TQM quality artifacts directly inside both the repository and running application.

---

## 2. System Architecture & End-to-End Process Flowchart

```mermaid
flowchart TD
    A[Public Portal: Live Bay Counts & Tariffs] --> B[Role-Based Sign-In / 14 RBAC Roles]
    B --> C{Authorized Scope & Permission Check}
    C -->|Global Super Admin| D[Platform Control Centre: Locations, Area Admins, Config, Audit]
    C -->|Area Super Admin| E[Area Console: Scoped Locations, Staff, Tariffs, Defects]
    C -->|Gate & Floor Ops| F[Vehicle Arrival & Plate Normalization M01]

    F --> G{Already Parked or Blacklisted?}
    G -->|Yes - Rejected 409/403| H[Operator Resolves Active Session or Alerts Supervisor]
    G -->|No| I[Check Active Permit / Booking & Claim Compatible Bay M02]
    I -->|Atomic Lock Claimed| J[Create Active Session & Issue Tamper-Evident QR Pass M03]

    J --> K[Active Stay Monitored on Visual Slot Map]
    K --> L[Exit Scan: QR / Ticket Code / Plate Lookup]
    L --> M[Calculate Duration, Grace Period, Daily Cap & Lost Ticket Fee M05]
    M --> N{Bill Settled / Permit Waived?}
    N -->|No - Gate Hold 402| O[Cashier Settlement Cash/Test-Digital or Supervisor Override]
    O --> N
    N -->|Yes| P[Close Session, Mark Ticket USED/LOST & Free Bay M03]

    K --> Q[Fault Reported on Asset/Bay M07]
    Q --> R[Auto-Quarantine Available Bay to MAINTENANCE -> Supervisor Verify to Reopen]
    P --> S[Live Reports M08, Immutable AuditLog M10 & TQM CAPA Registry]
```

---

## 3. Scope & Explicit System Limitations

### 3.1 In-Scope Capabilities (Live Operational & Verified)
- Multi-location, multi-floor, zone, and bay-category modeling (`LOC-MAIN`, `LOC-NORTH`, `2W`, `4W`, `EV`).
- 14-role RBAC + 3-tier scope hierarchy (`GLOBAL`, `AREA`, `LOCATION`) enforced server-side on API routes and pages.
- End-to-end gate entry, atomic slot allocation, signed QR pass generation, camera/manual QR lookup, dynamic billing, idempotent settlement, maker-checker refunds, shift closing, reservations/permits, asset quarantine/reopening, complaints, and TQM Defect/CAPA workflows backed by Neon PostgreSQL.
- All 5 mandatory Q10 Documentation deliverables (`README.md`, `docs/USER_MANUAL.md` + `SOP_MANUAL.md`, `/dashboard/help`, `/dashboard/about`, inline JSDoc comments).

### 3.2 Explicit Limitations & Simulation Boundaries
1. **Digital Payment Gateway (`TEST_DIGITAL_GATEWAY`):** Digital UPI and Card payments operate through an explicitly flagged test provider (`isTestMode: true`) until live merchant gateway credentials are supplied. Cash counter settlements record physical counter collections without `isTestMode`.
2. **Physical Hardware Abstraction:** ANPR cameras, physical boom barriers, and ultrasonic occupancy sensors report/receive events via controlled device integration identities (`/api/devices/event`), rather than direct proprietary RS-485/SDK hardware drivers.
3. **Sample Baseline vs Live DB Data:** Pre-standardization defect checksheets and baseline RPN benchmarking tables are clearly tagged as **Sample Baseline / Design Data**, whereas dashboard occupancy, revenue, utilization, reservation fulfilment, and defect tables compute dynamically from live database transactions.

---

## 4. Software Requirements Specification (SRS) & Stakeholder Traceability
Extracted from `Parking_Management_Stakeholder_Requirements.xlsx` (`FR-01`..`FR-44`), `SRS.docx`, and `HOQ_and_Benchmarking.xlsx`:

| Module ID | SRS Functional Area | Stakeholder Requirement Range | Mapped HOQ Technical Requirement(s) | Live System Implementation |
| :--- | :--- | :--- | :--- | :--- |
| **M01** | Customer & Vehicle Registry | FR-01 to FR-04 | H1 (117 pts) | `/dashboard/customers`, plate normalization & duplicate detection |
| **M02** | Facility, Floors, Zones & Slot Map | FR-05 to FR-10 | H2 (702 pts) | `/dashboard/facility`, atomic bay claim, live status map |
| **M03** | Entry, Exit & QR Verification | FR-11 to FR-18 | H3 (666 pts), H4 (603 pts), H11 (543 pts) | `/dashboard/entry-exit`, QR issue/scan, duplicate guard, gate hold |
| **M04** | Reservations & Permits | FR-19 to FR-22 | H5 (498 pts) | `/dashboard/reservations`, capacity overlap guard, auto-expiry |
| **M05** | Fee Engine, Billing & Refunds | FR-23 to FR-28 | H6 (537 pts), H7 (704 pts) | `/dashboard/billing`, grace/cap engine, idempotency, maker-checker |
| **M06** | Staff, Shifts & Cash Closing | FR-29 to FR-32 | H8 (989 pts) | `/dashboard/staff`, role assignment, shift variance |
| **M07** | Maintenance & Asset Quarantine | FR-33 to FR-36 | H9 (386 pts) | `/dashboard/maintenance`, auto-quarantine & supervisor reopen verification |
| **M08** | Dashboards, Analytics & CSV | FR-37 to FR-39 | H10 (573 pts) | `/dashboard/reports`, Recharts & role dashboards |
| **M09** | Complaints, Incidents & Support | FR-40 to FR-42 | H12 (936 pts) | `/dashboard/complaints`, scoped complaints & case updates |
| **M10** | RBAC, Multi-Area Governance & Audit | FR-43 to FR-44 | H8 (989 pts) | `/dashboard/admin`, `/dashboard/platform`, `/dashboard/area-admin` |
| **Q10** | Documentation, Help & TQM Quality | Academic Goal Q10 | H8, H10, H12 | `README.md`, `docs/*`, `/dashboard/help`, `/dashboard/about`, `/dashboard/tqm` |
