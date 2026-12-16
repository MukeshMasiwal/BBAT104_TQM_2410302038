import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";

const createPermitSchema = z.object({
  permitTypeId: z.string().uuid(),
  customerId: z.string().uuid(),
  vehicleId: z.string().uuid(),
  locationId: z.string().uuid(),
});

export async function GET() {
  try {
    const user = await requirePermission("M04_RESERVATIONS", "view");
    const scope = await getUserScopeContext(user);
    const locFilter = scope.locationIds ? { locationId: { in: scope.locationIds } } : {};

    const [items, permitTypes] = await Promise.all([
      prisma.permit.findMany({
        where: locFilter,
        include: {
          permitType: true,
          customer: true,
          vehicle: { include: { category: true } },
          location: true,
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.permitType.findMany({ orderBy: { durationDays: "asc" } }),
    ]);
    return NextResponse.json({ items, permitTypes });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M04_RESERVATIONS", "create");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = createPermitSchema.parse(body);

    assertLocationAccess(scope, data.locationId);

    const permitType = await prisma.permitType.findUnique({ where: { id: data.permitTypeId } });
    if (!permitType) {
      return NextResponse.json({ error: "Permit type not found" }, { status: 404 });
    }

    const validFrom = new Date();
    const validTo = new Date(validFrom.getTime() + permitType.durationDays * 86400000);

    const permit = await prisma.permit.create({
      data: {
        permitNumber: generateCode("PRM"),
        permitTypeId: data.permitTypeId,
        customerId: data.customerId,
        vehicleId: data.vehicleId,
        locationId: data.locationId,
        validFrom,
        validTo,
        status: "ACTIVE",
      },
      include: { permitType: true, customer: true, vehicle: true, location: true },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "PERMIT_ISSUED",
      module: "M04_RESERVATIONS",
      entityType: "Permit",
      entityId: permit.id,
      details: { permitNumber: permit.permitNumber, validTo },
    });

    return NextResponse.json({ permit }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
