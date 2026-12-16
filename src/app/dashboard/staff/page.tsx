import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { StaffClient } from "@/components/modules/staff-client";

export default async function StaffPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M06_STAFF", "view")) redirect("/dashboard");

  const canManageUsers = hasPermission(user.roles, "M06_STAFF", "manage_users");
  const canEditShifts = hasPermission(user.roles, "M06_STAFF", "edit");

  return (
    <DashboardShell user={user} title="Staff, Shifts & Cashier Closing">
      <StaffClient canManageUsers={canManageUsers} canEditShifts={canEditShifts} />
    </DashboardShell>
  );
}
