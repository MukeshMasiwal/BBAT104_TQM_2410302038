import { NextResponse } from "next/server";
import { z } from "zod";
import { DefectSeverity } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";

const createDefectSchema = z.object({
  title: z.string().min(3),
  module: z.string().min(2),
  rootCauseCat: z.string().min(2),
  severity: z.nativeEnum(DefectSeverity),
  description: z.string().min(5),
  actionPlan: z.string().optional(),
  ownerName: z.string().optional(),
  targetDate: z.string().optional(),
});

export async function GET() {
  try {
    await requirePermission("TQM_QUALITY", "view");

    const [
      defects,
      totalSlots,
      occupiedSlots,
      totalReservations,
      fulfilledReservations,
      totalComplaints,
      resolvedComplaints,
      exceptionSessions,
      auditCount,
      totalSessions,
    ] = await Promise.all([
      prisma.defect.findMany({
        include: {
          reporter: { select: { name: true, email: true } },
          correctiveActions: true,
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.parkingSlot.count({ where: { isActive: true } }),
      prisma.parkingSlot.count({ where: { status: "OCCUPIED" } }),
      prisma.reservation.count(),
      prisma.reservation.count({ where: { status: { in: ["CHECKED_IN", "COMPLETED"] } } }),
      prisma.complaint.count(),
      prisma.complaint.count({ where: { status: { in: ["RESOLVED", "CLOSED"] } } }),
      prisma.parkingSession.count({ where: { isException: true } }),
      prisma.auditLog.count(),
      prisma.parkingSession.count(),
    ]);

    const slotUtilization = totalSlots > 0 ? Math.round((occupiedSlots / totalSlots) * 1000) / 10 : 0;
    const reservationFulfilment =
      totalReservations > 0 ? Math.round((fulfilledReservations / totalReservations) * 1000) / 10 : 100;
    const complaintResolutionRate =
      totalComplaints > 0 ? Math.round((resolvedComplaints / totalComplaints) * 1000) / 10 : 100;

    const kpis = [
      { code: "KPI-01", name: "Parking Slot Utilization", value: `${slotUtilization}%`, target: "75%", source: "Live DB" },
      { code: "KPI-02", name: "Reservation Fulfilment Rate", value: `${reservationFulfilment}%`, target: "95%", source: "Live DB" },
      { code: "KPI-03", name: "Complaint Resolution Rate", value: `${complaintResolutionRate}%`, target: "90%", source: "Live DB" },
      { code: "KPI-04", name: "Exception / Override Incidents", value: `${exceptionSessions}`, target: "0", source: "Live DB" },
      { code: "KPI-05", name: "Total Parking Sessions", value: `${totalSessions}`, target: "-", source: "Live DB" },
      { code: "KPI-06", name: "Audit Trail Records", value: `${auditCount}`, target: "100% coverage", source: "Live DB" },
    ];

    return NextResponse.json({ defects, kpis });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("TQM_QUALITY", "create");
    const body = await request.json();
    const data = createDefectSchema.parse(body);

    const defect = await prisma.defect.create({
      data: {
        defectCode: generateCode("DEF"),
        title: data.title,
        module: data.module,
        rootCauseCat: data.rootCauseCat,
        severity: data.severity,
        description: data.description,
        reportedById: user.id,
        correctiveActions:
          data.actionPlan && data.ownerName
            ? {
                create: {
                  actionPlan: data.actionPlan,
                  ownerName: data.ownerName,
                  targetDate: data.targetDate ? new Date(data.targetDate) : new Date(Date.now() + 7 * 86400000),
                },
              }
            : undefined,
      },
      include: { correctiveActions: true },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "DEFECT_RECORDED",
      module: "TQM_QUALITY",
      entityType: "Defect",
      entityId: defect.id,
      details: { defectCode: defect.defectCode, severity: data.severity, rootCauseCat: data.rootCauseCat },
    });

    return NextResponse.json({ defect }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
