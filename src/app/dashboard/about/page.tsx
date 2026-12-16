import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";

export default async function AboutPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <DashboardShell user={user} title="About ParkFlow TQM">
      <div className="space-y-6 max-w-4xl">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Student & Academic Project Information</CardTitle>
              <Badge variant="info">BBAT104 – TQM</Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 text-sm">
              <div>
                <div className="text-xs text-slate-500">Student Name</div>
                <div className="font-semibold text-slate-900">Mukesh Chandra</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Roll Number</div>
                <div className="font-mono font-semibold text-slate-900">2410302038</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Course</div>
                <div className="font-medium text-slate-900">B.Tech CSE (AI &amp; ML)</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Section</div>
                <div className="font-medium text-slate-900">Section B</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Project Title</div>
                <div className="font-semibold text-slate-900">Parking Management System (ParkFlow TQM)</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Assigned TQM Quality Goal</div>
                <div className="font-semibold text-blue-700">Q10 – Improve Documentation</div>
              </div>
            </div>

            <Separator />

            <div className="space-y-2 text-xs text-slate-600 leading-relaxed">
              <p className="font-semibold text-slate-800 text-sm">Architecture & Quality Controls</p>
              <p>
                Built with Next.js 16 (App Router, TypeScript), Tailwind CSS, shadcn/ui components,
                Prisma ORM, and Neon PostgreSQL. Implements all 10 SRS modules, 13 RBAC roles,
                House of Quality (H1–H12) traceability, Poka-Yoke duplicate/concurrency guards,
                maker-checker financial approvals, and tamper-resistant audit logging.
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
