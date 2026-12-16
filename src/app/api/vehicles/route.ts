import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { recordAuditLog } from "@/lib/audit";
import { isValidVehicleNumber, normalizeVehicleNumber } from "@/lib/utils";
import { DomainError } from "@/lib/parking-service";

const createVehicleSchema = z.object({
  registrationNumber: z.string().min(4),
  categoryId: z.string().uuid("Valid vehicle category is required"),
  customerId: z.string().uuid().optional().nullable(),
  make: z.string().optional(),
  model: z.string().optional(),
  color: z.string().optional(),
});

export async function GET(request: Request) {
  try {
    await requirePermission("M01_CUSTOMERS", "view");
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() || "";
    const page = Math.max(1, Number(searchParams.get("page") || 1));
    const pageSize = Math.min(50, Math.max(1, Number(searchParams.get("pageSize") || 20)));

    const where = q
      ? {
          OR: [
            { registrationNumber: { contains: normalizeVehicleNumber(q), mode: "insensitive" as const } },
            { customer: { fullName: { contains: q, mode: "insensitive" as const } } },
            { customer: { phone: { contains: q, mode: "insensitive" as const } } },
          ],
        }
      : {};

    const [items, total, categories] = await Promise.all([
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
      prisma.vehicleCategory.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }),
    ]);

    return NextResponse.json({ items, total, page, pageSize, categories });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M01_CUSTOMERS", "create");
    const body = await request.json();
    const data = createVehicleSchema.parse(body);

    const normalized = normalizeVehicleNumber(data.registrationNumber);
    if (!isValidVehicleNumber(normalized)) {
      throw new DomainError("Invalid vehicle registration number format", "INVALID_PLATE", 400);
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

    const vehicle = await prisma.vehicle.create({
      data: {
        registrationNumber: normalized,
        categoryId: data.categoryId,
        customerId: data.customerId || null,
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
      details: { registrationNumber: vehicle.registrationNumber, category: vehicle.category.code },
    });

    return NextResponse.json({ vehicle }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
