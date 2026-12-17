import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { isCustomerOnly } from "@/lib/rbac";

const createCustomerSchema = z.object({
  fullName: z.string().min(2, "Full name is required"),
  phone: z.string().min(7, "Valid phone number is required").max(20),
  email: z.string().email().optional().or(z.literal("")),
  address: z.string().optional(),
  isGuest: z.boolean().optional(),
});

export async function GET(request: Request) {
  try {
    const user = await requirePermission("M01_CUSTOMERS", "view");
    const isCustomer = isCustomerOnly(user.roles);
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || 20)));

    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        include: { vehicles: { include: { category: true } } },
      });
      return NextResponse.json({
        items: ownCustomer ? [ownCustomer] : [],
        total: ownCustomer ? 1 : 0,
        page: 1,
        pageSize,
      });
    }

    const where = q
      ? {
          OR: [
            { fullName: { contains: q, mode: "insensitive" as const } },
            { phone: { contains: q, mode: "insensitive" as const } },
            { email: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {};

    const [items, total] = await Promise.all([
      prisma.customer.findMany({
        where,
        include: { vehicles: { include: { category: true } } },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.customer.count({ where }),
    ]);

    return NextResponse.json({ items, total, page, pageSize });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M01_CUSTOMERS", "create");
    if (isCustomerOnly(user.roles)) {
      throw new AuthorizationError(
        "Forbidden: customers cannot create other customer records",
        403
      );
    }

    const body = await request.json();
    const data = createCustomerSchema.parse(body);

    const customer = await prisma.customer.create({
      data: {
        fullName: data.fullName.trim(),
        phone: data.phone.trim(),
        email: data.email ? data.email.trim().toLowerCase() : null,
        address: data.address?.trim() || null,
        isGuest: data.isGuest ?? false,
      },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "CUSTOMER_CREATED",
      module: "M01_CUSTOMERS",
      entityType: "Customer",
      entityId: customer.id,
      details: { fullName: customer.fullName, phone: customer.phone },
    });

    return NextResponse.json({ customer }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
