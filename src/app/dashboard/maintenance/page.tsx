import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { MaintenanceClient } from "@/components/modules/maintenance-client";

export default async function MaintenancePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M07_MAINTENANCE", "view")) redirect("/dashboard");

  const canVerify = user.roles.some((r) =>
    ["SUPER_ADMIN", "ADMIN", "PARKING_MANAGER", "PARKING_SUPERVISOR"].includes(r)
  );

  return (
    <DashboardShell user={user} title="Maintenance & Asset Management">
      <MaintenanceClient canVerify={canVerify} />
    </DashboardShell>
  );
}
