import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSessionForUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

/**
 * Explicit allow-list of demo accounts available for one-click role evaluation.
 * Credentials are never embedded in frontend bundles — session issuance happens server-side
 * exclusively for active whitelisted demo roles.
 */
const ALLOWED_DEMO_ROLES = {
  SUPER_ADMIN: "superadmin@parkflow.local",
  ADMIN: "admin@parkflow.local",
  PARKING_MANAGER: "manager@parkflow.local",
  PARKING_SUPERVISOR: "supervisor@parkflow.local",
  CASHIER: "cashier@parkflow.local",
  VALET: "valet@parkflow.local",
  MAINTENANCE_STAFF: "maintenance@parkflow.local",
  CUSTOMER: "customer@parkflow.local",
} as const;

type DemoRoleKey = keyof typeof ALLOWED_DEMO_ROLES;

const demoLoginSchema = z.object({
  roleCode: z.string().min(2),
});

export async function POST(request: Request) {
  try {
    if (process.env.DISABLE_DEMO_LOGIN === "true") {
      return NextResponse.json(
        { error: "Demo quick sign-in is disabled in this environment" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = demoLoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid demo role selection" }, { status: 400 });
    }

    const roleKey = parsed.data.roleCode as DemoRoleKey;
    const demoEmail = ALLOWED_DEMO_ROLES[roleKey];
    if (!demoEmail) {
      return NextResponse.json(
        { error: "Demo quick sign-in is not enabled for this role" },
        { status: 403 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { email: demoEmail },
      include: { userRoles: { include: { role: true } } },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: "Demo account is unavailable" }, { status: 404 });
    }

    const ip = request.headers.get("x-forwarded-for");
    const ua = request.headers.get("user-agent");
    await createSessionForUser(user.id, ip, ua);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "DEMO_LOGIN_SUCCESS",
      module: "M10_ADMIN",
      entityType: "User",
      entityId: user.id,
      ipAddress: ip,
      details: { roleCode: roleKey },
    });

    return NextResponse.json({
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        roles: user.userRoles.map((ur) => ur.role.code),
      },
    });
  } catch (err) {
    console.error("Demo login error:", err);
    return NextResponse.json({ error: "Authentication service error" }, { status: 500 });
  }
}
