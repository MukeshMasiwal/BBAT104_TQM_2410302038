import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { BillingClient } from "@/components/modules/billing-client";

export default async function BillingPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M05_BILLING", "view")) redirect("/dashboard");

  const canApprove = hasPermission(user.roles, "M05_BILLING", "approve");
  const canCreate = hasPermission(user.roles, "M05_BILLING", "create");

  return (
    <DashboardShell user={user} title="Billing, Cashier & Refunds">
      <BillingClient canApprove={canApprove} canCreate={canCreate} />
    </DashboardShell>
  );
}
