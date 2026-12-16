import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSessionForUser, verifyPassword } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

const loginSchema = z.object({
  email: z.string().email("Valid email is required"),
  password: z.string().min(4, "Password is required"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid credentials format" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        userRoles: { include: { role: true } },
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      await recordAuditLog({
        actorId: user.id,
        actorEmail: user.email,
        action: "LOGIN_FAILED",
        module: "M10_ADMIN",
        entityType: "User",
        entityId: user.id,
        details: { reason: "Invalid password" },
      });
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const ip = request.headers.get("x-forwarded-for");
    const ua = request.headers.get("user-agent");
    await createSessionForUser(user.id, ip, ua);

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "LOGIN_SUCCESS",
      module: "M10_ADMIN",
      entityType: "User",
      entityId: user.id,
      ipAddress: ip,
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
    console.error("Login error:", err);
    return NextResponse.json({ error: "Authentication service error" }, { status: 500 });
  }
}
