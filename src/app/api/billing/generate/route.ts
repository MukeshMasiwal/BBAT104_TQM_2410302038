import { NextResponse } from "next/server";
import { z } from "zod";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { generateOrUpdateBillForSession } from "@/lib/parking-service";

const generateBillSchema = z.object({
  sessionId: z.string().uuid(),
  isLostTicket: z.boolean().optional(),
  discountAmount: z.number().min(0).optional(),
});

export async function POST(request: Request) {
  try {
    const user = await requirePermission("M05_BILLING", "create");
    const body = await request.json();
    const data = generateBillSchema.parse(body);

    const bill = await generateOrUpdateBillForSession({
      sessionId: data.sessionId,
      isLostTicket: data.isLostTicket,
      discountAmount: data.discountAmount,
      actorId: user.id,
    });

    return NextResponse.json({ bill });
  } catch (err) {
    return handleApiError(err);
  }
}
