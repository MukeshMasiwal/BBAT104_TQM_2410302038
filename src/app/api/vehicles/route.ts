import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { AuthorizationError, requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { normalizeVehicleNumber, validateVehicleRegistration } from "@/lib/utils";
import { DomainError } from "@/lib/parking-service";
import { isCustomerOnly } from "@/lib/rbac";

const createVehicleSchema = z.object({
  customerName: z.string().trim().min(2, "Customer name is required").optional(),
  registrationNumber: z.string().min(1, "Vehicle registration number is required"),
  categoryId: z.string().uuid("Valid vehicle category is required"),
  customerId: z.string().uuid().optional().nullable(),
  customerPhone: z.string().trim().max(20).optional(),
  make: z.string().optional(),
  model: z.string().optional(),
  color: z.string().optional(),
});

const CATEGORY_ORDER: Record<string, number> = { "2W": 1, "4W": 2, EV: 3 };

export async function GET(request: Request) {
  try {
    const user = await requirePermission("M01_CUSTOMERS", "view");
    const isCustomer = isCustomerOnly(user.roles);
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || 20)));

    const rawCategories = await prisma.vehicleCategory.findMany({
      where: { isActive: true },
      orderBy: { code: "asc" },
    });
    const categories = [...rawCategories].sort(
      (a, b) => (CATEGORY_ORDER[a.code] ?? 99) - (CATEGORY_ORDER[b.code] ?? 99)
    );

    let ownerFilter: Record<string, unknown> = {};
    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!ownCustomer) {
        return NextResponse.json({ items: [], total: 0, page, pageSize, categories });
      }
      ownerFilter = { customerId: ownCustomer.id };
    }

    const searchFilter = q
      ? {
          OR: [
            { registrationNumber: { contains: normalizeVehicleNumber(q), mode: "insensitive" as const } },
            ...(!isCustomer
              ? [
                  { customer: { fullName: { contains: q, mode: "insensitive" as const } } },
                  { customer: { phone: { contains: q, mode: "insensitive" as const } } },
                ]
              : []),
          ],
        }
      : {};

    const where = { ...ownerFilter, ...searchFilter };

    const [items, total] = await Promise.all([
      prisma.vehicle.findMany({
        where,
        include: {
          category: true,
          customer: true,
          activeSession: { include: { slot: true } },
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      prisma.vehicle.count({ where }),
    ]);

    return NextResponse.json({ items, total, page, pageSize, categories });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M01_CUSTOMERS", "create");
    const isCustomer = isCustomerOnly(user.roles);
    const body = await request.json();
    const data = createVehicleSchema.parse(body);

    const validation = validateVehicleRegistration(data.registrationNumber);
    if (!validation.valid) {
      throw new DomainError(
        validation.error || "Invalid vehicle registration number format",
        "INVALID_PLATE",
        400
      );
    }
    const normalized = validation.normalized;

    const category = await prisma.vehicleCategory.findUnique({
      where: { id: data.categoryId },
    });
    if (!category || !category.isActive) {
      throw new DomainError("Valid active vehicle category is required", "INVALID_CATEGORY", 400);
    }

    const duplicate = await prisma.vehicle.findUnique({
      where: { registrationNumber: normalized },
    });
    if (duplicate) {
      throw new DomainError(
        `Vehicle ${normalized} is already registered`,
        "DUPLICATE_VEHICLE",
        409
      );
    }

    let resolvedCustomerId: string | null = null;

    if (isCustomer) {
      let ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
      });

      if (data.customerId && (!ownCustomer || data.customerId !== ownCustomer.id)) {
        throw new AuthorizationError(
          "Forbidden: customers can only register vehicles under their own account",
          403
        );
      }

      if (!ownCustomer) {
        ownCustomer = await prisma.customer.create({
          data: {
            userId: user.id,
            fullName: data.customerName?.trim() || user.name,
            phone: data.customerPhone?.trim() || "0000000000",
            email: user.email,
            isGuest: false,
          },
        });
      } else if (data.customerName && data.customerName.trim() !== ownCustomer.fullName) {
        ownCustomer = await prisma.customer.update({
          where: { id: ownCustomer.id },
          data: { fullName: data.customerName.trim() },
        });
      }
      resolvedCustomerId = ownCustomer.id;
    } else {
      if (data.customerId) {
        resolvedCustomerId = data.customerId;
      } else if (data.customerName) {
        const createdCustomer = await prisma.customer.create({
          data: {
            fullName: data.customerName.trim(),
            phone: data.customerPhone?.trim() || "N/A",
            isGuest: true,
          },
        });
        resolvedCustomerId = createdCustomer.id;
      }
    }

    const vehicle = await prisma.vehicle.create({
      data: {
        registrationNumber: normalized,
        categoryId: category.id,
        customerId: resolvedCustomerId,
        make: data.make?.trim() || null,
        model: data.model?.trim() || null,
        color: data.color?.trim() || null,
      },
      include: { category: true, customer: true },
    });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "VEHICLE_REGISTERED",
      module: "M01_CUSTOMERS",
      entityType: "Vehicle",
      entityId: vehicle.id,
      details: {
        registrationNumber: vehicle.registrationNumber,
        format: validation.format,
        category: vehicle.category.code,
      },
    });

    return NextResponse.json({ vehicle }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requirePermission("M01_CUSTOMERS", "edit");
    const isCustomer = isCustomerOnly(user.roles);
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      throw new DomainError("Vehicle ID is required", "MISSING_ID", 400);
    }

    const vehicle = await prisma.vehicle.findUnique({
      where: { id },
      include: {
        activeSession: true,
        _count: { select: { sessions: true, reservations: true, permits: true } },
      },
    });
    if (!vehicle) {
      throw new DomainError("Vehicle not found", "VEHICLE_NOT_FOUND", 404);
    }

    if (isCustomer) {
      const ownCustomer = await prisma.customer.findUnique({
        where: { userId: user.id },
        select: { id: true },
      });
      if (!ownCustomer || vehicle.customerId !== ownCustomer.id) {
        throw new AuthorizationError(
          "Forbidden: you can only manage vehicles belonging to your own account",
          403
        );
      }
    }

    if (vehicle.activeSession) {
      throw new DomainError(
        "Cannot remove a vehicle with an active parking session",
        "VEHICLE_ACTIVE_SESSION",
        409
      );
    }

    if (vehicle._count.sessions > 0 || vehicle._count.reservations > 0 || vehicle._count.permits > 0) {
      throw new DomainError(
        "Cannot delete a vehicle with historical sessions, reservations, or permits",
        "VEHICLE_HAS_HISTORY",
        409
      );
    }

    await prisma.vehicle.delete({ where: { id: vehicle.id } });

    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "VEHICLE_DELETED",
      module: "M01_CUSTOMERS",
      entityType: "Vehicle",
      entityId: vehicle.id,
      details: { registrationNumber: vehicle.registrationNumber },
    });

    return NextResponse.json({ deleted: true, id: vehicle.id });
  } catch (err) {
    return handleApiError(err);
  }
}
