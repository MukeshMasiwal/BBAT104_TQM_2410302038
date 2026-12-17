import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { EntryExitClient } from "@/components/modules/entry-exit-client";
import { getUserScopeContext } from "@/lib/scope";

export default async function EntryExitPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!hasPermission(user.roles, "M03_ENTRY_EXIT", "view")) redirect("/dashboard");

  const scope = await getUserScopeContext(user);
  const locFilter = scope.locationIds ? { id: { in: scope.locationIds } } : {};
  const gateFilter = scope.locationIds ? { locationId: { in: scope.locationIds } } : {};

  const [locations, rawCategories, gates, paymentMethods] = await Promise.all([
    prisma.parkingLocation.findMany({ where: { isActive: true, ...locFilter }, orderBy: { name: "asc" } }),
    prisma.vehicleCategory.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
    prisma.gate.findMany({ where: { isActive: true, ...gateFilter }, orderBy: { code: "asc" } }),
    prisma.paymentMethod.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
  ]);

  const catOrder: Record<string, number> = { "2W": 1, "4W": 2, EV: 3 };
  const vehicleCategories = [...rawCategories].sort(
    (a, b) => (catOrder[a.code] ?? 99) - (catOrder[b.code] ?? 99)
  );

  const canApproveException = hasPermission(user.roles, "M03_ENTRY_EXIT", "approve");
  const canCollectPayment = hasPermission(user.roles, "M05_BILLING", "create");

  return (
    <DashboardShell user={user} title="Entry, Exit & QR Ticket Console">
      <EntryExitClient
        locations={locations}
        vehicleCategories={vehicleCategories}
        gates={gates}
        paymentMethods={paymentMethods}
        canApproveException={canApproveException}
        canCollectPayment={canCollectPayment}
      />
    </DashboardShell>
  );
}
