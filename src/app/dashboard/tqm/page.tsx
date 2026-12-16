import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { TqmClient } from "@/components/modules/tqm-client";

export default async function TqmPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "TQM_QUALITY", "view")) redirect("/dashboard");

  const canCreate = hasPermission(user.roles, "TQM_QUALITY", "create");
  const canEdit = hasPermission(user.roles, "TQM_QUALITY", "edit");

  return (
    <DashboardShell user={user} title="TQM Quality Management & KPIs">
      <TqmClient canCreate={canCreate} canEdit={canEdit} />
    </DashboardShell>
  );
}
