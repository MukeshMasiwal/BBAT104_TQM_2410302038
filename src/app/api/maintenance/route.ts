import { NextResponse } from "next/server";
import { z } from "zod";
import { Priority, WorkOrderStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";
import { DomainError } from "@/lib/parking-service";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";

const reportFaultSchema = z.object({
  assetId: z.string().uuid(),
  priority: z.nativeEnum(Priority),
  description: z.string().min(5, "Fault description is required"),
});

const updateWorkOrderSchema = z.object({
  workOrderId: z.string().uuid(),
  status: z.nativeEnum(WorkOrderStatus),
  repairNotes: z.string().optional(),
  verifyReopen: z.boolean().optional(),
});

export async function GET() {
  try {
    const user = await requirePermission("M07_MAINTENANCE", "view");
    const scope = await getUserScopeContext(user);
    const locFilter = scope.locationIds ? { locationId: { in: scope.locationIds } } : {};

    const [assets, workOrders, vendors, inspections] = await Promise.all([
      prisma.asset.findMany({
        where: locFilter,
        include: { location: true, slot: true, vendor: true },
        orderBy: { assetCode: "asc" },
      }),
      prisma.workOrder.findMany({
        where: scope.locationIds ? { request: { asset: locFilter } } : {},
        include: { request: { include: { asset: { include: { slot: true } } } } },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.vendor.findMany({ orderBy: { name: "asc" } }),
      prisma.inspection.findMany({ orderBy: { inspectedAt: "desc" }, take: 20 }),
    ]);

    return NextResponse.json({ assets, workOrders, vendors, inspections });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Reports an asset/equipment fault (`POST /api/maintenance`).
 * TQM Fail-Safe Control: flagging an asset `FAULTY` atomically transitions any linked
 * `AVAILABLE` bay to `MAINTENANCE` and appends a `SlotStatusHistory` entry to prevent
 * operators from assigning drivers into unsafe or out-of-service bays.
 */
export async function POST(request: Request) {
  try {
    const user = await requirePermission("M07_MAINTENANCE", "create");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = reportFaultSchema.parse(body);

    const asset = await prisma.asset.findUnique({
      where: { id: data.assetId },
      include: { slot: true },
    });
    if (!asset) throw new DomainError("Asset not found", "ASSET_NOT_FOUND", 404);
    assertLocationAccess(scope, asset.locationId);

    const result = await prisma.$transaction(async (tx) => {
      await tx.asset.update({
        where: { id: asset.id },
        data: { status: "FAULTY" },
      });

      // Automatically block linked slot if it is not currently occupied
      if (asset.slot && asset.slot.status === "AVAILABLE") {
        await tx.parkingSlot.update({
          where: { id: asset.slot.id },
          data: { status: "MAINTENANCE" },
        });
        await tx.slotStatusHistory.create({
          data: {
            slotId: asset.slot.id,
            fromStatus: asset.slot.status,
            toStatus: "MAINTENANCE",
            reason: `Linked asset ${asset.assetCode} marked faulty`,
            changedBy: user.id,
          },
        });
      }

      const req = await tx.maintenanceRequest.create({
        data: {
          requestCode: generateCode("MREQ"),
          assetId: asset.id,
          reportedBy: user.id,
          priority: data.priority,
          description: data.description,
          status: "OPEN",
        },
      });

      const wo = await tx.workOrder.create({
        data: {
          workOrderCode: generateCode("WO"),
          requestId: req.id,
          status: "OPEN",
        },
        include: { request: { include: { asset: true } } },
      });

      return wo;
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "FAULT_REPORTED",
      module: "M07_MAINTENANCE",
      entityType: "WorkOrder",
      entityId: result.id,
      details: { assetCode: asset.assetCode, priority: data.priority },
    });

    return NextResponse.json({ workOrder: result }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Updates maintenance work orders (`PATCH /api/maintenance`).
 * Verification Gate: reopening a quarantined slot (`verifyReopen: true`) is restricted to
 * Supervisors, Managers, and Admins so repaired equipment is independently inspected first.
 */
export async function PATCH(request: Request) {
  try {
    const user = await requirePermission("M07_MAINTENANCE", "edit");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = updateWorkOrderSchema.parse(body);

    const wo = await prisma.workOrder.findUnique({
      where: { id: data.workOrderId },
      include: { request: { include: { asset: { include: { slot: true } } } } },
    });
    if (!wo) throw new DomainError("Work order not found", "WO_NOT_FOUND", 404);
    assertLocationAccess(scope, wo.request.asset.locationId);

    if (data.status === "COMPLETED" && data.verifyReopen) {
      const canVerify = user.roles.some((r) =>
        ["SUPER_ADMIN", "ADMIN", "PARKING_MANAGER", "PARKING_SUPERVISOR"].includes(r)
      );
      if (!canVerify) {
        throw new DomainError(
          "Supervisor or Manager verification is required before reopening faulty assets/slots",
          "VERIFICATION_REQUIRED",
          403
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const nextWo = await tx.workOrder.update({
        where: { id: wo.id },
        data: {
          status: data.status,
          repairNotes: data.repairNotes ?? wo.repairNotes,
          verifiedBy: data.verifyReopen ? user.id : wo.verifiedBy,
          verifiedAt: data.verifyReopen ? new Date() : wo.verifiedAt,
          completedAt: data.status === "COMPLETED" ? new Date() : wo.completedAt,
        },
      });

      await tx.maintenanceRequest.update({
        where: { id: wo.requestId },
        data: { status: data.status },
      });

      if (data.status === "COMPLETED" && data.verifyReopen) {
        await tx.asset.update({
          where: { id: wo.request.assetId },
          data: { status: "OPERATIONAL", lastServiceAt: new Date() },
        });
        if (wo.request.asset.slot && wo.request.asset.slot.status === "MAINTENANCE") {
          await tx.parkingSlot.update({
            where: { id: wo.request.asset.slot.id },
            data: { status: "AVAILABLE" },
          });
          await tx.slotStatusHistory.create({
            data: {
              slotId: wo.request.asset.slot.id,
              fromStatus: "MAINTENANCE",
              toStatus: "AVAILABLE",
              reason: `Verified repair on ${wo.workOrderCode}`,
              changedBy: user.id,
            },
          });
        }
      }

      return nextWo;
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "WORK_ORDER_UPDATED",
      module: "M07_MAINTENANCE",
      entityType: "WorkOrder",
      entityId: wo.id,
      details: { status: data.status, verifyReopen: Boolean(data.verifyReopen) },
    });

    return NextResponse.json({ workOrder: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
