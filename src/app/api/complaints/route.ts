import { NextResponse } from "next/server";
import { z } from "zod";
import { CaseStatus, Priority } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { generateCode } from "@/lib/utils";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";
import { isCustomerOnly } from "@/lib/rbac";

const createComplaintSchema = z.object({
  category: z.string().min(2),
  priority: z.nativeEnum(Priority),
  subject: z.string().min(3),
  description: z.string().min(5),
  customerId: z.string().uuid().optional().nullable(),
  locationId: z.string().uuid().optional().nullable(),
});

const updateComplaintSchema = z.object({
  id: z.string().uuid(),
  status: z.nativeEnum(CaseStatus),
  resolution: z.string().optional(),
  note: z.string().optional(),
});

export async function GET(request: Request) {
  try {
    const user = await requirePermission("M09_COMPLAINTS", "view");
    const isCustomer = isCustomerOnly(user.roles);
    const scope = isCustomer
      ? { level: "GLOBAL" as const, locationIds: null, zoneIds: null }
      : await getUserScopeContext(user);
    const { searchParams } = new URL(request.url);
    const requestedLocationId = searchParams.get("locationId");

    if (requestedLocationId && !isCustomer) {
      assertLocationAccess(scope, requestedLocationId);
    }

    const locWhere = scope.locationIds
      ? { id: { in: scope.locationIds }, isActive: true }
      : { isActive: true };

    // Strict customer ownership isolation: customers only ever see their own complaints,
    // incident reports, and support tickets (never global operational cases).
    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });

      const [complaints, incidents, supportTickets, locations] = await Promise.all([
        ownCustomer
          ? prisma.complaint.findMany({
              where: {
                customerId: ownCustomer.id,
                ...(requestedLocationId ? { locationId: requestedLocationId } : {}),
              },
              include: {
                customer: true,
                location: { select: { id: true, code: true, name: true } },
                assignee: { select: { name: true, email: true } },
                updates: { orderBy: { createdAt: "desc" } },
              },
              orderBy: { createdAt: "desc" },
              take: 50,
            })
          : Promise.resolve([]),
        prisma.incident.findMany({
          where: { reportedBy: { in: [user.id, user.email] } },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
        prisma.supportTicket.findMany({
          where: { createdBy: { in: [user.id, user.email] } },
          orderBy: { createdAt: "desc" },
          take: 30,
        }),
        prisma.parkingLocation.findMany({
          where: { isActive: true },
          select: { id: true, code: true, name: true },
          orderBy: { name: "asc" },
        }),
      ]);

      return NextResponse.json({ complaints, incidents, supportTickets, locations });
    }

    const locIds = requestedLocationId ? [requestedLocationId] : scope.locationIds;
    const complaintWhere = locIds ? { locationId: { in: locIds } } : {};

    const [complaints, incidents, supportTickets, locations] = await Promise.all([
      prisma.complaint.findMany({
        where: complaintWhere,
        include: {
          customer: true,
          location: { select: { id: true, code: true, name: true } },
          assignee: { select: { name: true, email: true } },
          updates: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
        take: 50,
      }),
      prisma.incident.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
      prisma.supportTicket.findMany({ orderBy: { createdAt: "desc" }, take: 30 }),
      prisma.parkingLocation.findMany({
        where: locWhere,
        select: { id: true, code: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    return NextResponse.json({ complaints, incidents, supportTickets, locations });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M09_COMPLAINTS", "create");
    const isCustomer = isCustomerOnly(user.roles);
    const scope = isCustomer
      ? { level: "GLOBAL" as const, locationIds: null, zoneIds: null }
      : await getUserScopeContext(user);
    const body = await request.json();
    const data = createComplaintSchema.parse(body);

    const targetLocationId = data.locationId ?? scope.locationIds?.[0] ?? null;
    if (!isCustomer) {
      if (targetLocationId) {
        assertLocationAccess(scope, targetLocationId);
      } else if (scope.locationIds !== null) {
        throw new AuthorizationError("Forbidden: no assigned location scope for complaint creation", 403);
      }
    }

    let resolvedCustomerId = data.customerId || null;
    if (isCustomer) {
      let ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (data.customerId && (!ownCustomer || data.customerId !== ownCustomer.id)) {
        throw new AuthorizationError(
          "Forbidden: customers can only submit complaints under their own account",
          403
        );
      }
      if (!ownCustomer) {
        ownCustomer = await prisma.customer.create({
          data: {
            userId: user.id,
            fullName: user.name,
            phone: "0000000000",
            email: user.email,
            isGuest: false,
          },
          select: { id: true },
        });
      }
      resolvedCustomerId = ownCustomer.id;
    }

    const complaint = await prisma.complaint.create({
      data: {
        caseNumber: generateCode("CMP"),
        category: data.category,
        priority: data.priority,
        subject: data.subject,
        description: data.description,
        customerId: resolvedCustomerId,
        locationId: targetLocationId,
        status: "OPEN",
        updates: {
          create: {
            actorId: user.id,
            note: `Case registered by ${user.name}`,
          },
        },
      },
      include: {
        location: { select: { id: true, code: true, name: true } },
        updates: true,
      },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      locationId: targetLocationId,
      action: "COMPLAINT_CREATED",
      module: "M09_COMPLAINTS",
      entityType: "Complaint",
      entityId: complaint.id,
      details: { caseNumber: complaint.caseNumber, category: data.category, locationId: targetLocationId },
    });

    return NextResponse.json({ complaint }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: Request) {
  try {
    const user = await requirePermission("M09_COMPLAINTS", "edit");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = updateComplaintSchema.parse(body);

    const existing = await prisma.complaint.findUnique({ where: { id: data.id } });
    if (!existing) {
      return NextResponse.json({ error: "Complaint not found" }, { status: 404 });
    }
    if (scope.locationIds !== null) {
      if (!existing.locationId) {
        throw new AuthorizationError("Forbidden: unscoped historical complaint requires Global Admin", 403);
      }
      assertLocationAccess(scope, existing.locationId);
    }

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
      locationId: existing.locationId,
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
