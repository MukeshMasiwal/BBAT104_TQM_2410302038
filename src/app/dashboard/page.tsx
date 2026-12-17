import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";
import {
  canViewAllParkingSessions,
  hasPermission,
  isCustomerOnly,
  isGlobalSuperAdmin,
  ROLE_LABELS,
} from "@/lib/rbac";
import { getUserScopeContext } from "@/lib/scope";
import {
  CarFront,
  ParkingSquare,
  ReceiptIndianRupee,
  AlertTriangle,
  QrCode,
  CalendarClock,
} from "lucide-react";

export default async function DashboardOverviewPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const isCustomer = isCustomerOnly(user.roles);
  const canSeeAllSessions = canViewAllParkingSessions(user.roles);
  const showEntryExit = hasPermission(user.roles, "M03_ENTRY_EXIT", "view");

  // Customer-specific overview: strictly scoped to customer's own data, NO internal incidents/faults
  if (isCustomer) {
    const customer = await prisma.customer.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });

    const [myVehiclesCount, myActiveSessionsCount, myActiveReservationsCount, myRecentSessions] =
      customer
        ? await Promise.all([
            prisma.vehicle.count({ where: { customerId: customer.id } }),
            prisma.parkingSession.count({
              where: {
                vehicle: { customerId: customer.id },
                status: { in: ["ACTIVE", "PAYMENT_PENDING", "PAID"] },
              },
            }),
            prisma.reservation.count({
              where: {
                customerId: customer.id,
                status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] },
              },
            }),
            prisma.parkingSession.findMany({
              where: { vehicle: { customerId: customer.id } },
              include: {
                vehicle: { include: { category: true } },
                slot: true,
                ticket: true,
              },
              orderBy: { entryTime: "desc" },
              take: 8,
            }),
          ])
        : [0, 0, 0, []];

    return (
      <DashboardShell
        user={user}
        title={`Welcome, ${user.name} (${user.roles.map((r) => ROLE_LABELS[r]).join(", ")})`}
      >
        <div className="space-y-6">
          {/* Customer KPI Summary Cards (Zero Internal Operational Faults/Incidents) */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="flex items-center justify-between pt-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">My Registered Vehicles</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{myVehiclesCount}</p>
                  <p className="text-xs text-slate-500 mt-1">Linked to your account</p>
                </div>
                <div className="rounded-lg bg-emerald-50 p-2.5 text-emerald-600">
                  <CarFront className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between pt-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">My Active Parking Sessions</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{myActiveSessionsCount}</p>
                  <p className="text-xs text-slate-500 mt-1">Currently parked</p>
                </div>
                <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
                  <ParkingSquare className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex items-center justify-between pt-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">My Upcoming Reservations</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{myActiveReservationsCount}</p>
                  <p className="text-xs text-slate-500 mt-1">Confirmed bookings</p>
                </div>
                <div className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
                  <CalendarClock className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Customer's Own Recent Parking Sessions */}
          <Card>
            <CardHeader>
              <CardTitle>My Recent Parking Sessions</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Session</th>
                      <th className="px-4 py-2.5 font-medium">Vehicle</th>
                      <th className="px-4 py-2.5 font-medium">Category</th>
                      <th className="px-4 py-2.5 font-medium">Slot</th>
                      <th className="px-4 py-2.5 font-medium">Ticket</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {myRecentSessions.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{s.sessionCode}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{s.vehicle.registrationNumber}</td>
                        <td className="px-4 py-2.5 text-slate-600">{s.vehicle.category.name}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{s.slot.slotNumber}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{s.ticket?.ticketCode ?? "-"}</td>
                        <td className="px-4 py-2.5">
                          <Badge
                            variant={
                              s.status === "ACTIVE"
                                ? "info"
                                : s.status === "PAID" || s.status === "CLOSED"
                                  ? "success"
                                  : "warning"
                            }
                          >
                            {s.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                    {myRecentSessions.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                          You have no parking sessions recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      </DashboardShell>
    );
  }

  // Staff & Administrative Overview
  const scope = await getUserScopeContext(user);
  const slotFilter = scope.locationIds ? { zone: { floor: { locationId: { in: scope.locationIds } } } } : {};
  const sessionFilter = scope.locationIds ? { slot: { zone: { floor: { locationId: { in: scope.locationIds } } } } } : {};
  const paymentFilter = scope.locationIds ? { bill: { session: sessionFilter } } : {};
  const assetFilter = scope.locationIds ? { locationId: { in: scope.locationIds } } : {};

  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);

  const [
    slotCounts,
    activeSessions,
    todayEntries,
    todayRevenue,
    openComplaints,
    faultyAssets,
    pendingRefunds,
    recentSessions,
  ] = await Promise.all([
    prisma.parkingSlot.groupBy({ by: ["status"], where: slotFilter, _count: { id: true } }),
    prisma.parkingSession.count({ where: { ...sessionFilter, status: { in: ["ACTIVE", "PAYMENT_PENDING", "PAID"] } } }),
    prisma.parkingSession.count({ where: { ...sessionFilter, entryTime: { gte: startOfToday } } }),
    prisma.payment.aggregate({
      where: { ...paymentFilter, status: "SUCCESS", createdAt: { gte: startOfToday } },
      _sum: { amount: true },
    }),
    prisma.complaint.count({ where: { ...assetFilter, status: { in: ["OPEN", "ASSIGNED", "IN_PROGRESS", "ESCALATED"] } } }),
    prisma.asset.count({ where: { ...assetFilter, status: { in: ["FAULTY", "UNDER_MAINTENANCE"] } } }),
    prisma.refund.count({ where: { ...(scope.locationIds ? { payment: paymentFilter } : {}), status: "REQUESTED" } }),
    canSeeAllSessions
      ? prisma.parkingSession.findMany({
          where: sessionFilter,
          include: {
            vehicle: { include: { category: true } },
            slot: true,
            ticket: true,
          },
          orderBy: { entryTime: "desc" },
          take: 8,
        })
      : Promise.resolve([]),
  ]);

  const counts = Object.fromEntries(slotCounts.map((s) => [s.status, s._count.id]));
  const totalSlots = Object.values(counts).reduce((a, b) => a + b, 0);
  const availableSlots = counts.AVAILABLE ?? 0;
  const occupiedSlots = counts.OCCUPIED ?? 0;
  const blockedSlots = (counts.BLOCKED ?? 0) + (counts.MAINTENANCE ?? 0) + (counts.EMERGENCY_LOCKED ?? 0);

  const showFinance =
    hasPermission(user.roles, "M05_BILLING", "view") ||
    hasPermission(user.roles, "M08_REPORTS", "access_reports") ||
    isGlobalSuperAdmin(user.roles);

  return (
    <DashboardShell
      user={user}
      title={`Welcome, ${user.name} (${user.roles.map((r) => ROLE_LABELS[r]).join(", ")})`}
    >
      <div className="space-y-6">
        {/* KPI Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="flex items-center justify-between pt-5">
              <div>
                <p className="text-xs font-medium text-slate-500">Available / Total Slots</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {availableSlots} <span className="text-sm font-normal text-slate-400">/ {totalSlots}</span>
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {occupiedSlots} occupied · {blockedSlots} blocked
                </p>
              </div>
              <div className="rounded-lg bg-emerald-50 p-2.5 text-emerald-600">
                <ParkingSquare className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex items-center justify-between pt-5">
              <div>
                <p className="text-xs font-medium text-slate-500">Active Parking Sessions</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">{activeSessions}</p>
                <p className="text-xs text-slate-500 mt-1">{todayEntries} entries today</p>
              </div>
              <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
                <CarFront className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>

          {showFinance ? (
            <Card>
              <CardContent className="flex items-center justify-between pt-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">Today&apos;s Revenue</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">
                    {formatCurrency(Number(todayRevenue._sum.amount ?? 0))}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">{pendingRefunds} pending refunds</p>
                </div>
                <div className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
                  <ReceiptIndianRupee className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="flex items-center justify-between pt-5">
                <div>
                  <p className="text-xs font-medium text-slate-500">Today&apos;s Entries</p>
                  <p className="text-2xl font-bold text-slate-900 mt-1">{todayEntries}</p>
                  <p className="text-xs text-slate-500 mt-1">Live gate activity</p>
                </div>
                <div className="rounded-lg bg-indigo-50 p-2.5 text-indigo-600">
                  <QrCode className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="flex items-center justify-between pt-5">
              <div>
                <p className="text-xs font-medium text-slate-500">Open Incidents &amp; Faults</p>
                <p className="text-2xl font-bold text-slate-900 mt-1">
                  {openComplaints + faultyAssets}
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {openComplaints} complaints · {faultyAssets} faulty assets
                </p>
              </div>
              <div className="rounded-lg bg-amber-50 p-2.5 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Recent Parking Sessions Table: Visible only to Cashier, Parking Manager, and Admin */}
        {canSeeAllSessions && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Recent Parking Sessions</CardTitle>
              {showEntryExit && (
                <Link href="/dashboard/entry-exit" className="text-xs font-medium text-blue-600 hover:underline">
                  Open Gate Console →
                </Link>
              )}
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5 font-medium">Session</th>
                      <th className="px-4 py-2.5 font-medium">Vehicle</th>
                      <th className="px-4 py-2.5 font-medium">Category</th>
                      <th className="px-4 py-2.5 font-medium">Slot</th>
                      <th className="px-4 py-2.5 font-medium">Ticket</th>
                      <th className="px-4 py-2.5 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {recentSessions.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50">
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{s.sessionCode}</td>
                        <td className="px-4 py-2.5 font-medium text-slate-900">{s.vehicle.registrationNumber}</td>
                        <td className="px-4 py-2.5 text-slate-600">{s.vehicle.category.name}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-700">{s.slot.slotNumber}</td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{s.ticket?.ticketCode ?? "-"}</td>
                        <td className="px-4 py-2.5">
                          <Badge
                            variant={
                              s.status === "ACTIVE"
                                ? "info"
                                : s.status === "PAID" || s.status === "CLOSED"
                                  ? "success"
                                  : "warning"
                            }
                          >
                            {s.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                    {recentSessions.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                          No parking sessions recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </DashboardShell>
  );
}
