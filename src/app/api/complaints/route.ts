import { NextResponse } from "next/server";
import { z } from "zod";
import { CaseStatus, Priority } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";

const createComplaintSchema = z.object({
  category: z.string().min(2),
  priority: z.nativeEnum(Priority),
  subject: z.string().min(3),
  description: z.string().min(5),
  customerId: z.string().uuid().optional().nullable(),
});

const updateComplaintSchema = z.object({
  id: z.string().uuid(),
  status: z.nativeEnum(CaseStatus),
  resolution: z.string().optional(),
  note: z.string().optional(),
});

export async function GET() {
  try {
    await requirePermission("M09_COMPLAINTS", "view");
    const [complaints, incidents, supportTickets] = await Promise.all([
      prisma.complaint.findMany({
        include: {
          customer: true,
          assignee: { select: { name: true, email: true } },
          updates: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.incident.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
      prisma.supportTicket.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
    ]);

    return NextResponse.json({ complaints, incidents, supportTickets });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M09_COMPLAINTS", "create");
    const body = await request.json();
    const data = createComplaintSchema.parse(body);

    const complaint = await prisma.complaint.create({
      data: {
        caseNumber: generateCode("CMP"),
        category: data.category,
        priority: data.priority,
        subject: data.subject,
        description: data.description,
        customerId: data.customerId || null,
        status: "OPEN",
        updates: {
          create: {
            actorId: user.id,
            note: `Case registered by ${user.name}`,
          },
        },
      },
      include: { updates: true },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "COMPLAINT_CREATED",
      module: "M09_COMPLAINTS",
      entityType: "Complaint",
      entityId: complaint.id,
      details: { caseNumber: complaint.caseNumber, category: data.category },
    });

    return NextResponse.json({ complaint }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requirePermission("M09_COMPLAINTS", "edit");
    const body = await request.json();
    const data = updateComplaintSchema.parse(body);

    const updated = await prisma.complaint.update({
      where: { id: data.id },
      data: {
        status: data.status,
        resolution: data.resolution ?? undefined,
        resolvedAt: data.status === "RESOLVED" || data.status === "CLOSED" ? new Date() : undefined,
        updates: data.note
          ? {
              create: {
                actorId: user.id,
                note: data.note,
              },
            }
          : undefined,
      },
      include: { updates: { orderBy: { createdAt: "desc" } } },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "COMPLAINT_UPDATED",
      module: "M09_COMPLAINTS",
      entityType: "Complaint",
      entityId: updated.id,
      details: { caseNumber: updated.caseNumber, status: data.status },
    });

    return NextResponse.json({ complaint: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
