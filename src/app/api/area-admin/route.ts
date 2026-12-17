import { NextResponse } from "next/server";
import { z } from "zod";
import { RoleCode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, hashPassword, requireAuth } from "@/lib/auth";
import { isAreaSuperAdmin, isGlobalSuperAdmin } from "@/lib/rbac";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";
import { DomainError } from "@/lib/parking-service";

const ALLOWED_OPERATIONAL_ROLES: RoleCode[] = [
  "PARKING_MANAGER",
  "PARKING_SUPERVISOR",
  "VALET",
  "CASHIER",
  "PARKING_ATTENDANT",
  "RESERVATION_OFFICER",
  "MAINTENANCE_STAFF",
  "FINANCE_OFFICER",
  "AUDITOR",
];

const createScopedStaffSchema = z.object({
  kind: z.literal("STAFF"),
  locationId: z.string().uuid(),
  name: z.string().min(2),
  email: z.string().email(),
  password: z.string().min(6),
  roleCode: z.nativeEnum(RoleCode),
  department: z.string().min(2),
  designation: z.string().min(2),
});

const createScopedTariffSchema = z.object({
  kind: z.literal("TARIFF"),
  locationId: z.string().uuid(),
  vehicleCategoryId: z.string().uuid(),
  name: z.string().min(3),
  graceMinutes: z.number().int().min(0).max(120),
  hourlyRate: z.number().min(0),
  dailyMaxRate: z.number().min(0),
  lostTicketFee: z.number().min(0),
});

const areaPostSchema = z.discriminatedUnion("kind", [
  createScopedStaffSchema,
  createScopedTariffSchema,
]);

const areaPatchSchema = z.object({
  locationId: z.string().uuid(),
  operatingHours: z.string().min(2).optional(),
  totalCapacity: z.number().int().min(1).optional(),
});

export async function GET(request: Request) {
  try {
    const user = await requireAuth();
    if (!isAreaSuperAdmin(user.roles) && !isGlobalSuperAdmin(user.roles)) {
      throw new AuthorizationError("Forbidden: Area Super Admin access required", 403);
    }

    const scope = await getUserScopeContext(user);
    const { searchParams } = new URL(request.url);
    const requestedLocationId = searchParams.get("locationId");

    if (requestedLocationId) {
      assertLocationAccess(scope, requestedLocationId);
    }

    const locationWhere =
      requestedLocationId
        ? { id: requestedLocationId }
        : scope.locationIds === null
          ? {}
          : { id: { in: scope.locationIds } };

    const assignedLocations = await prisma.parkingLocation.findMany({
      where: scope.locationIds === null ? {} : { id: { in: scope.locationIds } },
      select: { id: true, code: true, name: true, operatingHours: true, totalCapacity: true, isActive: true },
      orderBy: { name: "asc" },
    });

    const targetLocIds = requestedLocationId
      ? [requestedLocationId]
      : scope.locationIds === null
        ? assignedLocations.map((l) => l.id)
        : scope.locationIds;

    const [
      locationsDetail,
      staff,
      rates,
      reservations,
      recentSessions,
      payments,
      auditLogs,
      vehicleCategories,
      faultyAssetsCount,
      pendingRefundsCount,
    ] = await Promise.all([
      prisma.parkingLocation.findMany({
        where: locationWhere,
        include: {
          floors: {
            orderBy: { sortOrder: "asc" },
            include: {
              zones: {
                where: scope.zoneIds ? { id: { in: scope.zoneIds } } : {},
                include: { slots: { select: { id: true, status: true, slotNumber: true } } },
              },
            },
          },
        },
      }),
      prisma.staff.findMany({
        where: { locationId: { in: targetLocIds } },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              isActive: true,
              userRoles: { include: { role: true } },
            },
          },
          location: { select: { id: true, name: true, code: true } },
        },
        orderBy: { joinedAt: "desc" },
      }),
      prisma.ratePlan.findMany({
        where: { locationId: { in: targetLocIds }, isActive: true },
        include: { vehicleCategory: true, location: { select: { name: true, code: true } } },
        orderBy: { effectiveFrom: "desc" },
      }),
      prisma.reservation.findMany({
        where: { locationId: { in: targetLocIds } },
        include: { customer: true, vehicle: true, location: true },
        orderBy: { startTime: "desc" },
        take: 25,
      }),
      prisma.parkingSession.findMany({
        where: { slot: { zone: { floor: { locationId: { in: targetLocIds } } } } },
        include: { vehicle: true, slot: true, ticket: true },
        orderBy: { entryTime: "desc" },
        take: 20,
      }),
      prisma.payment.aggregate({
        where: {
          status: "SUCCESS",
          bill: { session: { slot: { zone: { floor: { locationId: { in: targetLocIds } } } } } },
        },
        _sum: { amount: true },
      }),
      prisma.auditLog.findMany({
        where: { locationId: { in: targetLocIds } },
        orderBy: { createdAt: "desc" },
        take: 30,
      }),
      prisma.vehicleCategory.findMany({ where: { isActive: true } }),
      !isGlobalSuperAdmin(user.roles) && targetLocIds.length > 0
        ? prisma.asset.count({
            where: {
              locationId: { in: targetLocIds },
              status: { in: ["FAULTY", "UNDER_MAINTENANCE"] },
            },
          })
        : Promise.resolve(0),
      !isGlobalSuperAdmin(user.roles) && targetLocIds.length > 0
        ? prisma.refund.count({
            where: {
              status: "REQUESTED",
              payment: {
                bill: {
                  session: { slot: { zone: { floor: { locationId: { in: targetLocIds } } } } },
                },
              },
            },
          })
        : Promise.resolve(0),
    ]);

    let totalSlots = 0;
    let occupiedSlots = 0;
    let availableSlots = 0;
    for (const loc of locationsDetail) {
      for (const f of loc.floors) {
        for (const z of f.zones) {
          for (const s of z.slots) {
            totalSlots++;
            if (s.status === "OCCUPIED") occupiedSlots++;
            if (s.status === "AVAILABLE") availableSlots++;
          }
        }
      }
    }

    const alerts: { severity: "warning" | "info"; message: string }[] = [];
    if (!isGlobalSuperAdmin(user.roles)) {
      if (faultyAssetsCount > 0) {
        alerts.push({
          severity: "warning",
          message: `${faultyAssetsCount} equipment asset(s) in your assigned facility are faulty or under maintenance.`,
        });
      }
      if (pendingRefundsCount > 0) {
        alerts.push({
          severity: "info",
          message: `${pendingRefundsCount} refund request(s) in your assigned facility await maker-checker approval.`,
        });
      }
    }

    return NextResponse.json({
      scopeLevel: scope.level,
      assignedLocations,
      selectedLocationId: requestedLocationId || assignedLocations[0]?.id || null,
      metrics: {
        totalSlots,
        occupiedSlots,
        availableSlots,
        revenue: Number(payments._sum.amount ?? 0),
        staffCount: staff.length,
      },
      locationsDetail,
      staff,
      rates,
      reservations,
      recentSessions,
      auditLogs,
      vehicleCategories,
      alerts,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireAuth();
    if (!isAreaSuperAdmin(user.roles) && !isGlobalSuperAdmin(user.roles)) {
      throw new AuthorizationError("Forbidden: Area Super Admin access required", 403);
    }

    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = areaPostSchema.parse(body);

    // Server-side scope check: cannot mutate another area's location
    assertLocationAccess(scope, data.locationId);

    if (data.kind === "STAFF") {
      // Privilege escalation guard: Area Super Admin cannot create Global/Area Super Admins or Platform Admins
      if (!ALLOWED_OPERATIONAL_ROLES.includes(data.roleCode)) {
        throw new AuthorizationError(
          `Forbidden: Area Super Admin cannot assign privileged role ${data.roleCode}`,
          403
        );
      }

      const email = data.email.trim().toLowerCase();
      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        throw new DomainError("A user with this email already exists", "DUPLICATE_EMAIL", 409);
      }

      const role = await prisma.role.findUniqueOrThrow({ where: { code: data.roleCode } });
      const passwordHash = await hashPassword(data.password);

      const staff = await prisma.$transaction(async (tx) => {
        const createdUser = await tx.user.create({
          data: {
            name: data.name.trim(),
            email,
            passwordHash,
            isActive: true,
            userRoles: { create: { roleId: role.id } },
          },
        });

        await tx.adminScopeAssignment.create({
          data: {
            userId: createdUser.id,
            scope: "LOCATION",
            locationId: data.locationId,
            assignedBy: user.id,
          },
        });

        return tx.staff.create({
          data: {
            userId: createdUser.id,
            employeeCode: generateCode("EMP"),
            department: data.department.trim(),
            designation: data.designation.trim(),
            locationId: data.locationId,
          },
          include: { user: { select: { id: true, name: true, email: true } } },
        });
      });

      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        locationId: data.locationId,
        action: "SCOPED_STAFF_CREATED",
        module: "M06_STAFF",
        entityType: "Staff",
        entityId: staff.id,
        details: { email, role: data.roleCode, locationId: data.locationId },
      });

      return NextResponse.json({ staff }, { status: 201 });
    }

    // Local tariff update for assigned location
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
          locationId: data.locationId,
          vehicleCategoryId: data.vehicleCategoryId,
          name: data.name.trim(),
          graceMinutes: data.graceMinutes,
          hourlyRate: data.hourlyRate,
          dailyMaxRate: data.dailyMaxRate,
          lostTicketFee: data.lostTicketFee,
          taxPercent: 0,
          isActive: true,
        },
        include: { vehicleCategory: true },
      });
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      locationId: data.locationId,
      action: "LOCAL_TARIFF_UPDATED",
      module: "M05_BILLING",
      entityType: "RatePlan",
      entityId: ratePlan.id,
      details: { locationId: data.locationId, hourlyRate: data.hourlyRate, dailyMaxRate: data.dailyMaxRate },
    });

    return NextResponse.json({ ratePlan }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requireAuth();
    if (!isAreaSuperAdmin(user.roles) && !isGlobalSuperAdmin(user.roles)) {
      throw new AuthorizationError("Forbidden: Area Super Admin access required", 403);
    }

    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = areaPatchSchema.parse(body);

    assertLocationAccess(scope, data.locationId);

    const updated = await prisma.parkingLocation.update({
      where: { id: data.locationId },
      data: {
        operatingHours: data.operatingHours ?? undefined,
        totalCapacity: data.totalCapacity ?? undefined,
      },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      locationId: data.locationId,
      action: "LOCAL_LOCATION_SETTINGS_UPDATED",
      module: "M02_FACILITY",
      entityType: "ParkingLocation",
      entityId: updated.id,
      details: { operatingHours: data.operatingHours, totalCapacity: data.totalCapacity },
    });

    return NextResponse.json({ location: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
