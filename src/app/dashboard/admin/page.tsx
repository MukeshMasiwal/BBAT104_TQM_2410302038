import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { AdminClient } from "@/components/modules/admin-client";

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M10_ADMIN", "access_audit")) redirect("/dashboard");

  const canManageUsers = hasPermission(user.roles, "M10_ADMIN", "manage_users");

  return (
    <DashboardShell user={user} title="System Administration & Audit Logs">
      <AdminClient canManageUsers={canManageUsers} />
    </DashboardShell>
  );
}
