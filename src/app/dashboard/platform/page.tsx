import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { isGlobalSuperAdmin } from "@/lib/rbac";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { PlatformClient } from "@/components/modules/platform-client";

export default async function PlatformControlCentrePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!isGlobalSuperAdmin(user.roles)) redirect("/dashboard");

  return (
    <DashboardShell user={user} title="Global Super Admin Control Centre">
      <PlatformClient />
    </DashboardShell>
  );
}
