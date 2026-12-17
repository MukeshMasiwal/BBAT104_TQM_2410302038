import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { getUserScopeContext } from "@/lib/scope";
import { isCustomerOnly } from "@/lib/rbac";

export async function GET() {
  try {
    const user = await requirePermission("M02_FACILITY", "view");
    const isCustomer = isCustomerOnly(user.roles);
    const scope = isCustomer ? { locationIds: null, zoneIds: null } : await getUserScopeContext(user);

    const locFilter = scope.locationIds ? { id: { in: scope.locationIds } } : {};
    const zoneFilter = scope.zoneIds ? { id: { in: scope.zoneIds } } : {};
    const gateFilter = scope.locationIds ? { locationId: { in: scope.locationIds } } : {};

    const ownCustomer = isCustomer
      ? await prisma.customer.findUnique({ where: { userId: user.id }, select: { id: true } })
      : null;

    const [locations, vehicleCategories, slotCategories, gates] = await Promise.all([
      prisma.parkingLocation.findMany({
        where: { isActive: true, ...locFilter },
        include: {
          floors: {
            orderBy: { sortOrder: "asc" },
            include: {
              zones: {
                where: zoneFilter,
                orderBy: { code: "asc" },
                include: {
                  slots: {
                    orderBy: { slotNumber: "asc" },
                    include: {
                      slotCategory: { include: { vehicleCategory: true } },
                      activeSession: { include: { vehicle: true } },
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.vehicleCategory.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
      prisma.slotCategory.findMany({ include: { vehicleCategory: true }, orderBy: { name: "asc" } }),
      prisma.gate.findMany({ where: { isActive: true, ...gateFilter }, orderBy: { code: "asc" } }),
    ]);

    // Never expose other customers' license plates on the live slot map to a Customer account
    const sanitizedLocations = isCustomer
      ? locations.map((loc) => ({
          ...loc,
          floors: loc.floors.map((floor) => ({
            ...floor,
            zones: floor.zones.map((zone) => ({
              ...zone,
              slots: zone.slots.map((slot) => ({
                ...slot,
                activeSession:
                  ownCustomer && slot.activeSession?.vehicle.customerId === ownCustomer.id
                    ? slot.activeSession
                    : null,
              })),
            })),
          })),
        }))
      : locations;

    return NextResponse.json({
      locations: sanitizedLocations,
      vehicleCategories,
      slotCategories,
      gates,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
