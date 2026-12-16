import { NextResponse } from "next/server";
import { z } from "zod";
import { SlotStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { DomainError } from "@/lib/parking-service";
import { assertZoneAccess, getUserScopeContext } from "@/lib/scope";

const updateSlotSchema = z.object({
  slotId: z.string().uuid(),
  status: z.nativeEnum(SlotStatus),
  reason: z.string().min(3, "Reason for status change is required"),
});

export async function PATCH(request: Request) {
  try {
    const user = await requirePermission("M02_FACILITY", "edit");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = updateSlotSchema.parse(body);

    const slot = await prisma.parkingSlot.findUnique({
      where: { id: data.slotId },
      include: { activeSession: true, zone: { include: { floor: true } } },
    });
    if (!slot) {
      throw new DomainError("Slot not found", "SLOT_NOT_FOUND", 404);
    }
    assertZoneAccess(scope, slot.zoneId, slot.zone.floor.locationId);

    if (slot.activeSession && data.status !== "OCCUPIED") {
      throw new DomainError(
        "Cannot change status of a slot with an active parking session. Relocate or close session first.",
        "SLOT_HAS_ACTIVE_SESSION",
        409
      );
    }

    // Reopening a blocked/maintenance/emergency slot requires supervisor/manager/admin approval role
    if (
      (slot.status === "BLOCKED" ||
        slot.status === "MAINTENANCE" ||
        slot.status === "EMERGENCY_LOCKED") &&
      data.status === "AVAILABLE"
    ) {
      const canVerify = user.roles.some((r) =>
        ["SUPER_ADMIN", "ADMIN", "PARKING_MANAGER", "PARKING_SUPERVISOR"].includes(r)
      );
      if (!canVerify) {
        throw new DomainError(
          "Supervisor or Manager verification is required to reopen a blocked or maintenance slot",
          "VERIFICATION_REQUIRED",
          403
        );
      }
    }

    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.parkingSlot.update({
        where: { id: slot.id },
        data: { status: data.status },
      });
      await tx.slotStatusHistory.create({
        data: {
          slotId: slot.id,
          fromStatus: slot.status,
          toStatus: data.status,
          reason: data.reason,
          changedBy: user.id,
        },
      });
      return s;
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "SLOT_STATUS_UPDATED",
      module: "M02_FACILITY",
      entityType: "ParkingSlot",
      entityId: slot.id,
      details: {
        slotNumber: slot.slotNumber,
        fromStatus: slot.status,
        toStatus: data.status,
        reason: data.reason,
      },
    });

    return NextResponse.json({ slot: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
