import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { authorizeVehicleExit, DomainError } from "@/lib/parking-service";
import { hasPermission } from "@/lib/rbac";
import { prisma } from "@/lib/prisma";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";

const exitSchema = z.object({
  sessionId: z.string().uuid(),
  gateId: z.string().uuid().optional(),
  isLostTicket: z.boolean().optional(),
  isExceptionExit: z.boolean().optional(),
  exceptionReason: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M03_ENTRY_EXIT", "create");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = exitSchema.parse(body);

    const sessionLoc = await prisma.parkingSession.findUnique({
      where: { id: data.sessionId },
      select: { slot: { select: { zone: { select: { floor: { select: { locationId: true } } } } } } },
    });
    if (sessionLoc) {
      assertLocationAccess(scope, sessionLoc.slot.zone.floor.locationId);
    }

    let exceptionApprovedBy: string | undefined;
    if (data.isExceptionExit) {
      if (!hasPermission(user.roles, "M03_ENTRY_EXIT", "approve")) {
        throw new DomainError(
          "Supervisor/Manager approval is required for exceptional exits",
          "APPROVAL_REQUIRED",
          403
        );
      }
      if (!data.exceptionReason || data.exceptionReason.trim().length < 5) {
        throw new DomainError(
          "Detailed reason is required for exceptional exit",
          "REASON_REQUIRED",
          400
        );
      }
      exceptionApprovedBy = user.id;
    }

    const closed = await authorizeVehicleExit({
      sessionId: data.sessionId,
      gateId: data.gateId,
      operatorId: user.id,
      operatorEmail: user.email,
      isLostTicket: data.isLostTicket,
      exceptionApprovedBy,
      exceptionReason: data.exceptionReason,
    });

    return NextResponse.json({ session: closed });
  } catch (err) {
    return handleApiError(err);
  }
}
