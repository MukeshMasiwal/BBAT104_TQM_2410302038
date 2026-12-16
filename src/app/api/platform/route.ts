import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireGlobalSuperAdmin } from "@/lib/scope";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";

const createLocationSchema = z.object({
  kind: z.literal("LOCATION"),
  code: z.string().min(2).max(20),
  name: z.string().min(3).max(100),
  address: z.string().min(5),
  operatingHours: z.string().default("24/7"),
  totalCapacity: z.number().int().min(1),
});

const createZoneSchema = z.object({
  kind: z.literal("ZONE"),
  floorId: z.string().uuid(),
  code: z.string().min(2).max(20),
  name: z.string().min(2).max(80),
  isEmergency: z.boolean().optional(),
});

const updateConfigSchema = z.object({
  kind: z.literal("CONFIG"),
  key: z.string().min(2),
  value: z.string().min(1),
  description: z.string().optional(),
});

const platformPostSchema = z.discriminatedUnion("kind", [
  createLocationSchema,
  createZoneSchema,
  updateConfigSchema,
]);

export async function GET() {
  try {
    await requireGlobalSuperAdmin();
    const dbStart = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Date.now() - dbStart;

    const [
      locations,
      totalZones,
      totalUsers,
      areaAdminsCount,
      globalAdminsCount,
      faultyAssets,
      pendingRefunds,
      configs,
      recentAudits,
      payments,
    ] = await Promise.all([
      prisma.parkingLocation.findMany({
        include: {
          floors: {
            orderBy: { sortOrder: "asc" },
            include: {
              zones: {
                include: {
                  slots: { select: { id: true, status: true } },
                },
              },
            },
          },
          staffMembers: { select: { id: true } },
        },
        orderBy: { name: "asc" },
      }),
      prisma.parkingZone.count(),
      prisma.user.count(),
      prisma.userRole.count({ where: { role: { code: "AREA_SUPER_ADMIN" } } }),
      prisma.userRole.count({ where: { role: { code: "SUPER_ADMIN" } } }),
      prisma.asset.count({ where: { status: { in: ["FAULTY", "UNDER_MAINTENANCE"] } } }),
      prisma.refund.count({ where: { status: "REQUESTED" } }),
      prisma.systemConfig.findMany({ orderBy: { key: "asc" } }),
      prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, take: 25 }),
      prisma.payment.findMany({
        where: { status: "SUCCESS" },
        select: {
          amount: true,
          bill: {
            select: {
              session: {
                select: {
                  slot: { select: { zone: { select: { floor: { select: { locationId: true } } } } } },
                },
              },
            },
          },
        },
      }),
    ]);

    const revenueByLocation: Record<string, number> = {};
    for (const p of payments) {
      const locId = p.bill?.session?.slot?.zone?.floor?.locationId;
      if (locId) {
        revenueByLocation[locId] = (revenueByLocation[locId] ?? 0) + Number(p.amount);
      }
    }

    let consolidatedSlots = 0;
    let consolidatedOccupied = 0;

    const areaPerformance = locations.map((loc) => {
      let totalSlots = 0;
      let occupiedSlots = 0;
      let zoneCount = 0;
      for (const f of loc.floors) {
        zoneCount += f.zones.length;
        for (const z of f.zones) {
          totalSlots += z.slots.length;
          occupiedSlots += z.slots.filter((s) => s.status === "OCCUPIED").length;
        }
      }
      consolidatedSlots += totalSlots;
      consolidatedOccupied += occupiedSlots;

      return {
        id: loc.id,
        code: loc.code,
        name: loc.name,
        isActive: loc.isActive,
        operatingHours: loc.operatingHours,
        zonesCount: zoneCount,
        totalSlots,
        occupiedSlots,
        occupancyRate: totalSlots > 0 ? Math.round((occupiedSlots / totalSlots) * 100) : 0,
        revenue: revenueByLocation[loc.id] ?? 0,
        staffCount: loc.staffMembers.length,
      };
    });

    const consolidatedRevenue = Object.values(revenueByLocation).reduce((a, b) => a + b, 0);

    const alerts: { severity: "warning" | "info"; message: string }[] = [];
    if (faultyAssets > 0) {
      alerts.push({ severity: "warning", message: `${faultyAssets} equipment asset(s) currently faulty or under maintenance.` });
    }
    if (pendingRefunds > 0) {
      alerts.push({ severity: "info", message: `${pendingRefunds} refund request(s) awaiting maker-checker approval.` });
    }
    const inactiveLocs = locations.filter((l) => !l.isActive).length;
    if (inactiveLocs > 0) {
      alerts.push({ severity: "warning", message: `${inactiveLocs} parking location(s) currently inactive.` });
    }

    return NextResponse.json({
      summary: {
        totalLocations: locations.length,
        activeLocations: locations.length - inactiveLocs,
        inactiveLocations: inactiveLocs,
        totalZones,
        totalUsers,
        areaAdminsCount,
        globalAdminsCount,
        consolidatedSlots,
        consolidatedOccupied,
        consolidatedRevenue,
      },
      areaPerformance,
      locations,
      configs,
      health: { status: "ok", database: "connected", latencyMs: dbLatencyMs },
      recentAudits,
      alerts,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireGlobalSuperAdmin();
    const body = await request.json();
    const data = platformPostSchema.parse(body);

    if (data.kind === "LOCATION") {
      const created = await prisma.parkingLocation.create({
        data: {
          code: data.code.trim().toUpperCase(),
          name: data.name.trim(),
          address: data.address.trim(),
          operatingHours: data.operatingHours.trim(),
          totalCapacity: data.totalCapacity,
          floors: {
            create: {
              floorCode: "G",
              name: "Ground Floor",
              sortOrder: 1,
            },
          },
        },
        include: { floors: true },
      });

      await recordAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        locationId: created.id,
        action: "LOCATION_CREATED",
        module: "M10_ADMIN",
        entityType: "ParkingLocation",
        entityId: created.id,
        details: { code: created.code, name: created.name },
      });

      return NextResponse.json({ location: created }, { status: 201 });
    }

    if (data.kind === "ZONE") {
      const floor = await prisma.parkingFloor.findUnique({ where: { id: data.floorId } });
      const created = await prisma.parkingZone.create({
        data: {
          floorId: data.floorId,
          code: data.code.trim().toUpperCase(),
          name: data.name.trim(),
          isEmergency: data.isEmergency ?? false,
        },
      });

      await recordAuditLog({
        actorId: admin.id,
        actorEmail: admin.email,
        locationId: floor?.locationId ?? null,
        action: "ZONE_CREATED",
        module: "M10_ADMIN",
        entityType: "ParkingZone",
        entityId: created.id,
        details: { code: created.code, name: created.name },
      });

      return NextResponse.json({ zone: created }, { status: 201 });
    }

    const config = await prisma.systemConfig.upsert({
      where: { key: data.key.trim().toUpperCase() },
      update: { value: data.value, description: data.description },
      create: {
        key: data.key.trim().toUpperCase(),
        value: data.value,
        description: data.description,
      },
    });

    await recordAuditLog({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "GLOBAL_CONFIG_UPDATED",
      module: "M10_ADMIN",
      entityType: "SystemConfig",
      entityId: config.id,
      details: { key: config.key, value: config.value },
    });

    return NextResponse.json({ config });
  } catch (err) {
    return handleApiError(err);
  }
}
