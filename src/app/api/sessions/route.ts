import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { getUserScopeContext } from "@/lib/scope";

export async function GET(request: Request) {
  try {
    const user = await requirePermission("M03_ENTRY_EXIT", "view");
    const scope = await getUserScopeContext(user);
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const status = searchParams.get("status")?.trim() || "";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || 20)));

    const where = {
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
          slot: { include: { zone: { include: { floor: true } } } },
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
