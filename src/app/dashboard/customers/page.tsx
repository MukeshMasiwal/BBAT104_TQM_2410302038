import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { CustomersClient } from "@/components/modules/customers-client";

export default async function CustomersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M01_CUSTOMERS", "view")) redirect("/dashboard");

  const canCreate = hasPermission(user.roles, "M01_CUSTOMERS", "create");

  return (
    <DashboardShell user={user} title="Customers & Vehicle Registry">
      <CustomersClient canCreate={canCreate} />
    </DashboardShell>
  );
}
