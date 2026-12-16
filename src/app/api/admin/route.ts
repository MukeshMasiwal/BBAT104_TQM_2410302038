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

    return NextResponse.json({ auditLogs, users, configs, backupLogs, devices });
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
