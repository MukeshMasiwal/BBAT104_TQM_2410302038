import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ReportsClient } from "@/components/modules/reports-client";

export default async function ReportsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M08_REPORTS", "access_reports")) redirect("/dashboard");

  const canExport = hasPermission(user.roles, "M08_REPORTS", "export");

  return (
    <DashboardShell user={user} title="Reports & Analytics">
      <ReportsClient canExport={canExport} />
    </DashboardShell>
  );
}
