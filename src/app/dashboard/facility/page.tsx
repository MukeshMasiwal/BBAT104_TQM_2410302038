import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission, isCustomerOnly } from "@/lib/rbac";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { FacilityClient } from "@/components/modules/facility-client";

export default async function FacilityPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M02_FACILITY", "view")) redirect("/dashboard");

  const canEdit = hasPermission(user.roles, "M02_FACILITY", "edit");
  const isCustomer = isCustomerOnly(user.roles);

  return (
    <DashboardShell user={user} title="Parking Facility & Live Slot Map">
      <FacilityClient canEdit={canEdit} isCustomer={isCustomer} />
    </DashboardShell>
  );
}
