import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission, isCustomerOnly } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ReservationsClient } from "@/components/modules/reservations-client";
import { getUserScopeContext } from "@/lib/scope";

export default async function ReservationsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M04_RESERVATIONS", "view")) redirect("/dashboard");

  const isCustomer = isCustomerOnly(user.roles);
  const scope = isCustomer ? { locationIds: null } : await getUserScopeContext(user);
  const locFilter = scope.locationIds ? { id: { in: scope.locationIds } } : {};

  let customers: { id: string; fullName: string; phone: string }[] = [];
  let vehicles: { id: string; registrationNumber: string; category: { name: string } }[] = [];

  if (isCustomer) {
    const ownCustomer = await prisma.customer.findUnique({
      where: { userId: user.id },
      select: { id: true, fullName: true, phone: true },
    });
    if (ownCustomer) {
      customers = [ownCustomer];
      vehicles = await prisma.vehicle.findMany({
        where: { customerId: ownCustomer.id },
        include: { category: true },
        orderBy: { registrationNumber: "asc" },
      });
    }
  } else {
    [customers, vehicles] = await Promise.all([
      prisma.customer.findMany({
        select: { id: true, fullName: true, phone: true },
        orderBy: { fullName: "asc" },
        take: 50,
      }),
      prisma.vehicle.findMany({
        include: { category: true },
        orderBy: { registrationNumber: "asc" },
        take: 50,
      }),
    ]);
  }

  const locations = await prisma.parkingLocation.findMany({
    where: { isActive: true, ...locFilter },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

  const canCreate = hasPermission(user.roles, "M04_RESERVATIONS", "create");

  return (
    <DashboardShell user={user} title="Reservations & Parking Permits">
      <ReservationsClient
        customers={customers}
        vehicles={vehicles}
        locations={locations}
        canCreate={canCreate}
        isCustomer={isCustomer}
      />
    </DashboardShell>
  );
}
