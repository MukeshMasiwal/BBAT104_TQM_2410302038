import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

const Q10_FEATURES = [
  {
    feature: "1. Interactive README",
    location: "README.md (GitHub Repository Root)",
    href: null,
    status: "Maintained & Verified",
    detail: "Collapsible setup guides, system & ER diagrams, 13-role quick table, TQM traceability & troubleshooting.",
  },
  {
    feature: "2. Comprehensive User Manual",
    location: "docs/USER_MANUAL.md & docs/SOP_MANUAL.md",
    href: null,
    status: "Maintained & Verified",
    detail: "Role-by-role SOPs (SOP-01 to SOP-09), error recovery, scope boundaries, backup & recovery runbooks.",
  },
  {
    feature: "3. Help / FAQ Screen",
    location: "/dashboard/help",
    href: "/dashboard/help",
    status: "Live Interactive UI",
    detail: "Searchable 14-FAQ knowledge base, 13-role Quick-Guide selector, and error-code recovery playbook.",
  },
  {
    feature: "4. About Project Page",
    location: "/dashboard/about",
    href: "/dashboard/about",
    status: "Live In-App Page",
    detail: "Academic identity, TQM goal Q10 traceability, scope/limitations, and controlled document version history.",
  },
  {
    feature: "5. Inline Code Comments",
    location: "src/lib/* & src/app/api/*",
    href: null,
    status: "Documented & Audited",
    detail: "JSDoc invariants covering atomic bay locking, JWT/DB revocation, maker-checker refunds & scope isolation.",
  },
];

const VERSION_HISTORY = [
  { version: "v1.0", date: "2026-12-16", summary: "Initial 10 SRS modules, Neon PostgreSQL schema, 13 RBAC roles & core workflows." },
  { version: "v2.0", date: "2026-12-16", summary: "Phase-2 audit, shadcn/ui components, Help/About screens & Q10 baseline documentation." },
  { version: "v3.0", date: "2026-12-16", summary: "Multi-level Global & Area Super Admin hierarchy (14 RBAC roles) & server-side scope isolation." },
  { version: "v3.1", date: "2026-12-17", summary: "BBAT104 Q10 Quality Audit completion: CAPA workflow, SOP-01..09, SIPOC/CTQ/FMEA/PDCA & Role Help." },
  { version: "v3.2", date: "2026-12-17", summary: "RBAC security & UX hardening: Cashier-owned Entry/Exit QR console with ticket printing, unified Valet role (13 RBAC roles), strict customer ownership isolation, Indian vehicle validation & Global Admin provisioning." },
];

export default async function AboutPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <DashboardShell user={user} title="About ParkFlow TQM">
      <div className="space-y-6 max-w-5xl">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <CardTitle className="text-base">Student &amp; Academic Project Information</CardTitle>
              <div className="flex items-center gap-2">
                <Badge variant="info">BBAT104 – TQM (2026–27)</Badge>
                <Badge variant="success">Goal: Q10</Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-3 text-sm">
              <div>
                <div className="text-xs text-slate-500">Student Name</div>
                <div className="font-semibold text-slate-900">Mukesh Chandra</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Registration / Roll Number</div>
                <div className="font-mono font-semibold text-slate-900">2410302038</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Course &amp; Section</div>
                <div className="font-medium text-slate-900">B.Tech CSE (AI &amp; ML) · Section B</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Course Code &amp; Session</div>
                <div className="font-medium text-slate-900">BBAT104 Fundamentals of TQM · 2026–27</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Baseline System</div>
                <div className="font-semibold text-slate-900">Parking Management System (ParkFlow)</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Assigned TQM Quality Goal</div>
                <div className="font-semibold text-blue-700">Q10 – Improve Documentation</div>
              </div>
            </div>

            <Separator />

            <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
              <p className="font-semibold text-slate-800 text-sm">Operational Scope &amp; Explicit Boundaries</p>
              <p>
                Built with Next.js 16 (App Router, TypeScript), Tailwind CSS, shadcn/ui components,
                Prisma ORM, and Neon PostgreSQL. Implements all 10 SRS modules (M01–M10), Multi-Level
                Administration, <strong>13 RBAC roles</strong>, House of Quality (H1–H12) traceability,
                Poka-Yoke concurrency &amp; duplicate-entry guards, maker-checker refund controls, and
                tamper-resistant audit logging.
              </p>
              <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
                <strong>Known Boundaries:</strong> Digital UPI/Card settlements execute via an explicitly
                labelled <code>TEST_DIGITAL_GATEWAY</code> adapter (<code>isTestMode: true</code>) and barrier/ANPR
                events use controlled integration identities rather than live proprietary gate hardware.
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Mandatory 5 Q10 Documentation Features */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Q10 – Improve Documentation: Five Mandatory Features</CardTitle>
            <div className="flex gap-3 text-xs">
              <Link href="/dashboard/help" className="text-blue-600 hover:underline font-medium">
                Open Help Center →
              </Link>
              <Link href="/dashboard/tqm" className="text-blue-600 hover:underline font-medium">
                Open TQM Hub →
              </Link>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Feature</th>
                    <th className="px-4 py-2.5">Location</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Scope Covered</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {Q10_FEATURES.map((item) => (
                    <tr key={item.feature}>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{item.feature}</td>
                      <td className="px-4 py-2.5 font-mono">
                        {item.href ? (
                          <Link href={item.href} className="text-blue-600 hover:underline">
                            {item.location}
                          </Link>
                        ) : (
                          item.location
                        )}
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant="success">{item.status}</Badge>
                      </td>
                      <td className="px-4 py-2.5">{item.detail}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {/* Document Version Control */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Document &amp; System Version History</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Version</th>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Revision Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-700">
                  {VERSION_HISTORY.map((v) => (
                    <tr key={v.version}>
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">{v.version}</td>
                      <td className="px-4 py-2.5 font-mono text-slate-500">{v.date}</td>
                      <td className="px-4 py-2.5">{v.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
