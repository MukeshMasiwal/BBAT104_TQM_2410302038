import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";

export async function GET(request: Request) {
  try {
    const user = await requirePermission("M08_REPORTS", "access_reports");
    const scope = await getUserScopeContext(user);
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format");
    const locationId = searchParams.get("locationId");

    if (locationId) {
      assertLocationAccess(scope, locationId);
    }

    const targetLocIds = locationId ? [locationId] : scope.locationIds;
    const slotFilter = targetLocIds ? { zone: { floor: { locationId: { in: targetLocIds } } } } : {};
    const sessionFilter = targetLocIds ? { slot: { zone: { floor: { locationId: { in: targetLocIds } } } } } : {};
    const paymentScopeFilter = targetLocIds ? { bill: { session: sessionFilter } } : {};

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    startOfMonth.setHours(0, 0, 0, 0);

    const [
      slotCounts,
      activeSessionsCount,
      todayEntries,
      todayExits,
      todayRevenueAgg,
      monthRevenueAgg,
      cashTodayAgg,
      digitalTodayAgg,
      pendingBillsCount,
      pendingRefundsCount,
      vehicleCategoryStats,
      recentPayments,
      reservationStats,
    ] = await Promise.all([
      prisma.parkingSlot.groupBy({ by: ["status"], where: slotFilter, _count: { id: true } }),
      prisma.parkingSession.count({ where: { ...sessionFilter, status: { in: ["ACTIVE", "PAYMENT_PENDING", "PAID"] } } }),
      prisma.parkingSession.count({ where: { ...sessionFilter, entryTime: { gte: startOfToday } } }),
      prisma.parkingSession.count({ where: { ...sessionFilter, exitTime: { gte: startOfToday } } }),
      prisma.payment.aggregate({
        where: { ...paymentScopeFilter, status: "SUCCESS", createdAt: { gte: startOfToday } },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: { ...paymentScopeFilter, status: "SUCCESS", createdAt: { gte: startOfMonth } },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: {
          ...paymentScopeFilter,
          status: "SUCCESS",
          createdAt: { gte: startOfToday },
          paymentMethod: { code: "CASH" },
        },
        _sum: { amount: true },
      }),
      prisma.payment.aggregate({
        where: {
          ...paymentScopeFilter,
          status: "SUCCESS",
          createdAt: { gte: startOfToday },
          paymentMethod: { isDigital: true },
        },
        _sum: { amount: true },
      }),
      prisma.bill.count({ where: { ... (targetLocIds ? { session: sessionFilter } : {}), status: { in: ["ISSUED", "PARTIALLY_PAID"] } } }),
      prisma.refund.count({ where: { ... (targetLocIds ? { payment: paymentScopeFilter } : {}), status: "REQUESTED" } }),
      prisma.vehicle.groupBy({ by: ["categoryId"], _count: { id: true } }),
      prisma.payment.findMany({
        where: { ...paymentScopeFilter, status: "SUCCESS" },
        include: {
          paymentMethod: true,
          bill: { include: { session: { include: { vehicle: true } } } },
        },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.reservation.groupBy({
        by: ["status"],
        where: targetLocIds ? { locationId: { in: targetLocIds } } : {},
        _count: { id: true },
      }),
    ]);

    const categories = await prisma.vehicleCategory.findMany();
    const catMap = Object.fromEntries(categories.map((c) => [c.id, c.name]));

    const slotsByStatus = Object.fromEntries(
      slotCounts.map((s) => [s.status, s._count.id])
    );
    const totalCapacity = Object.values(slotsByStatus).reduce((a, b) => a + b, 0);

    if (format === "csv") {
      const header = "PaymentRef,BillNumber,Vehicle,Method,Amount,TestMode,PaidAt\n";
      const rows = recentPayments
        .map(
          (p) =>
            `${p.paymentRef},${p.bill.billNumber},${p.bill.session.vehicle.registrationNumber},${p.paymentMethod.code},${p.amount},${p.isTestMode},${p.paidAt?.toISOString() ?? p.createdAt.toISOString()}`
        )
        .join("\n");
      return new NextResponse(header + rows, {
        headers: {
          "Content-Type": "text/csv",
          "Content-Disposition": `attachment; filename="parking-revenue-report.csv"`,
        },
      });
    }

    return NextResponse.json({
      capacity: {
        total: totalCapacity,
        available: slotsByStatus.AVAILABLE ?? 0,
        occupied: slotsByStatus.OCCUPIED ?? 0,
        reserved: slotsByStatus.RESERVED ?? 0,
        blocked: (slotsByStatus.BLOCKED ?? 0) + (slotsByStatus.MAINTENANCE ?? 0) + (slotsByStatus.EMERGENCY_LOCKED ?? 0),
      },
      operations: {
        activeSessions: activeSessionsCount,
        todayEntries,
        todayExits,
      },
      finance: {
        todayRevenue: Number(todayRevenueAgg._sum.amount ?? 0),
        monthRevenue: Number(monthRevenueAgg._sum.amount ?? 0),
        cashToday: Number(cashTodayAgg._sum.amount ?? 0),
        digitalToday: Number(digitalTodayAgg._sum.amount ?? 0),
        pendingBills: pendingBillsCount,
        pendingRefunds: pendingRefundsCount,
      },
      categoryDistribution: vehicleCategoryStats.map((v) => ({
        name: catMap[v.categoryId] || "Other",
        count: v._count.id,
      })),
      reservationStats: reservationStats.map((r) => ({
        status: r.status,
        count: r._count.id,
      })),
      recentPayments,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
