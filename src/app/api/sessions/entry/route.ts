import { NextResponse } from "next/server";
import { z } from "zod";
import QRCode from "qrcode";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { processVehicleEntry } from "@/lib/parking-service";
import { assertLocationAccess, getUserScopeContext } from "@/lib/scope";

const entrySchema = z.object({
  registrationNumber: z.string().min(1, "Vehicle registration number is required"),
  vehicleCategoryId: z.string().uuid("Vehicle category is required"),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  locationId: z.string().uuid("Parking location is required"),
  gateId: z.string().uuid().optional(),
  preferredSlotId: z.string().uuid().optional(),
  isException: z.boolean().optional(),
  exceptionReason: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M03_ENTRY_EXIT", "create");
    const scope = await getUserScopeContext(user);
    const body = await request.json();
    const data = entrySchema.parse(body);

    assertLocationAccess(scope, data.locationId);

    const result = await processVehicleEntry({
      ...data,
      operatorId: user.id,
      operatorEmail: user.email,
    });

    const qrDataUrl = await QRCode.toDataURL(result.ticket.qrPayload, {
      width: 240,
      margin: 2,
    });

    return NextResponse.json(
      {
        ...result,
        qrDataUrl,
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
