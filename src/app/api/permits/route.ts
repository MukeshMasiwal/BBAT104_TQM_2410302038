import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";
import { isCustomerOnly } from "@/lib/rbac";

const createPermitSchema = z.object({
  permitTypeId: z.string().uuid(),
  customerId: z.string().uuid().optional(),
  vehicleId: z.string().uuid(),
  locationId: z.string().uuid(),
});

export async function GET() {
  try {
    const user = await requirePermission("M04_RESERVATIONS", "view");
    const isCustomer = isCustomerOnly(user.roles);
    const scope = isCustomer
      ? { level: "GLOBAL" as const, locationIds: null, zoneIds: null }
      : await getUserScopeContext(user);
    const locFilter = scope.locationIds ? { locationId: { in: scope.locationIds } } : {};

    let ownerFilter: Record<string, unknown> = {};
    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!ownCustomer) {
        const permitTypes = await prisma.permitType.findMany({ orderBy: { durationDays: "asc" } });
        return NextResponse.json({ items: [], permitTypes });
      }
      ownerFilter = { customerId: ownCustomer.id };
    }

    const [items, permitTypes] = await Promise.all([
      prisma.permit.findMany({
        where: { ...locFilter, ...ownerFilter },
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
    const isCustomer = isCustomerOnly(user.roles);
    const scope = isCustomer
      ? { level: "GLOBAL" as const, locationIds: null, zoneIds: null }
      : await getUserScopeContext(user);
    const body = await request.json();
    const data = createPermitSchema.parse(body);

    if (!isCustomer) {
      assertLocationAccess(scope, data.locationId);
    }

    const vehicle = await prisma.vehicle.findUnique({ where: { id: data.vehicleId } });
    if (!vehicle) {
      return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
    }

    let resolvedCustomerId: string;
    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!ownCustomer) {
        throw new AuthorizationError("Forbidden: customer profile is required", 403);
      }
      if (data.customerId && data.customerId !== ownCustomer.id) {
        throw new AuthorizationError("Forbidden: cannot issue a permit for another customer", 403);
      }
      if (!vehicle.customerId || vehicle.customerId !== ownCustomer.id) {
        throw new AuthorizationError(
          "Forbidden: you can only create parking permits for your own registered vehicles",
          403
        );
      }
      resolvedCustomerId = ownCustomer.id;
    } else {
      if (!data.customerId) {
        return NextResponse.json({ error: "Customer is required" }, { status: 400 });
      }
      resolvedCustomerId = data.customerId;
    }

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
        customerId: resolvedCustomerId,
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
      locationId: data.locationId,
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
