import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";

const createRateSchema = z.object({
  locationId: z.string().uuid(),
  vehicleCategoryId: z.string().uuid(),
  name: z.string().min(3),
  graceMinutes: z.number().int().min(0).max(120),
  hourlyRate: z.number().min(0),
  dailyMaxRate: z.number().min(0),
  lostTicketFee: z.number().min(0),
  taxPercent: z.number().min(0).max(50),
});

export async function GET() {
  try {
    const user = await requirePermission("M05_BILLING", "view");
    const scope = await getUserScopeContext(user);
    const rates = await prisma.ratePlan.findMany({
      where: scope.locationIds ? { locationId: { in: scope.locationIds } } : {},
      include: { location: true, vehicleCategory: true },
      orderBy: [{ isActive: "desc" }, { effectiveFrom: "desc" }],
    });
    return NextResponse.json({ items: rates });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M05_BILLING", "approve");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = createRateSchema.parse(body);

    assertLocationAccess(scope, data.locationId);

    const ratePlan = await prisma.$transaction(async (tx) => {
      await tx.ratePlan.updateMany({
        where: {
          locationId: data.locationId,
          vehicleCategoryId: data.vehicleCategoryId,
          isActive: true,
        },
        data: { isActive: false },
      });

      return tx.ratePlan.create({
        data: {
          ...data,
          isActive: true,
        },
        include: { location: true, vehicleCategory: true },
      });
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "RATE_PLAN_CREATED",
      module: "M05_BILLING",
      entityType: "RatePlan",
      entityId: ratePlan.id,
      details: { name: ratePlan.name, hourlyRate: data.hourlyRate },
    });

    return NextResponse.json({ ratePlan }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
