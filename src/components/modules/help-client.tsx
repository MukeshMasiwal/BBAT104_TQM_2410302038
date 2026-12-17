"use client";

import React, { useState } from "react";
import Link from "next/link";
import type { RoleCode } from "@prisma/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AccordionItem } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { ROLE_LABELS } from "@/lib/rbac";
import { AlertTriangle, BookOpen, Compass, HelpCircle, Search, ShieldAlert } from "lucide-react";

type FaqCategory =
  | "Entry & Exit"
  | "Billing & Refunds"
  | "Reservations & Permits"
  | "Slots & Maintenance"
  | "Security, RBAC & Multi-Area"
  | "TQM Quality & Customer";

interface FaqEntry {
  id: string;
  category: FaqCategory;
  question: string;
  answer: string;
}

const CATEGORIES: Array<"ALL" | FaqCategory> = [
  "ALL",
  "Entry & Exit",
  "Billing & Refunds",
  "Reservations & Permits",
  "Slots & Maintenance",
  "Security, RBAC & Multi-Area",
  "TQM Quality & Customer",
];

const FAQS: FaqEntry[] = [
  {
    id: "faq-1",
    category: "Entry & Exit",
    question: "How does automatic slot allocation prevent double booking?",
    answer:
      "During vehicle entry, ParkFlow uses an atomic compare-and-swap slot lock inside a database transaction alongside a unique active-slot constraint. If two cashiers attempt to claim the same bay simultaneously, only one succeeds and the second receives a slot conflict alert or is assigned the next compatible available bay.",
  },
  {
    id: "faq-2",
    category: "Entry & Exit",
    question: "Why is a vehicle rejected with 'already has an active parking session'?",
    answer:
      "Poka-Yoke duplicate-entry protection prevents issuing two active tickets for the same vehicle registration number. Open the Exit Verification tab or Active Sessions table to locate, bill, settle, and close the prior session first.",
  },
  {
    id: "faq-3",
    category: "Entry & Exit",
    question: "How do I handle a lost parking ticket at exit?",
    answer:
      "Lookup the vehicle using its normalized registration number in Exit Verification, enable 'Lost Ticket Case (adds penalty fee)', and click 'Generate Bill'. The configured lost-ticket fee from the location's active Rate Plan is added automatically. Exceptional fee waivers require Supervisor or Manager approval.",
  },
  {
    id: "faq-4",
    category: "Entry & Exit",
    question: "Can a closed QR ticket be scanned again to re-enter or exit twice?",
    answer:
      "No. Closed sessions (CLOSED or EXCEPTION_CLOSED) mark the QR ticket as USED (or LOST) and clear the active bay assignment. Re-scanning a closed QR pass is rejected so tickets cannot be reused fraudulently.",
  },
  {
    id: "faq-5",
    category: "Billing & Refunds",
    question: "How are parking fees, grace periods, and daily caps calculated?",
    answer:
      "Stays within the configured grace period (default 15 minutes) are charged ₹0. Beyond the grace period, stay duration is rounded up to the nearest full hour and multiplied by the vehicle category's hourly rate, capped at the daily maximum rate per 24-hour block. Active monthly, annual, or corporate permits waive base parking charges.",
  },
  {
    id: "faq-6",
    category: "Billing & Refunds",
    question: "Why can't I approve a refund that I requested?",
    answer:
      "ParkFlow enforces Maker-Checker financial controls: the staff member who creates a refund request cannot approve or reject it. A second authorized Finance Officer, Parking Manager, Area Super Admin, or Global Admin must review and decide the request.",
  },
  {
    id: "faq-7",
    category: "Billing & Refunds",
    question: "Are digital UPI/Card payments connected to a live bank?",
    answer:
      "No. Until live gateway merchant credentials are configured, digital UPI and Card settlements run through the explicitly labelled TEST_DIGITAL_GATEWAY (isTestMode: true) with idempotency keys preventing duplicate charges on retries.",
  },
  {
    id: "faq-8",
    category: "Reservations & Permits",
    question: "How does ParkFlow prevent overbooking during peak hours?",
    answer:
      "Before confirming any reservation, the server counts all operational bays matching the vehicle's category at that location and rejects bookings if overlapping CONFIRMED, PENDING, or CHECKED_IN reservations equal or exceed capacity.",
  },
  {
    id: "faq-9",
    category: "Reservations & Permits",
    question: "What happens to unused confirmed reservations after their window ends?",
    answer:
      "Elapsed CONFIRMED bookings whose endTime has passed are automatically transitioned to EXPIRED when reservations are loaded, freeing reserved bay capacity for walk-in arrivals.",
  },
  {
    id: "faq-10",
    category: "Slots & Maintenance",
    question: "What happens when an equipment asset or parking slot is marked faulty?",
    answer:
      "Reporting an asset fault in Maintenance & Assets sets the asset to FAULTY and automatically moves any linked AVAILABLE slot into MAINTENANCE so no vehicle can be routed there. Reopening that slot requires Supervisor or Manager verification after repair completion.",
  },
  {
    id: "faq-11",
    category: "Security, RBAC & Multi-Area",
    question: "How are role permissions and multi-area boundaries enforced?",
    answer:
      "All 13 RBAC roles are enforced server-side on every page and operation using requirePermission plus location/zone and customer ownership checks. Entry & Exit (QR) is exclusively restricted to Cashier; Customers only see their own vehicles, sessions, reservations, and complaints; and facility/area Admins cannot inspect or alter another facility's records (HTTP 403).",
  },
  {
    id: "faq-12",
    category: "Security, RBAC & Multi-Area",
    question: "What happens when an Area Super Admin's scope assignment is removed?",
    answer:
      "Scope evaluation is fail-closed: an Area Super Admin with zero active location or zone assignments immediately loses visibility across all parking locations and receives zero operational records until a Global Super Admin assigns an active scope.",
  },
  {
    id: "faq-13",
    category: "TQM Quality & Customer",
    question: "How should quality defects and CAPA items be logged and closed?",
    answer:
      "Auditors, Supervisors, and Managers record defects under TQM Quality & KPIs with location, optional asset, 5M Ishikawa root-cause category, severity, and a corrective action plan. Owners update progress to IN_PROGRESS and authorized reviewers verify effectiveness before marking the CAPA VERIFIED / CLOSED.",
  },
  {
    id: "faq-14",
    category: "TQM Quality & Customer",
    question: "What can Customers / Drivers do from their portal account?",
    answer:
      "Signed-in Customers can view available parking slots (All / Available filters), register and manage their own vehicles with Indian plate validation, book capacity-checked reservations using only their own vehicles, inspect their own parking sessions and billing receipts, and file or track their own support complaints.",
  },
];

const ERROR_RECOVERY_GUIDE = [
  {
    code: "SLOT_CONFLICT (409)",
    cause: "Two gate operators clicked allocate on the same bay simultaneously.",
    action: "Re-submit with Auto-Allocate or choose another AVAILABLE bay on the Slot Map.",
  },
  {
    code: "DUPLICATE_ACTIVE_SESSION (409)",
    cause: "Vehicle plate already has an open entry session.",
    action: "Lookup the plate in Exit Verification to verify stay status and close it before re-entry.",
  },
  {
    code: "PAYMENT_PENDING_EXIT_BLOCKED (402)",
    cause: "Exit requested before bill generation or payment collection.",
    action: "Collect Cash/UPI/Card settlement in Billing, or request Supervisor Exceptional Exit Approval.",
  },
  {
    code: "MAKER_CHECKER_VIOLATION (403)",
    cause: "Staff member attempted to approve their own refund request.",
    action: "Sign in as a second Finance Officer, Manager, or Admin to review and approve.",
  },
  {
    code: "FORBIDDEN_SCOPE (403)",
    cause: "Area Super Admin or scoped staff requested data outside assigned location/zone.",
    action: "Switch to an authorized assigned location or contact Global Super Admin for scope assignment.",
  },
];

const ROLE_SOP_GUIDES: Record<
  RoleCode,
  { workspace: string; sopCode: string; summary: string; escalation: string }
> = {
  SUPER_ADMIN: {
    workspace: "/dashboard/platform",
    sopCode: "SOP-07",
    summary: "Provision parking locations, zones, Global Super Admins, and Area Super Admins; oversee platform-wide audits, configurations, and consolidated reports.",
    escalation: "Final platform authority (cannot delete last active Global Super Admin).",
  },
  AREA_SUPER_ADMIN: {
    workspace: "/dashboard/area-admin",
    sopCode: "SOP-07",
    summary: "Manage assigned parking locations/zones, scoped staff, local tariffs, facility alerts, and area financial/audit reports.",
    escalation: "Escalate cross-site or global permission changes to Global Super Admin.",
  },
  ADMIN: {
    workspace: "/dashboard/admin",
    sopCode: "SOP-07 / SOP-08",
    summary: "Manage assigned facility accounts, monitor facility-specific administrative alerts, configure device keys, and inspect scoped audit trails.",
    escalation: "Escalate platform-wide tenant/scope rules to Global Super Admin.",
  },
  PARKING_MANAGER: {
    workspace: "/dashboard/reports",
    sopCode: "SOP-03 / SOP-04 / SOP-09",
    summary: "Monitor capacity & revenue trends, review recent sessions, approve tariffs/refunds, review TQM KPIs, and oversee CAPA closures.",
    escalation: "Escalate systemic equipment or staffing issues to Area/Global Admin.",
  },
  PARKING_SUPERVISOR: {
    workspace: "/dashboard/maintenance",
    sopCode: "SOP-06",
    summary: "Verify repaired maintenance slots before reopening, approve shift/reservation/refund exceptions, and oversee daily floor operations.",
    escalation: "Escalate disputed refunds or policy overrides to Parking Manager.",
  },
  VALET: {
    workspace: "/dashboard/facility",
    sopCode: "SOP-02 / SOP-06",
    summary: "Guide vehicles to allocated bays, assist drivers with parking and retrieval, update bay status on the slot map, and report equipment or vehicle incidents (no Cashier billing or QR console access).",
    escalation: "Escalate billing/QR entry issues to Cashier and bay hazards to Maintenance Staff & Supervisor.",
  },
  CASHIER: {
    workspace: "/dashboard/entry-exit",
    sopCode: "SOP-01 / SOP-03 / SOP-04",
    summary: "Operate the Entry & Exit (QR) console: register arrivals, print QR parking tickets, generate bills, collect Cash/UPI/Card payments idempotently, verify exits, release slots, and reconcile shift closing.",
    escalation: "Submit refund requests for dual-control sign-off by Finance Officer or Parking Manager.",
  },
  PARKING_ATTENDANT: {
    workspace: "/dashboard/facility",
    sopCode: "SOP-02 / SOP-06",
    summary: "Inspect live floor/zone slot availability, guide vehicles to assigned bays, and report damaged bays or obstructions.",
    escalation: "Escalate physical hazard or stuck barrier to Maintenance Staff & Supervisor.",
  },
  RESERVATION_OFFICER: {
    workspace: "/dashboard/reservations",
    sopCode: "SOP-02",
    summary: "Create capacity-checked advance bookings, manage cancellations/no-shows, and issue/renew monthly/annual passes.",
    escalation: "Escalate peak-hour capacity overrides to Parking Manager.",
  },
  MAINTENANCE_STAFF: {
    workspace: "/dashboard/maintenance",
    sopCode: "SOP-06",
    summary: "Log faulty gates/scanners/chargers (auto-quarantining linked bays), execute work orders, and submit for reopen audit.",
    escalation: "Request Supervisor verification before returning bays to AVAILABLE.",
  },
  FINANCE_OFFICER: {
    workspace: "/dashboard/billing",
    sopCode: "SOP-04",
    summary: "Review maker-checker refund requests, monitor cash variances, and export financial reconciliation CSV reports.",
    escalation: "Escalate suspicious adjustments to Auditor / Quality Officer.",
  },
  AUDITOR: {
    workspace: "/dashboard/tqm",
    sopCode: "SOP-08 / SOP-09",
    summary: "Audit immutable logs, track 6 Live DB KPIs, record process defects with 5M root causes, and verify CAPA closures.",
    escalation: "Escalate unresolved Critical/High RPN findings to Parking Manager & Admin.",
  },
  CUSTOMER: {
    workspace: "/dashboard/reservations",
    sopCode: "SOP-02 / SOP-05",
    summary: "Check live slot availability, register personal vehicles, book reservations, view receipts, and file support complaints.",
    escalation: "Unresolved gate or billing disputes go to Parking Supervisor via Complaints.",
  },
};

export function HelpClient({ userRoles = [] }: { userRoles?: RoleCode[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("ALL");
  const [selectedRole, setSelectedRole] = useState<RoleCode>(userRoles[0] ?? "CASHIER");
  const roleGuide = ROLE_SOP_GUIDES[selectedRole];

  const filteredFaqs = FAQS.filter((f) => {
    const matchesCat = category === "ALL" || f.category === category;
    const matchesQuery =
      !query.trim() ||
      f.question.toLowerCase().includes(query.toLowerCase()) ||
      f.answer.toLowerCase().includes(query.toLowerCase());
    return matchesCat && matchesQuery;
  });

  return (
    <div className="space-y-6">
      <Alert variant="info">
        <BookOpen className="h-4 w-4" />
        <AlertTitle>Q10 Quality Goal: Documentation &amp; Operational Help</AlertTitle>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
          <span>
            Operational SOP guide for all 13 roles. Offline manuals reside in{" "}
            <code>docs/USER_MANUAL.md</code>, <code>docs/SOP_MANUAL.md</code>, and{" "}
            <code>docs/TQM_QUALITY_PORTFOLIO.md</code>.
          </span>
          <div className="flex gap-3 text-xs font-medium">
            <Link href="/dashboard/about" className="text-blue-700 underline">
              About Q10 Project →
            </Link>
          </div>
        </AlertDescription>
      </Alert>

      {/* Quick Process Flow Card */}
      <Card>
        <CardHeader>
          <CardTitle>Standard End-to-End Parking Lifecycle (SOP-01 to SOP-03)</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {[
              "1. Vehicle Identification",
              "2. Atomic Slot Allocation",
              "3. QR Ticket Issued",
              "4. Active Session",
              "5. QR / Plate Lookup",
              "6. Fee & Bill Generation",
              "7. Idempotent Payment",
              "8. Exit Authorized & Slot Released",
            ].map((step, i) => (
              <React.Fragment key={step}>
                <Badge variant="neutral" className="py-1 px-2.5">
                  {step}
                </Badge>
                {i < 7 && <span className="text-slate-400">→</span>}
              </React.Fragment>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Role Quick-Guide & SOP Selector */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <Compass className="h-4 w-4 text-blue-600" />
            <span>Interactive Role Quick-Guide (13 RBAC Roles)</span>
          </CardTitle>
          <select
            aria-label="Select role quick guide"
            value={selectedRole}
            onChange={(e) => setSelectedRole(e.target.value as RoleCode)}
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-800"
          >
            {(Object.keys(ROLE_SOP_GUIDES) as RoleCode[]).map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3 text-xs">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-slate-500">Primary Workspace</div>
            <Link href={roleGuide.workspace} className="font-mono font-semibold text-blue-700 hover:underline">
              {roleGuide.workspace} →
            </Link>
            <div className="mt-1 text-slate-500">SOP Ref: <span className="font-semibold text-slate-800">{roleGuide.sopCode}</span></div>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-slate-500">Operational Duty</div>
            <p className="text-slate-800 mt-0.5 leading-relaxed">{roleGuide.summary}</p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <div className="text-slate-500">Escalation Path</div>
            <p className="text-slate-800 mt-0.5 leading-relaxed">{roleGuide.escalation}</p>
          </div>
        </CardContent>
      </Card>

      {/* Search & Filterable FAQ */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <HelpCircle className="h-4 w-4 text-blue-600" />
              <span>Frequently Asked Questions ({filteredFaqs.length})</span>
            </CardTitle>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search help topics..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <Button
                key={cat}
                size="sm"
                variant={category === cat ? "primary" : "outline"}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          {filteredFaqs.length > 0 ? (
            <div>
              {filteredFaqs.map((faq, idx) => (
                <AccordionItem
                  key={faq.id}
                  title={`${faq.question} [${faq.category}]`}
                  defaultOpen={idx === 0}
                >
                  {faq.answer}
                </AccordionItem>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-4 text-center">
              No matching help articles found for &quot;{query}&quot;.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Error Handling & Recovery Matrix */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>Error Handling &amp; Exception Recovery Playbook</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Guard / Condition</th>
                  <th className="px-4 py-2.5">Operational Cause</th>
                  <th className="px-4 py-2.5">Standard Recovery Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {ERROR_RECOVERY_GUIDE.map((row) => (
                  <tr key={row.code}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{row.code}</td>
                    <td className="px-4 py-2.5">{row.cause}</td>
                    <td className="px-4 py-2.5">{row.action}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Backup & Recovery Quick Reference */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            <span>Database Backup &amp; Recovery Summary</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-slate-600 space-y-2">
          <p>
            • <strong>Neon Point-in-Time Recovery (PITR):</strong> Neon PostgreSQL maintains continuous WAL history, allowing instant branch creation from any timestamp before an incident.
          </p>
          <p>
            • <strong>Logical Backup Command:</strong> <code>pg_dump &quot;&lt;NEON_DIRECT_CONNECTION_STRING&gt;&quot; -Fc -f parkflow_backup.dump</code>
          </p>
          <p>
            • <strong>Restore Command:</strong> <code>pg_restore -d &quot;&lt;NEON_DIRECT_CONNECTION_STRING&gt;&quot; --clean --if-exists parkflow_backup.dump</code>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
