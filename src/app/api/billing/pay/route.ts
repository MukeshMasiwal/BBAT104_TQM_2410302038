import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { collectPayment } from "@/lib/parking-service";
import { prisma } from "@/lib/prisma";

const paySchema = z.object({
  billId: z.string().uuid(),
  paymentMethodCode: z.string().min(2),
  amount: z.number().positive("Payment amount must be positive"),
  idempotencyKey: z.string().min(8, "Idempotency key is required"),
});

export async function GET(request: Request) {
  try {
    await requirePermission("M05_BILLING", "view");
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || 20)));

    const [items, total, methods] = await Promise.all([
      prisma.payment.findMany({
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
      prisma.payment.count(),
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
    const body = await request.json();
    const data = paySchema.parse(body);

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
