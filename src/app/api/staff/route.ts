import { NextResponse } from "next/server";
import { z } from "zod";
import { RoleCode } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";
import { DomainError } from "@/lib/parking-service";

const createStaffSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().optional(),
  password: z.string().min(6),
  roleCode: z.nativeEnum(RoleCode),
  department: z.string().min(2),
  designation: z.string().min(2),
});

export async function GET() {
  try {
    await requirePermission("M06_STAFF", "view");
    const [staff, roles] = await Promise.all([
      prisma.staff.findMany({
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              isActive: true,
              lastLoginAt: true,
              userRoles: { include: { role: true } },
            },
          },
          shiftAssignments: {
            include: { shift: true },
            orderBy: { shiftDate: "desc" },
            take: 5,
          },
          trainingRecords: true,
        },
        orderBy: { joinedAt: "desc" },
      }),
      prisma.role.findMany({ orderBy: { name: "asc" } }),
    ]);

    return NextResponse.json({ items: staff, roles });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requirePermission("M06_STAFF", "manage_users");
    const body = await request.json();
    const data = createStaffSchema.parse(body);

    const email = data.email.trim().toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new DomainError("A user with this email already exists", "DUPLICATE_EMAIL", 409);
    }

    const role = await prisma.role.findUnique({ where: { code: data.roleCode } });
    if (!role) {
      throw new DomainError("Invalid role code", "INVALID_ROLE", 400);
    }

    const passwordHash = await hashPassword(data.password);

    const created = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          name: data.name.trim(),
          email,
          phone: data.phone?.trim() || null,
          passwordHash,
          isActive: true,
          userRoles: {
            create: { roleId: role.id },
          },
        },
      });

      const staff = await tx.staff.create({
        data: {
          userId: user.id,
          employeeCode: generateCode("EMP"),
          department: data.department.trim(),
          designation: data.designation.trim(),
        },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              userRoles: { include: { role: true } },
            },
          },
        },
      });

      return staff;
    });

    await recordAuditLog({
      actorId: admin.id,
      actorEmail: admin.email,
      action: "STAFF_CREATED",
      module: "M06_STAFF",
      entityType: "Staff",
      entityId: created.id,
      details: { email, role: data.roleCode, employeeCode: created.employeeCode },
    });

    return NextResponse.json({ staff: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
