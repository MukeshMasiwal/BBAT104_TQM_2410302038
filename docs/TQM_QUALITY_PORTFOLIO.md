# ParkFlow TQM — Quality Tools Portfolio (BBAT104)

**Project:** Parking Management System (ParkFlow TQM) | **Session:** 2026–27  
**Student:** Mukesh Chandra | **Reg. No:** `2410302038` | **Goal:** Q10 – Improve Documentation  

> **Data Integrity Notice:** Throughout this portfolio, **Process Design Benchmarks / Sample Baseline Incidents** are strictly separated from **Live PostgreSQL Operational Metrics** generated during executed tests.

---

## 1. SIPOC Process Map (High-Level Parking Value Stream)

| Suppliers | Inputs | Process (5 Core Stages) | Outputs | Customers |
| :--- | :--- | :--- | :--- | :--- |
| Drivers, Walk-in Commuters, Pass Holders | Registration Plate, Vehicle Class (`2W`/`4W`/`EV`), Permit/Booking ID | **1. Identification & Entry Validation** (`SOP-01`) | Validated Vehicle Record, Blacklist & Active-Stay Clearance | Drivers, Entry Operators |
| Facility Admin, Zone Controllers, Floor Maps | Floor/Zone Capacity, Bay Compatibility, Fault Status | **2. Compatible Bay Allocation** (`SOP-01`, `SOP-02`) | Atomic Occupied Bay Lock, `SlotStatusHistory` | Drivers, Parking Attendants |
| Entry Gate Operators, Reservation Desk | Allocation Lock, Timestamp, `AUTH_SECRET` HMAC | **3. QR Issuance & Stay Tracking** (`M03`) | Unique `ParkingSession`, Signed QR Ticket | Drivers, Exit Operators |
| Rate Engine, Exit Scanners, Cashiers, Finance Officers | QR Pass/Plate, Exit Timestamp, Lost-Ticket Flag, Method (`CASH`/`UPI`/`CARD`) | **4. Fee Calculation, Settlement & Release** (`SOP-03`, `SOP-04`) | Taxed Bill, Idempotent Receipt, Released Bay (`AVAILABLE`) | Drivers, Cashiers, Finance |
| Maintenance Crew, Auditors, Site Admins | Equipment Faults, Customer Complaints, Operational Logs | **5. Quarantine, CAPA & Quality Review** (`SOP-06`..`SOP-09`) | Safe Quarantined Bays, Verified CAPA, Audit Logs & KPIs | Supervisors, Auditors, Management |

---

## 2. Critical-to-Quality (CTQ) Parameter Tree

| Voice of Customer / Business Driver | Quality Need | Measurable CTQ Parameter | Operational Specification / Target | System Control Mechanism |
| :--- | :--- | :--- | :--- | :--- |
| Zero bay contention at entry | Exclusive single-vehicle slot lock | Double-allocation rate | `0` duplicate bay assignments | Atomic `AVAILABLE -> OCCUPIED` update + unique `activeSlotId` |
| Fair, transparent exit billing | Accurate grace, hourly ceiling, daily cap & waivers | Billing calculation variance | `₹0.00` variance across formula cases | Pure deterministic `calculateParkingFee()` engine |
| Prevention of revenue leakage | Controlled unpaid exit prevention | Unapproved unpaid exits | `0` unapproved gate exits | `PAYMENT_PENDING_EXIT_BLOCKED` (`402`) + Supervisor override |
| Segregation of financial duties | Dual-control refund governance | Self-approved refund rate | `0` self-approvals permitted | `MAKER_CHECKER_VIOLATION` (`403`) check (`requestedBy !== userId`) |
| Safe facility operations | Out-of-service bays blocked from entry | Faulty bay allocation count | `0` entries into `FAULTY` equipment bays | Auto-quarantine to `MAINTENANCE` + Supervisor reopen verification |
| Multi-site administrative trust | Strict area data confidentiality | Cross-area unauthorized leak count | `0` cross-area reads/writes allowed | Fail-closed `getUserScopeContext` + `assertLocationAccess` (`403`) |
| **Q10 Operational Standardization** | Role-accurate instructions & help | Role SOP & FAQ coverage | `14 / 14` roles documented & accessible | `README.md`, `USER_MANUAL.md`, `SOP_MANUAL.md`, `/dashboard/help`, `/dashboard/about` |

---

## 3. Process FMEA Matrix (Severity × Occurrence × Detection = RPN)

*Scoring Scale: Severity (`S`: 1–10), Occurrence (`O`: 1–10), Detection (`D`: 1–10). All calculations verified arithmetically.*

| FMEA ID | Process Step & Failure Mode | Potential Effect | Pre `S` | Pre `O` | Pre `D` | Initial RPN | Implemented Prevention / Poka-Yoke Control | Post `S` | Post `O` | Post `D` | Residual RPN | RPN Reduction |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| **PFM-01** | Concurrent entry operators claim identical bay | Two drivers routed to 1 physical bay | 8 | 4 | 5 | **160** | Atomic `AVAILABLE` status lock + unique `activeSlotId` constraint | 8 | 1 | 2 | **16** | `-90.0%` |
| **PFM-02** | Re-entry scan for already-parked vehicle | Duplicate open sessions & double billing | 8 | 3 | 6 | **144** | Pre-entry active check + unique `activeVehicleId` DB index (`409`) | 8 | 1 | 2 | **16** | `-88.9%` |
| **PFM-03** | Vehicle exits before bill settlement | Direct revenue leakage at gate | 9 | 4 | 4 | **144** | Unpaid gate hold (`402`) unless Supervisor override logged | 9 | 1 | 1 | **9** | `-93.8%` |
| **PFM-04** | Retried digital payment or self-approved refund | Double charge or fraudulent payout | 8 | 4 | 4 | **128** | Unique `idempotencyKey` deduplication + Maker-Checker guard (`403`) | 8 | 1 | 1 | **8** | `-93.8%` |
| **PFM-05** | Cross-area admin views/edits foreign site data | Multi-site data breach / tariff tampering | 9 | 3 | 4 | **108** | Fail-closed `getUserScopeContext` & `assertLocationAccess` (`403`) | 9 | 1 | 1 | **9** | `-91.7%` |
| **PFM-06** | Broken barrier/sensor bay stays `AVAILABLE` | Unsafe bay allocation & vehicle damage | 8 | 3 | 4 | **96** | Auto-quarantine to `MAINTENANCE` + Supervisor reopen gate | 8 | 1 | 2 | **16** | `-83.3%` |
| **PFM-07** | Wrong vehicle category selected at entry | 4W routed to tight 2W bay | 6 | 4 | 4 | **96** | Explicit required class selection + slot compatibility enforcement | 6 | 2 | 1 | **12** | `-87.5%` |
| **PFM-08** | Repeat scan of already closed QR ticket | Gate replay / false exit trigger | 6 | 3 | 5 | **90** | Ticket marked `USED`/`LOST`; lookup blocks `CLOSED` tickets (`409`) | 6 | 1 | 2 | **12** | `-86.7%` |
| **PFM-09** | Peak-hour overbooking beyond slot count | Stranded reserved drivers | 7 | 3 | 4 | **84** | Capacity check `[startTime < end && endTime > start]` + auto-expiry | 7 | 1 | 2 | **14** | `-83.3%` |
| **PFM-10** | Unrecorded offline/manual override action | Missing audit trail during quality review | 6 | 3 | 4 | **72** | Mandatory exception reason + `AuditLog` append (`recordAuditLog`) | 6 | 1 | 2 | **12** | `-83.3%` |
| **PFM-11** | Inconsistent registration plate formatting | Duplicate customer records & missed lookup | 6 | 3 | 4 | **72** | Canonical plate normalization (`normalizeVehicleNumber`) & regex guard | 6 | 1 | 1 | **6** | `-91.7%` |
| **PFM-12** | Outdated or missing role SOP documentation (**Q10**) | Operator guesswork & recovery delays | 6 | 3 | 3 | **54** | Interactive Help Role Guide, SOP-01..09, updated About/README/Comments | 6 | 1 | 1 | **6** | `-88.9%` |
| **TOTAL** | **12 Process Failure Modes** | **Aggregate Portfolio Risk Reduction** | — | — | — | **1,248** | **Systematic TQM + Poka-Yoke Hardening** | — | — | — | **136** | **`-89.1%`** |

---

## 4. House of Quality (HOQ) Technical Priority Alignment (`7,254` pts)

From `HOQ_and_Benchmarking.xlsx` (44 Stakeholder WHATs × 12 Engineering HOWs):

| Rank | HOW Code | Technical Requirement | HOQ Score | % Weight | Q10 / Operational Controls |
| :---: | :---: | :--- | :---: | :---: | :--- |
| **#1** | **H8** | Roles, Approvals & Audit Trail | `989` | `13.6%` | 14 RBAC roles, Global/Area isolation, Maker-Checker refunds, AuditLog |
| **#2** | **H12** | Complaints, Incidents & Support | `936` | `12.9%` | Location-scoped complaint lifecycle & Help Center escalation guide |
| **#3** | **H7** | Payments, Refunds & Reconciliation | `704` | `9.7%` | Idempotent `collectPayment`, sequential receipts, shift closing variance |
| **#4** | **H2** | Live Slot Availability & Allocation | `702` | `9.7%` | Atomic CAS bay locking, visual slot map, category matching |
| **#5** | **H3** | Entry Validation & Ticket / QR | `666` | `9.2%` | Plate normalization, `activeVehicleId` unique lock, HMAC QR payload |
| **#6** | **H4** | Exit Verification & Session Closure | `603` | `8.3%` | Closed-ticket rejection, unpaid exit hold (`402`), bay release |
| **#7** | **H10** | Dashboards, Reports & KPIs | `573` | `7.9%` | Role dashboards, CSV export, Live DB KPI cards & CAPA workflow |
| **#8** | **H11** | Gate, QR, ANPR & Device Integration | `543` | `7.5%` | Camera QR scanner, API-key gated device event ingestion |
| **#9** | **H6** | Tariff Rules & Fee Calculation | `537` | `7.4%` | Grace period, hourly ceiling, daily max cap, lost-ticket fee |
| **#10** | **H5** | Reservations & Parking Permits | `498` | `6.9%` | Overlap capacity check, auto-expiry, active permit waiver |
| **#11** | **H9** | Maintenance, Assets & Safety | `386` | `5.3%` | Auto-quarantine `MAINTENANCE` slot + Supervisor reopen verification |
| **#12** | **H1** | Customer & Vehicle Records | `117` | `1.6%` | Shared multi-location customer/vehicle registry, plate validation |

---

## 5. Defect Logs & SQC Checksheet

### 5.1 Pre-Standardization Defect Checksheet (**Sample Baseline Data** — *N = 50 observations*)
*Used to prioritize operational and documentation interventions prior to system Poka-Yoke deployment:*

| Defect Type | Tally Marks | Frequency | % Share | Cumulative % | Classification |
| :--- | :--- | :---: | :---: | :---: | :--- |
| Concurrent Bay Claim / Slot Friction | `|||| |||| ||||` | 14 | `28.0%` | `28.0%` | Vital Few (80/20) |
| Lost / Unscanned QR Ticket Delays | `|||| |||| |` | 11 | `22.0%` | `50.0%` | Vital Few (80/20) |
| Unclear Error Recovery Instructions (**Q10**) | `|||| ||||` | 9 | `18.0%` | `68.0%` | Vital Few (80/20) |
| Grace Period / Daily Cap Fee Disputes | `|||| ||` | 7 | `14.0%` | `82.0%` | Borderline / Tariff Clarity |
| Faulty Barrier/Bay Left Open for Entry | `||||` | 5 | `10.0%` | `92.0%` | Useful Many |
| Role Screen Navigation Confusion (**Q10**) | `||||` | 4 | `8.0%` | `100.0%` | Useful Many |
| **Total Sample Observations** | — | **50** | **100%** | — | **Sample Pre-Audit Baseline** |

### 5.2 Live Operational Defect & CAPA Registry (**Live Database Records**)
Operational defects recorded dynamically via `POST /api/tqm` and closed via `PATCH /api/tqm` are persisted in PostgreSQL (`Defect` + `CorrectiveAction`) with `isSampleData` flags so real defects (`Live Record`) remain distinguishable from seeded demonstration examples (`Sample Data`).

---

## 6. Pareto Analysis (80/20 Principle)

Two complementary Pareto analyses drive prioritization in ParkFlow TQM:
1. **Risk-Weighted Pareto (Process FMEA):** Out of `1,248` total initial RPN points across `PFM-01`–`PFM-12`, the **top 5 risks** (`PFM-01` `160`, `PFM-02` `144`, `PFM-03` `144`, `PFM-04` `128`, `PFM-05` `108`) contribute **`684` RPN (`54.8%`)**, while adding `PFM-06`–`PFM-08` reaches `966` RPN (**`77.4%`**, near the `80%` inflection point). Eliminating these vital-few risks cuts aggregate FMEA RPN by **`89.1%`** (`1,248 → 136`).
2. **Frequency Pareto (Sample Checksheet):** Top **4 defect categories** account for **`41 / 50` (`82.0%`)** of pre-standardization friction; **Q10 Documentation & Guidance gaps** (`Unclear Error Recovery` + `Role Navigation Confusion`) represent **`26.0%`** directly and reinforce every operational recovery step.

---

## 7. Ishikawa (Fishbone) 5M Root-Cause Analysis

**Effect Under Study:** *Double Slot Allocation, Billing Drift, Cross-Area Leaks & Exit Violations*

```mermaid
flowchart LR
    P1[Rushed Gate Entries] --> P[PEOPLE / STAFF]
    P2[Wrong Vehicle Class Selected] --> P
    P3[Self-Approved Refunds] --> P

    PR1[Missing Lost-Ticket Check] --> PR[PROCESS / WORKFLOW]
    PR2[Unlogged Offline Overrides] --> PR
    PR3[Stale Booking Holds] --> PR

    C1[Simultaneous Bay Claim] --> C[CONTROLS & RULES]
    C2[Unverified Retry Payments] --> C
    C3[Cross-Site Scope Overlap] --> C

    R1[Stale Bay Occupancy] --> R[RECORDS & DATA]
    R2[Missing Audit Trail] --> R
    R3[Inconsistent Plate Format] --> R

    E1[Faulty Barrier / EV Bay Open] --> E[EQUIPMENT & INFRA]
    E2[Repeat Exit QR Scans] --> E
    E3[Scanner / ANPR Outage] --> E

    P --> FX((Effect: Alloc Conflicts & Leakage))
    PR --> FX
    C --> FX
    R --> FX
    E --> FX
```

---

## 8. PDCA Continuous Improvement Cycle (Verified Execution)

1. **PLAN:** Audited baseline Python/Tkinter/SQLite limitations against SRS (`FR-01`..`FR-44`) and HOQ (`H1`–`H12`). Identified top 5 FMEA failure modes (`PFM-01`..`PFM-05`) and 8 concrete Q10 documentation/TQM workflow gaps (logged as GitHub Issues `#1`–`#8`).
2. **DO:** Implemented normalized Neon PostgreSQL schema, ACID Poka-Yoke entry/exit locks, maker-checker refunds, 14-role multi-area scope isolation, CAPA lifecycle `PATCH /api/tqm`, interactive TQM toolkit, Role Quick-Guide Help Center, `SOP-01`..`SOP-09`, and JSDoc invariants.
3. **CHECK:** Verified mathematically via Vitest unit tests, concurrency & rollback scripts against live Neon PostgreSQL, Playwright cross-role & responsive UI tests, and live Vercel deployment smoke checks.
4. **ACT:** Closed defects discovered during audits (client secret placeholder scrub, TQM severity dropdown & CAPA workflow, About 14-role alignment, Location column on public tariff table), documented remaining hardware/test-gateway boundaries explicitly, and locked controlled version history (`v3.1`).
