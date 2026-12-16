import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { getUserScopeContext } from "@/lib/scope";

export async function GET() {
  try {
    const user = await requirePermission("M02_FACILITY", "view");
    const scope = await getUserScopeContext(user);

    const locFilter = scope.locationIds ? { id: { in: scope.locationIds } } : {};
    const zoneFilter = scope.zoneIds ? { id: { in: scope.zoneIds } } : {};
    const gateFilter = scope.locationIds ? { locationId: { in: scope.locationIds } } : {};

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

    return NextResponse.json({ locations, vehicleCategories, slotCategories, gates });
  } catch (err) {
    return handleApiError(err);
  }
}
