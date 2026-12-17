import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";
import { DomainError } from "@/lib/parking-service";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";
import { isCustomerOnly } from "@/lib/rbac";

const requestRefundSchema = z.object({
  paymentId: z.string().uuid(),
  amount: z.number().positive(),
  reason: z.string().min(5, "Refund reason is required"),
});

const reviewRefundSchema = z.object({
  refundId: z.string().uuid(),
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().optional(),
});

export async function GET() {
  try {
    const user = await requirePermission("M05_BILLING", "view");
    const isCustomer = isCustomerOnly(user.roles);
    const scope = isCustomer ? { locationIds: null } : await getUserScopeContext(user);

    let where: Record<string, unknown> = {};
    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!ownCustomer) {
        return NextResponse.json({ items: [] });
      }
      where = { payment: { bill: { session: { vehicle: { customerId: ownCustomer.id } } } } };
    } else if (scope.locationIds) {
      where = {
        payment: {
          bill: { session: { slot: { zone: { floor: { locationId: { in: scope.locationIds } } } } } },
        },
      };
    }

    const refunds = await prisma.refund.findMany({
      where,
      include: {
        payment: {
          include: {
            bill: { include: { session: { include: { vehicle: true } } } },
            paymentMethod: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return NextResponse.json({ items: refunds });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Initiates a refund request (`POST /api/billing/refunds`).
 * Enforces TQM Poka-Yoke controls: only `SUCCESS` payments in the operator's location scope
 * can be refunded, and cumulative non-rejected refunds cannot exceed the settled payment total.
 */
export async function POST(request: Request) {
  try {
    const user = await requirePermission("M05_BILLING", "create");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = requestRefundSchema.parse(body);

    const payment = await prisma.payment.findUnique({
      where: { id: data.paymentId },
      include: {
        refunds: true,
        bill: { include: { session: { include: { slot: { include: { zone: { include: { floor: true } } } } } } } },
      },
    });
    if (!payment || payment.status !== "SUCCESS") {
      throw new DomainError("Only successful payments can be refunded", "INVALID_PAYMENT", 400);
    }
    assertLocationAccess(scope, payment.bill.session.slot.zone.floor.locationId);

    const alreadyRefunded = payment.refunds
      .filter((r) => r.status !== "REJECTED")
      .reduce((acc, r) => acc + Number(r.amount), 0);

    if (alreadyRefunded + data.amount > Number(payment.amount) + 0.01) {
      throw new DomainError(
        `Refund amount exceeds remaining refundable balance (${(Number(payment.amount) - alreadyRefunded).toFixed(2)})`,
        "EXCESSIVE_REFUND",
        400
      );
    }

    const refund = await prisma.$transaction(async (tx) => {
      const approval = await tx.approval.create({
        data: {
          type: "REFUND",
          entityType: "Payment",
          entityId: payment.id,
          reason: data.reason,
          payload: { amount: data.amount, paymentRef: payment.paymentRef },
          requestedBy: user.id,
        },
      });

      return tx.refund.create({
        data: {
          refundRef: generateCode("REF"),
          paymentId: payment.id,
          amount: data.amount,
          reason: data.reason,
          status: "REQUESTED",
          approvalId: approval.id,
          requestedBy: user.id,
        },
      });
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "REFUND_REQUESTED",
      module: "M05_BILLING",
      entityType: "Refund",
      entityId: refund.id,
      details: { refundRef: refund.refundRef, amount: data.amount, paymentId: payment.id },
    });

    return NextResponse.json({ refund }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Reviews a pending refund (`PATCH /api/billing/refunds`) under Maker-Checker governance.
 * Requires `approve` permission, enforces location scope isolation, and blocks self-approval
 * (`refund.requestedBy === user.id`) before atomically updating Approval, Refund, Payment & Bill.
 */
export async function PATCH(request: Request) {
  try {
    const user = await requirePermission("M05_BILLING", "approve");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = reviewRefundSchema.parse(body);

    const refund = await prisma.refund.findUnique({
      where: { id: data.refundId },
      include: {
        payment: {
          include: {
            bill: { include: { session: { include: { slot: { include: { zone: { include: { floor: true } } } } } } } },
          },
        },
      },
    });
    if (!refund || refund.status !== "REQUESTED") {
      throw new DomainError("Refund request not found or already processed", "INVALID_REFUND", 400);
    }
    assertLocationAccess(scope, refund.payment.bill.session.slot.zone.floor.locationId);

    // Maker-checker control: requester cannot approve their own refund
    if (refund.requestedBy === user.id) {
      throw new DomainError(
        "Maker-checker violation: you cannot approve your own refund request",
        "MAKER_CHECKER_VIOLATION",
        403
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      if (refund.approvalId) {
        await tx.approval.update({
          where: { id: refund.approvalId },
          data: {
            status: data.decision,
            reviewedBy: user.id,
            reviewNote: data.reviewNote ?? null,
            reviewedAt: new Date(),
          },
        });
      }

      const nextStatus = data.decision === "APPROVED" ? "PROCESSED" : "REJECTED";
      const updatedRefund = await tx.refund.update({
        where: { id: refund.id },
        data: {
          status: nextStatus,
          processedAt: data.decision === "APPROVED" ? new Date() : null,
        },
      });

      if (data.decision === "APPROVED") {
        await tx.payment.update({
          where: { id: refund.paymentId },
          data: { status: "REFUNDED" },
        });
        await tx.bill.update({
          where: { id: refund.payment.billId },
          data: { status: "REFUNDED" },
        });
      }

      return updatedRefund;
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: `REFUND_${data.decision}`,
      module: "M05_BILLING",
      entityType: "Refund",
      entityId: refund.id,
      details: { refundRef: refund.refundRef, decision: data.decision },
    });

    return NextResponse.json({ refund: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
