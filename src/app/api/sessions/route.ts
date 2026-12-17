import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { getUserScopeContext } from "@/lib/scope";
import { canViewAllParkingSessions, isCustomerOnly } from "@/lib/rbac";

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    const isCustomer = isCustomerOnly(user.roles);
    const canViewAll = canViewAllParkingSessions(user.roles);

    if (!isCustomer && !canViewAll) {
      throw new AuthorizationError(
        "Forbidden: parking sessions are restricted to Cashier, Parking Manager, Admin, or the owning Customer",
        403
      );
    }

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const status = searchParams.get("status")?.trim() || "";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || 20)));

    let ownershipFilter: Record<string, unknown> = {};
    if (isCustomer) {
      const customer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!customer) {
        return NextResponse.json({ items: [], total: 0, page, pageSize });
      }
      ownershipFilter = { vehicle: { customerId: customer.id } };
    }

    const scope = isCustomer ? { locationIds: null } : await getUserScopeContext(user);

    const where = {
      ...ownershipFilter,
      ...(scope.locationIds
        ? { slot: { zone: { floor: { locationId: { in: scope.locationIds } } } } }
        : {}),
      ...(status ? { status: status as never } : {}),
      ...(q
        ? {
            OR: [
              { sessionCode: { contains: q, mode: "insensitive" as const } },
              { ticket: { ticketCode: { contains: q, mode: "insensitive" as const } } },
              { vehicle: { registrationNumber: { contains: q.toUpperCase(), mode: "insensitive" as const } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.parkingSession.findMany({
        where,
        include: {
          vehicle: { include: { category: true, customer: true } },
          slot: { include: { zone: { include: { floor: { include: { location: true } } } } } },
          ticket: true,
          bill: { include: { payments: { include: { paymentMethod: true, receipt: true } } } },
        },
        orderBy: { entryTime: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.parkingSession.count({ where }),
    ]);

    return NextResponse.json({ items, total, page, pageSize });
  } catch (err) {
    return handleApiError(err);
  }
}
