import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";
import { isGlobalSuperAdmin } from "@/lib/rbac";

const toggleUserSchema = z.object({
  userId: z.string().uuid(),
  isActive: z.boolean(),
});

export async function GET(request: Request) {
  try {
    const user = await requirePermission("M10_ADMIN", "access_audit");
    const scope = await getUserScopeContext(user);
    const { searchParams } = new URL(request.url);
    const moduleFilter = searchParams.get("module") || "";

    const auditWhere = {
      ...(moduleFilter ? { module: moduleFilter } : {}),
      ...(scope.locationIds ? { locationId: { in: scope.locationIds } } : {}),
    };

    const userWhere = scope.locationIds
      ? {
          staffProfile: { locationId: { in: scope.locationIds } },
          userRoles: { none: { role: { code: "SUPER_ADMIN" as const } } },
        }
      : {};

    const deviceWhere = scope.locationIds
      ? { gate: { locationId: { in: scope.locationIds } } }
      : {};

    const [auditLogs, users, configs, backupLogs, devices] = await Promise.all([
      prisma.auditLog.findMany({
        where: auditWhere,
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.user.findMany({
        where: userWhere,
        select: {
          id: true,
          name: true,
          email: true,
          isActive: true,
          lastLoginAt: true,
          userRoles: { include: { role: true } },
        },
        orderBy: { createdAt: "desc" },
      }),
      isGlobalSuperAdmin(user.roles) ? prisma.systemConfig.findMany({ orderBy: { key: "asc" } }) : Promise.resolve([]),
      isGlobalSuperAdmin(user.roles) ? prisma.backupLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 }) : Promise.resolve([]),
      prisma.device.findMany({ where: deviceWhere, include: { gate: true }, orderBy: { deviceCode: "asc" } }),
    ]);

    // Facility-specific Administrative Alerts are ONLY computed for facility-scoped Admins
    // (never for Global Super Admin, and strictly constrained to the Admin's assigned facility IDs).
    const alerts: { severity: "warning" | "info"; locationId: string; locationCode: string; message: string }[] = [];
    const isFacilityLevelAdmin =
      !isGlobalSuperAdmin(user.roles) &&
      (user.roles.includes("ADMIN") || user.roles.includes("AREA_SUPER_ADMIN")) &&
      scope.locationIds !== null &&
      scope.locationIds.length > 0;

    if (isFacilityLevelAdmin && scope.locationIds) {
      const [assignedLocs, faultyByLoc, pendingRefunds, openHighComplaints] = await Promise.all([
        prisma.parkingLocation.findMany({
          where: { id: { in: scope.locationIds } },
          select: { id: true, code: true, name: true, isActive: true },
        }),
        prisma.asset.findMany({
          where: {
            locationId: { in: scope.locationIds },
            status: { in: ["FAULTY", "UNDER_MAINTENANCE"] },
          },
          select: { id: true, locationId: true, assetCode: true, name: true },
        }),
        prisma.refund.findMany({
          where: {
            status: "REQUESTED",
            payment: {
              bill: {
                session: {
                  slot: { zone: { floor: { locationId: { in: scope.locationIds } } } },
                },
              },
            },
          },
          select: {
            id: true,
            payment: {
              select: {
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
            },
          },
        }),
        prisma.complaint.findMany({
          where: {
            locationId: { in: scope.locationIds },
            status: { in: ["OPEN", "ESCALATED"] },
            priority: { in: ["HIGH", "CRITICAL"] },
          },
          select: { id: true, locationId: true, caseNumber: true },
        }),
      ]);

      const locMap = Object.fromEntries(assignedLocs.map((l) => [l.id, l]));

      for (const loc of assignedLocs) {
        const locFaults = faultyByLoc.filter((a) => a.locationId === loc.id);
        if (locFaults.length > 0) {
          alerts.push({
            severity: "warning",
            locationId: loc.id,
            locationCode: loc.code,
            message: `[${loc.code}] ${locFaults.length} equipment asset(s) currently faulty or under maintenance.`,
          });
        }
        const locRefunds = pendingRefunds.filter(
          (r) => r.payment.bill.session.slot.zone.floor.locationId === loc.id
        );
        if (locRefunds.length > 0) {
          alerts.push({
            severity: "info",
            locationId: loc.id,
            locationCode: loc.code,
            message: `[${loc.code}] ${locRefunds.length} refund request(s) awaiting maker-checker approval.`,
          });
        }
        const locComplaints = openHighComplaints.filter((c) => c.locationId === loc.id);
        if (locComplaints.length > 0) {
          alerts.push({
            severity: "warning",
            locationId: loc.id,
            locationCode: loc.code,
            message: `[${loc.code}] ${locComplaints.length} high/critical priority complaint(s) require attention.`,
          });
        }
        if (!loc.isActive && locMap[loc.id]) {
          alerts.push({
            severity: "warning",
            locationId: loc.id,
            locationCode: loc.code,
            message: `[${loc.code}] Facility ${loc.name} is currently marked inactive.`,
          });
        }
      }
    }

    return NextResponse.json({ auditLogs, users, configs, backupLogs, devices, alerts });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("M10_ADMIN", "manage_users");
    const scope = await getUserScopeContext(admin);
    const body = await request.json();
    const data = toggleUserSchema.parse(body);

    const target = await prisma.user.findUnique({
      where: { id: data.userId },
      include: {
        userRoles: { include: { role: true } },
        staffProfile: true,
      },
    });
    if (!target) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const targetRoles = target.userRoles.map((ur) => ur.role.code);
    if (!isGlobalSuperAdmin(admin.roles)) {
      if (targetRoles.includes("SUPER_ADMIN") || targetRoles.includes("AREA_SUPER_ADMIN")) {
        throw new AuthorizationError("Forbidden: cannot modify Global or Area Super Admin accounts", 403);
      }
      if (target.staffProfile?.locationId) {
        assertLocationAccess(scope, target.staffProfile.locationId);
      } else {
        throw new AuthorizationError("Forbidden: target user is outside your assigned location scope", 403);
      }
    } else if (!data.isActive && targetRoles.includes("SUPER_ADMIN")) {
      const activeGlobalCount = await prisma.user.count({
        where: { isActive: true, userRoles: { some: { role: { code: "SUPER_ADMIN" } } } },
      });
      if (activeGlobalCount <= 1) {
        return NextResponse.json(
          { error: "Cannot deactivate the last active Global Super Admin" },
          { status: 400 }
        );
      }
    }

    const updated = await prisma.user.update({
      where: { id: data.userId },
      data: { isActive: data.isActive },
      select: { id: true, email: true, isActive: true },
    });

    await recordAuditLog({
      actorId: admin.id,
      actorEmail: admin.email,
      locationId: target.staffProfile?.locationId ?? null,
      action: data.isActive ? "USER_ACTIVATED" : "USER_DEACTIVATED",
      module: "M10_ADMIN",
      entityType: "User",
      entityId: updated.id,
      details: { targetEmail: updated.email, isActive: data.isActive },
    });

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
