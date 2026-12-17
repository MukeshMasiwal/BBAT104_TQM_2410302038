import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission, isCustomerOnly } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { CustomersClient } from "@/components/modules/customers-client";

export default async function CustomersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M01_CUSTOMERS", "view")) redirect("/dashboard");

  const canCreate = hasPermission(user.roles, "M01_CUSTOMERS", "create");
  const isCustomer = isCustomerOnly(user.roles);

  const ownCustomer = isCustomer
    ? await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { fullName: true },
      })
    : null;

  return (
    <DashboardShell
      user={user}
      title={isCustomer ? "My Vehicles" : "Customers & Vehicle Registry"}
    >
      <CustomersClient
        canCreate={canCreate}
        isCustomer={isCustomer}
        defaultCustomerName={ownCustomer?.fullName ?? (isCustomer ? user.name : "")}
      />
    </DashboardShell>
  );
}
