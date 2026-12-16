import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isAreaSuperAdmin, isGlobalSuperAdmin } from "@/lib/rbac";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { AreaAdminClient } from "@/components/modules/area-admin-client";

export default async function AreaAdminPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!isAreaSuperAdmin(user.roles) && !isGlobalSuperAdmin(user.roles)) {
    redirect("/dashboard");
  }

  return (
    <DashboardShell user={user} title="Area Super Admin Console">
      <AreaAdminClient />
    </DashboardShell>
  );
}
