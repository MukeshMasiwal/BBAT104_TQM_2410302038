import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { collectPayment } from "@/lib/parking-service";
import { prisma } from "@/lib/prisma";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";
import { isCustomerOnly } from "@/lib/rbac";

const paySchema = z.object({
  billId: z.string().uuid(),
  paymentMethodCode: z.string().min(2),
  amount: z.number().positive("Payment amount must be positive"),
  idempotencyKey: z.string().min(8, "Idempotency key is required"),
});

export async function GET(request: Request) {
  try {
    const user = await requirePermission("M05_BILLING", "view");
    const isCustomer = isCustomerOnly(user.roles);
    const scope = isCustomer ? { locationIds: null } : await getUserScopeContext(user);
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || 20)));

    let ownerFilter: Record<string, unknown> = {};
    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!ownCustomer) {
        const methods = await prisma.paymentMethod.findMany({ where: { isActive: true } });
        return NextResponse.json({ items: [], total: 0, page, pageSize, methods });
      }
      ownerFilter = { bill: { session: { vehicle: { customerId: ownCustomer.id } } } };
    }

    const where = isCustomer
      ? ownerFilter
      : scope.locationIds
        ? { bill: { session: { slot: { zone: { floor: { locationId: { in: scope.locationIds } } } } } } }
        : {};

    const [items, total, methods] = await Promise.all([
      prisma.payment.findMany({
        where,
        include: {
          bill: { include: { session: { include: { vehicle: true } } } },
          paymentMethod: true,
          receipt: true,
          cashier: { select: { name: true, email: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.payment.count({ where }),
      prisma.paymentMethod.findMany({ where: { isActive: true } }),
    ]);

    return NextResponse.json({ items, total, page, pageSize, methods });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M05_BILLING", "create");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = paySchema.parse(body);

    const billLoc = await prisma.bill.findUnique({
      where: { id: data.billId },
      select: { session: { select: { slot: { select: { zone: { select: { floor: { select: { locationId: true } } } } } } } } },
    });
    if (billLoc) {
      assertLocationAccess(scope, billLoc.session.slot.zone.floor.locationId);
    }

    const result = await collectPayment({
      ...data,
      actorId: user.id,
      actorEmail: user.email,
    });

    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
