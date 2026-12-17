import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission, isCustomerOnly } from "@/lib/rbac";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ComplaintsClient } from "@/components/modules/complaints-client";

export default async function ComplaintsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M09_COMPLAINTS", "view")) redirect("/dashboard");

  const canEdit = hasPermission(user.roles, "M09_COMPLAINTS", "edit");
  const isCustomer = isCustomerOnly(user.roles);

  return (
    <DashboardShell user={user} title="Complaints, Incidents & Support">
      <ComplaintsClient canEdit={canEdit} isCustomer={isCustomer} />
    </DashboardShell>
  );
}
