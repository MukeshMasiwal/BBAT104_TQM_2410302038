"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

type ToolTab = "SIPOC_CTQ" | "FMEA" | "PARETO_CHECKSHEET" | "PDCA";

const SIPOC_ROWS = [
  {
    supplier: "Drivers / Vehicle Owners",
    input: "Vehicle plate, category (2W/4W/EV), permit/booking",
    process: "1. Gate Entry, Plate Check & Compatible Bay Lock",
    output: "Allocated bay, active session & QR ticket",
    customer: "Drivers & Entry Operators",
  },
  {
    supplier: "Reservation Desk / Facility Setup",
    input: "Capacity limits, zone status & operational slots",
    process: "2. Reservation Validation & Live Slot Monitoring",
    output: "Capacity-safe bookings & congestion prevention",
    customer: "Attendants & Commuters",
  },
  {
    supplier: "Rate Plans & Exit Gate Scanners",
    input: "QR payload, entry/exit timestamps & lost-ticket flag",
    process: "3. Fee Calculation, Settlement & Dual-Control Refunds",
    output: "Taxed bill, idempotent receipt & bay release",
    customer: "Cashiers & Finance Officers",
  },
  {
    supplier: "Maintenance Crew & Staff Incidents",
    input: "Fault reports, complaints & audit events",
    process: "4. Bay Quarantine, CAPA Verification & KPI Review",
    output: "Safe bays, verified CAPA closures & audit log",
    customer: "Supervisors, Auditors & Management",
  },
];

const CTQ_METRICS = [
  { driver: "Zero Double Allocation", need: "Fast & exclusive bay claim", ctq: "Double-slot race failures", target: "0 conflicts persisted" },
  { driver: "Billing Integrity", need: "Predictable grace/cap/waiver pricing", ctq: "Billing & duplicate payment variance", target: "0 duplicate receipts" },
  { driver: "Controlled Gate Security", need: "Pay-before-exit enforcement", ctq: "Unauthorized unpaid exits", target: "0 unapproved overrides" },
  { driver: "Q10 Process Clarity", need: "Role-accurate operational manuals", ctq: "Documented SOP & FAQ coverage", target: "14/14 roles mapped" },
];

export const PROCESS_FMEA_ROWS = [
  { id: "PFM-01", mode: "Simultaneous slot double-allocation", s: 8, o: 4, d: 5, postS: 8, postO: 1, postD: 2, control: "Atomic AVAILABLE status swap + activeSlotId unique lock" },
  { id: "PFM-02", mode: "Duplicate active vehicle re-entry", s: 8, o: 3, d: 6, postS: 8, postO: 1, postD: 2, control: "Pre-entry check + unique activeVehicleId DB lock" },
  { id: "PFM-03", mode: "Unauthorized exit without settlement", s: 9, o: 4, d: 4, postS: 9, postO: 1, postD: 1, control: "Paid/Waived/Permit gate hold; Supervisor override required" },
  { id: "PFM-04", mode: "Duplicate payment or self-approved refund", s: 8, o: 4, d: 4, postS: 8, postO: 1, postD: 1, control: "Idempotency key deduplication + Maker-Checker lock" },
  { id: "PFM-05", mode: "Cross-area data leakage or privilege abuse", s: 9, o: 3, d: 4, postS: 9, postO: 1, postD: 1, control: "Server-side requirePermission & fail-closed Location Scope" },
  { id: "PFM-06", mode: "Damaged / unsafe bay left open for entry", s: 8, o: 3, d: 4, postS: 8, postO: 1, postD: 2, control: "Auto-quarantine to MAINTENANCE + Supervisor reopen gate" },
];

const SAMPLE_DEFECT_CHECKSHEET = [
  { category: "Concurrent Bay Claim / Slot Friction", sampleCount: 14, share: "28.0%", origin: "Sample Pre-Audit Baseline (Q1–Q2)" },
  { category: "Unprinted / Lost QR Ticket Delays", sampleCount: 11, share: "22.0%", origin: "Sample Pre-Audit Baseline (Q1–Q2)" },
  { category: "Unclear Operator Error Recovery Steps", sampleCount: 9, share: "18.0%", origin: "Sample Pre-Audit Baseline (Q1–Q2)" },
  { category: "Manual Tariff / Grace Disputes", sampleCount: 7, share: "14.0%", origin: "Sample Pre-Audit Baseline (Q1–Q2)" },
  { category: "Faulty Equipment Not Quarantined Timely", sampleCount: 5, share: "10.0%", origin: "Sample Pre-Audit Baseline (Q1–Q2)" },
  { category: "Role Navigation Confusion (New Staff)", sampleCount: 4, share: "8.0%", origin: "Sample Pre-Audit Baseline (Q1–Q2)" },
];

export function TqmToolsPanel() {
  const [tab, setTab] = useState<ToolTab>("SIPOC_CTQ");

  return (
    <Card>
      <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <CardTitle className="text-base">BBAT104 TQM Quality Toolkit &amp; Traceability</CardTitle>
          <p className="text-xs text-slate-500 mt-0.5">
            Design-baseline TQM artifacts &amp; sample checksheet clearly separated from live PostgreSQL KPIs above.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["SIPOC_CTQ", "SIPOC & CTQ"],
              ["FMEA", "FMEA Matrix"],
              ["PARETO_CHECKSHEET", "Pareto & Checksheet"],
              ["PDCA", "PDCA Cycle"],
            ] as const
          ).map(([id, label]) => (
            <Button
              key={id}
              size="sm"
              variant={tab === id ? "primary" : "outline"}
              onClick={() => setTab(id)}
            >
              {label}
            </Button>
          ))}
        </div>
      </CardHeader>

      <CardContent>
        {tab === "SIPOC_CTQ" && (
          <div className="space-y-6">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                SIPOC Operational Process Map
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border border-slate-200">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="px-3 py-2">Supplier</th>
                      <th className="px-3 py-2">Input</th>
                      <th className="px-3 py-2">Process Stage</th>
                      <th className="px-3 py-2">Output</th>
                      <th className="px-3 py-2">Customer</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {SIPOC_ROWS.map((r) => (
                      <tr key={r.process}>
                        <td className="px-3 py-2 font-medium text-slate-800">{r.supplier}</td>
                        <td className="px-3 py-2 text-slate-600">{r.input}</td>
                        <td className="px-3 py-2 font-semibold text-blue-800">{r.process}</td>
                        <td className="px-3 py-2 text-slate-700">{r.output}</td>
                        <td className="px-3 py-2 text-slate-600">{r.customer}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">
                Critical-to-Quality (CTQ) Parameter Tree
              </h3>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {CTQ_METRICS.map((c) => (
                  <div key={c.ctq} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                    <div className="font-semibold text-slate-900">{c.driver}</div>
                    <div className="text-slate-600">Need: {c.need}</div>
                    <div className="text-slate-700 font-medium">CTQ: {c.ctq}</div>
                    <Badge variant="success">Target: {c.target}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {tab === "FMEA" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>Top High-Risk Operational Failure Modes (RPN = S × O × D)</span>
              <Badge variant="info">Poka-Yoke Verified Post-Mitigation</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-slate-200">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Failure Mode</th>
                    <th className="px-3 py-2">Pre S×O×D</th>
                    <th className="px-3 py-2">Initial RPN</th>
                    <th className="px-3 py-2">Implemented TQM / Poka-Yoke Control</th>
                    <th className="px-3 py-2">Residual RPN</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {PROCESS_FMEA_ROWS.map((row) => {
                    const initialRpn = row.s * row.o * row.d;
                    const residualRpn = row.postS * row.postO * row.postD;
                    return (
                      <tr key={row.id}>
                        <td className="px-3 py-2 font-mono font-semibold">{row.id}</td>
                        <td className="px-3 py-2 font-medium text-slate-900">{row.mode}</td>
                        <td className="px-3 py-2 font-mono text-slate-500">
                          {row.s} × {row.o} × {row.d}
                        </td>
                        <td className="px-3 py-2">
                          <Badge variant={initialRpn >= 120 ? "danger" : "warning"}>{initialRpn}</Badge>
                        </td>
                        <td className="px-3 py-2 text-slate-700">{row.control}</td>
                        <td className="px-3 py-2">
                          <Badge variant="success">
                            {residualRpn} ({row.postS}×{row.postO}×{row.postD})
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "PARETO_CHECKSHEET" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                Vital Few (80/20) Pre-Standardization Defect Checksheet (N = 50 sample incidents)
              </span>
              <Badge variant="warning">Sample Pre-Audit Baseline Data</Badge>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border border-slate-200">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2">Defect Category</th>
                    <th className="px-3 py-2">Sample Tally</th>
                    <th className="px-3 py-2">Share</th>
                    <th className="px-3 py-2">Data Label</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {SAMPLE_DEFECT_CHECKSHEET.map((row) => (
                    <tr key={row.category}>
                      <td className="px-3 py-2 font-medium text-slate-900">{row.category}</td>
                      <td className="px-3 py-2 font-mono">{row.sampleCount}</td>
                      <td className="px-3 py-2 font-semibold text-blue-700">{row.share}</td>
                      <td className="px-3 py-2 text-slate-500">{row.origin}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "PDCA" && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-3 space-y-1.5">
              <Badge variant="info">1. PLAN</Badge>
              <div className="font-semibold text-slate-900">Standardize &amp; Document</div>
              <p className="text-slate-600 leading-relaxed">
                Extracted 44 VOCs and 12 HOWs via HOQ (H8 &amp; H12 highest priority); mapped Q10 goal to
                5 deliverables across README, SOPs, Help/FAQ, About &amp; inline rules.
              </p>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 space-y-1.5">
              <Badge variant="success">2. DO</Badge>
              <div className="font-semibold text-slate-900">Implement Poka-Yoke &amp; Docs</div>
              <p className="text-slate-600 leading-relaxed">
                Enforced atomic slot locking, single-active stay, maker-checker refunds, 14-role server
                isolation, and published SOP-01..09 + Role Quick-Guide Help Center.
              </p>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-1.5">
              <Badge variant="warning">3. CHECK</Badge>
              <div className="font-semibold text-slate-900">Audit &amp; Measure Variance</div>
              <p className="text-slate-600 leading-relaxed">
                Executed automated unit, live PostgreSQL concurrency, cross-area 403, secret scan, and
                Playwright responsive E2E suites plus Defect Checksheets.
              </p>
            </div>
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 space-y-1.5">
              <Badge variant="neutral">4. ACT</Badge>
              <div className="font-semibold text-slate-900">Verify CAPA &amp; Sustain</div>
              <p className="text-slate-600 leading-relaxed">
                Closed audit findings (severity dropdown, CAPA PATCH verification, 14-role About sync),
                logged remaining mock-gateway boundaries, and locked version history.
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
