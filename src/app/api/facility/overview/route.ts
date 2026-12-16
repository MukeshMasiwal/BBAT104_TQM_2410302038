import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";

export async function GET() {
  try {
    await requirePermission("M02_FACILITY", "view");

    const [locations, vehicleCategories, slotCategories, gates] = await Promise.all([
      prisma.parkingLocation.findMany({
        where: { isActive: true },
        include: {
          floors: {
            orderBy: { sortOrder: "asc" },
            include: {
              zones: {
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
      prisma.gate.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
    ]);

    return NextResponse.json({ locations, vehicleCategories, slotCategories, gates });
  } catch (err) {
    return handleApiError(err);
  }
}
