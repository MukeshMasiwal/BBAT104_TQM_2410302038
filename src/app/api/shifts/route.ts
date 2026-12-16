import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";

const assignShiftSchema = z.object({
  staffId: z.string().uuid(),
  shiftId: z.string().uuid(),
  shiftDate: z.string(),
  openingCash: z.number().min(0).optional(),
});

const closeShiftSchema = z.object({
  assignmentId: z.string().uuid(),
  closingCash: z.number().min(0),
  handoverNote: z.string().min(3),
});

export async function GET() {
  try {
    const user = await requirePermission("M06_STAFF", "view");
    const scope = await getUserScopeContext(user);
    const where = scope.locationIds ? { staff: { locationId: { in: scope.locationIds } } } : {};

    const [assignments, shifts] = await Promise.all([
      prisma.shiftAssignment.findMany({
        where,
        include: {
          staff: { include: { user: { select: { name: true, email: true } } } },
          shift: true,
          location: true,
        },
        orderBy: { shiftDate: "desc" },
        take: 50,
      }),
      prisma.shift.findMany({ where: { isActive: true } }),
    ]);
    return NextResponse.json({ items: assignments, shifts });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M06_STAFF", "create");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = assignShiftSchema.parse(body);

    const targetStaff = await prisma.staff.findUnique({ where: { id: data.staffId } });
    if (targetStaff?.locationId) {
      assertLocationAccess(scope, targetStaff.locationId);
    }

    const assignment = await prisma.shiftAssignment.create({
      data: {
        staffId: data.staffId,
        shiftId: data.shiftId,
        shiftDate: new Date(data.shiftDate),
        openingCash: data.openingCash ?? 0,
        status: "ACTIVE",
      },
      include: { shift: true, staff: { include: { user: true } } },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "SHIFT_ASSIGNED",
      module: "M06_STAFF",
      entityType: "ShiftAssignment",
      entityId: assignment.id,
      details: { shiftDate: data.shiftDate, shift: assignment.shift.name },
    });

    return NextResponse.json({ assignment }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requirePermission("M06_STAFF", "edit");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = closeShiftSchema.parse(body);

    const existing = await prisma.shiftAssignment.findUnique({
      where: { id: data.assignmentId },
      include: { staff: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Shift assignment not found" }, { status: 404 });
    }
    if (existing.staff.locationId) {
      assertLocationAccess(scope, existing.staff.locationId);
    }

    // Calculate cash collected by this user today
    const startOfDay = new Date(existing.shiftDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(existing.shiftDate);
    endOfDay.setHours(23, 59, 59, 999);

    const cashPayments = await prisma.payment.aggregate({
      where: {
        cashierId: existing.staff.userId,
        status: "SUCCESS",
        paymentMethod: { code: "CASH" },
        createdAt: { gte: startOfDay, lte: endOfDay },
      },
      _sum: { amount: true },
    });

    const expectedCash = Number(existing.openingCash) + Number(cashPayments._sum.amount ?? 0);
    const variance = data.closingCash - expectedCash;

    const updated = await prisma.shiftAssignment.update({
      where: { id: existing.id },
      data: {
        closingCash: data.closingCash,
        expectedCash,
        variance,
        handoverNote: data.handoverNote,
        status: "CLOSED",
        closedAt: new Date(),
      },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "SHIFT_CLOSED",
      module: "M06_STAFF",
      entityType: "ShiftAssignment",
      entityId: updated.id,
      details: { expectedCash, closingCash: data.closingCash, variance },
    });

    return NextResponse.json({ assignment: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
