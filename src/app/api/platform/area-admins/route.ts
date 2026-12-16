import { NextResponse } from "next/server";
import { z } from "zod";
import { AccessScope } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { requireGlobalSuperAdmin } from "@/lib/scope";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";
import { DomainError } from "@/lib/parking-service";

const createAdminSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(6),
  roleCode: z.enum(["AREA_SUPER_ADMIN", "SUPER_ADMIN"]).default("AREA_SUPER_ADMIN"),
  locationIds: z.array(z.string().uuid()).optional().default([]),
  zoneIds: z.array(z.string().uuid()).optional().default([]),
});

const patchAdminSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("UPDATE_SCOPES"),
    userId: z.string().uuid(),
    locationIds: z.array(z.string().uuid()).default([]),
    zoneIds: z.array(z.string().uuid()).default([]),
  }),
  z.object({
    action: z.literal("TOGGLE_STATUS"),
    userId: z.string().uuid(),
    isActive: z.boolean(),
  }),
  z.object({
    action: z.literal("RESET_PASSWORD"),
    userId: z.string().uuid(),
    newPassword: z.string().min(6),
  }),
  z.object({
    action: z.literal("REVOKE_SESSIONS"),
    userId: z.string().uuid(),
  }),
  z.object({
    action: z.literal("TRANSFER_SCOPE"),
    fromUserId: z.string().uuid(),
    toUserId: z.string().uuid(),
  }),
]);

export async function GET() {
  try {
    await requireGlobalSuperAdmin();

    const admins = await prisma.user.findMany({
      where: {
        userRoles: {
          some: { role: { code: { in: ["AREA_SUPER_ADMIN", "SUPER_ADMIN"] } } },
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
        userRoles: { include: { role: true } },
        scopeAssignments: {
          where: { isActive: true },
          include: {
            location: { select: { id: true, code: true, name: true } },
            zone: { select: { id: true, code: true, name: true, floor: { select: { locationId: true } } } },
          },
        },
        loginSessions: {
          where: { revokedAt: null, expiresAt: { gt: new Date() } },
          select: { id: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ items: admins });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const globalAdmin = await requireGlobalSuperAdmin();
    const body = await request.json();
    const data = createAdminSchema.parse(body);

    const email = data.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new DomainError("A user with this email already exists", "DUPLICATE_EMAIL", 409);
    }

    const role = await prisma.role.upsert({
      where: { code: data.roleCode },
      update: {},
      create: {
        code: data.roleCode,
        name: data.roleCode === "SUPER_ADMIN" ? "Global Super Admin" : "Area Super Admin",
        description:
          data.roleCode === "SUPER_ADMIN"
            ? "Platform-wide Global Super Admin"
            : "Scoped Area Super Admin",
      },
    });

    const passwordHash = await hashPassword(data.password);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: data.name.trim(),
          email,
          phone: data.phone?.trim() || null,
          passwordHash,
          isActive: true,
          userRoles: { create: { roleId: role.id } },
          staffProfile: {
            create: {
              employeeCode: generateCode("ADM"),
              department: "Administration",
              designation: data.roleCode === "SUPER_ADMIN" ? "Global Super Admin" : "Area Super Admin",
              locationId: data.locationIds[0] ?? null,
            },
          },
        },
      });

      if (data.roleCode === "AREA_SUPER_ADMIN") {
        const scopes: {
          userId: string;
          scope: AccessScope;
          locationId?: string;
          zoneId?: string;
          assignedBy: string;
        }[] = [];

        for (const locId of data.locationIds) {
          scopes.push({ userId: user.id, scope: "LOCATION", locationId: locId, assignedBy: globalAdmin.id });
        }
        for (const zId of data.zoneIds) {
          scopes.push({ userId: user.id, scope: "AREA", zoneId: zId, assignedBy: globalAdmin.id });
        }

        if (scopes.length > 0) {
          await tx.adminScopeAssignment.createMany({ data: scopes });
        }
      }

      return user;
    });

    await recordAuditLog({
      actorId: globalAdmin.id,
      actorEmail: globalAdmin.email,
      action: `${data.roleCode}_CREATED`,
      module: "M10_ADMIN",
      entityType: "User",
      entityId: created.id,
      details: {
        email: created.email,
        role: data.roleCode,
        locationIds: data.locationIds,
        zoneIds: data.zoneIds,
      },
    });

    return NextResponse.json({ user: { id: created.id, email: created.email, name: created.name } }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const globalAdmin = await requireGlobalSuperAdmin();
    const body = await request.json();
    const data = patchAdminSchema.parse(body);

    if (data.action === "UPDATE_SCOPES") {
      await prisma.$transaction(async (tx) => {
        await tx.adminScopeAssignment.deleteMany({ where: { userId: data.userId } });

        const rows: {
          userId: string;
          scope: AccessScope;
          locationId?: string;
          zoneId?: string;
          assignedBy: string;
        }[] = [];

        for (const locId of data.locationIds) {
          rows.push({ userId: data.userId, scope: "LOCATION", locationId: locId, assignedBy: globalAdmin.id });
        }
        for (const zId of data.zoneIds) {
          rows.push({ userId: data.userId, scope: "AREA", zoneId: zId, assignedBy: globalAdmin.id });
        }

        if (rows.length > 0) {
          await tx.adminScopeAssignment.createMany({ data: rows });
        }
      });

      await recordAuditLog({
        actorId: globalAdmin.id,
        actorEmail: globalAdmin.email,
        action: "ADMIN_SCOPES_UPDATED",
        module: "M10_ADMIN",
        entityType: "User",
        entityId: data.userId,
        details: { locationIds: data.locationIds, zoneIds: data.zoneIds },
      });

      return NextResponse.json({ success: true });
    }

    if (data.action === "TOGGLE_STATUS") {
      if (!data.isActive) {
        // Security invariant: Prevent deactivation of the last active Global Super Admin
        const targetIsGlobal = await prisma.userRole.findFirst({
          where: { userId: data.userId, role: { code: "SUPER_ADMIN" } },
        });
        if (targetIsGlobal) {
          const activeGlobalCount = await prisma.user.count({
            where: {
              isActive: true,
              userRoles: { some: { role: { code: "SUPER_ADMIN" } } },
            },
          });
          if (activeGlobalCount <= 1) {
            throw new DomainError(
              "Security policy violation: cannot deactivate the last active Global Super Admin",
              "LAST_GLOBAL_ADMIN_PROTECTED",
              400
            );
          }
        }
      }

      const updated = await prisma.user.update({
        where: { id: data.userId },
        data: { isActive: data.isActive },
        select: { id: true, email: true, isActive: true },
      });

      if (!data.isActive) {
        await prisma.loginSession.updateMany({
          where: { userId: data.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await recordAuditLog({
        actorId: globalAdmin.id,
        actorEmail: globalAdmin.email,
        action: data.isActive ? "ADMIN_ACTIVATED" : "ADMIN_SUSPENDED",
        module: "M10_ADMIN",
        entityType: "User",
        entityId: updated.id,
        details: { targetEmail: updated.email, isActive: data.isActive },
      });

      return NextResponse.json({ user: updated });
    }

    if (data.action === "RESET_PASSWORD") {
      const passwordHash = await hashPassword(data.newPassword);
      await prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: data.userId }, data: { passwordHash } });
        await tx.loginSession.updateMany({
          where: { userId: data.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      });

      await recordAuditLog({
        actorId: globalAdmin.id,
        actorEmail: globalAdmin.email,
        action: "ADMIN_PASSWORD_RESET",
        module: "M10_ADMIN",
        entityType: "User",
        entityId: data.userId,
      });

      return NextResponse.json({ success: true });
    }

    if (data.action === "REVOKE_SESSIONS") {
      const res = await prisma.loginSession.updateMany({
        where: { userId: data.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      await recordAuditLog({
        actorId: globalAdmin.id,
        actorEmail: globalAdmin.email,
        action: "ADMIN_SESSIONS_REVOKED",
        module: "M10_ADMIN",
        entityType: "User",
        entityId: data.userId,
        details: { revokedCount: res.count },
      });

      return NextResponse.json({ revokedCount: res.count });
    }

    if (data.action === "TRANSFER_SCOPE") {
      if (data.fromUserId === data.toUserId) {
        throw new DomainError("Source and target administrators must be different", "INVALID_TRANSFER", 400);
      }

      const movedCount = await prisma.$transaction(async (tx) => {
        const existing = await tx.adminScopeAssignment.findMany({
          where: { userId: data.fromUserId, isActive: true },
        });
        if (existing.length === 0) return 0;

        await tx.adminScopeAssignment.deleteMany({ where: { userId: data.fromUserId } });
        await tx.adminScopeAssignment.createMany({
          data: existing.map((e) => ({
            userId: data.toUserId,
            scope: e.scope,
            locationId: e.locationId,
            zoneId: e.zoneId,
            assignedBy: globalAdmin.id,
          })),
        });
        return existing.length;
      });

      await recordAuditLog({
        actorId: globalAdmin.id,
        actorEmail: globalAdmin.email,
        action: "ADMIN_SCOPE_TRANSFERRED",
        module: "M10_ADMIN",
        entityType: "User",
        entityId: data.toUserId,
        details: { fromUserId: data.fromUserId, toUserId: data.toUserId, transferredScopes: movedCount },
      });

      return NextResponse.json({ transferredScopes: movedCount });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
