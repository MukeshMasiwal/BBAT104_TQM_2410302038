import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";

const toggleUserSchema = z.object({
  userId: z.string().uuid(),
  isActive: z.boolean(),
});

export async function GET(request: Request) {
  try {
    await requirePermission("M10_ADMIN", "access_audit");
    const { searchParams } = new URL(request.url);
    const moduleFilter = searchParams.get("module") || "";

    const [auditLogs, users, configs, backupLogs, devices] = await Promise.all([
      prisma.auditLog.findMany({
        where: moduleFilter ? { module: moduleFilter } : {},
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
      prisma.user.findMany({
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
      prisma.systemConfig.findMany({ orderBy: { key: "asc" } }),
      prisma.backupLog.findMany({ orderBy: { createdAt: "desc" }, take: 20 }),
      prisma.device.findMany({ include: { gate: true }, orderBy: { deviceCode: "asc" } }),
    ]);

    return NextResponse.json({ auditLogs, users, configs, backupLogs, devices });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requirePermission("M10_ADMIN", "manage_users");
    const body = await request.json();
    const data = toggleUserSchema.parse(body);

    const updated = await prisma.user.update({
      where: { id: data.userId },
      data: { isActive: data.isActive },
      select: { id: true, email: true, isActive: true },
    });

    await recordAuditLog({
      actorId: admin.id,
      actorEmail: admin.email,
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
