import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword } from "@/lib/auth";
import { requireGlobalSuperAdmin } from "@/lib/scope";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";
import { DomainError } from "@/lib/parking-service";

const createGlobalAdminSchema = z.object({
  name: z.string().trim().min(2, "Administrator full name is required").max(120),
  email: z.string().trim().email("A valid email address is required").max(180),
  phone: z.string().trim().max(20).optional(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters long")
    .regex(/[A-Z]/, "Password must contain at least one uppercase letter")
    .regex(/[a-z]/, "Password must contain at least one lowercase letter")
    .regex(/[0-9]/, "Password must contain at least one digit"),
});

/**
 * Dedicated endpoint for Global Super Admin provisioning (`POST /api/platform/global-admins`).
 * - Strictly restricted to authenticated `SUPER_ADMIN` callers (`requireGlobalSuperAdmin`).
 * - Ordinary `ADMIN`, `AREA_SUPER_ADMIN`, and all other roles are rejected with HTTP 403.
 * - Never returns passwords or credential hashes in the API response or audit logs.
 */
export async function POST(request: Request) {
  try {
    const actor = await requireGlobalSuperAdmin();
    const body = await request.json();
    const data = createGlobalAdminSchema.parse(body);

    const email = data.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new DomainError(
        "An administrator or user account with this email already exists",
        "DUPLICATE_EMAIL",
        409
      );
    }

    const role = await prisma.role.upsert({
      where: { code: "SUPER_ADMIN" },
      update: {},
      create: {
        code: "SUPER_ADMIN",
        name: "Global Super Admin",
        description: "Full platform-wide control",
      },
    });

    const passwordHash = await hashPassword(data.password);

    const created = await prisma.user.create({
      data: {
        name: data.name.trim(),
        email,
        phone: data.phone?.trim() || null,
        passwordHash,
        isActive: true,
        userRoles: { create: { roleId: role.id } },
        staffProfile: {
          create: {
            employeeCode: generateCode("GADM"),
            department: "IT & Governance",
            designation: "Global Super Admin",
            locationId: null,
          },
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        createdAt: true,
      },
    });

    await recordAuditLog({
      actorId: actor.id,
      actorEmail: actor.email,
      action: "GLOBAL_ADMIN_CREATED",
      module: "M10_ADMIN",
      entityType: "User",
      entityId: created.id,
      details: {
        createdEmail: created.email,
        createdName: created.name,
        assignedRole: "SUPER_ADMIN",
      },
    });

    return NextResponse.json(
      {
        user: {
          id: created.id,
          name: created.name,
          email: created.email,
          roleCode: "SUPER_ADMIN",
          isActive: created.isActive,
          createdAt: created.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
