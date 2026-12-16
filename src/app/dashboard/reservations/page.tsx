import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ReservationsClient } from "@/components/modules/reservations-client";

export default async function ReservationsPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M04_RESERVATIONS", "view")) redirect("/dashboard");

  const [customers, vehicles, locations] = await Promise.all([
    prisma.customer.findMany({ orderBy: { fullName: "asc" }, take: 50 }),
    prisma.vehicle.findMany({ include: { category: true }, orderBy: { registrationNumber: "asc" }, take: 50 }),
    prisma.parkingLocation.findMany({ where: { isActive: true } }),
  ]);

  const canCreate = hasPermission(user.roles, "M04_RESERVATIONS", "create");

  return (
    <DashboardShell user={user} title="Reservations & Parking Permits">
      <ReservationsClient
        customers={customers}
        vehicles={vehicles}
        locations={locations}
        canCreate={canCreate}
      />
    </DashboardShell>
  );
}
