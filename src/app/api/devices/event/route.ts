import { NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/api-handler";
import { DomainError } from "@/lib/parking-service";

const deviceEventSchema = z.object({
  deviceCode: z.string().min(2),
  eventType: z.enum(["ANPR_READ", "QR_SCAN", "BARRIER_ACK", "HEARTBEAT"]),
  payload: z.record(z.string(), z.unknown()),
});

export async function POST(request: Request) {
  try {
    const apiKey = request.headers.get("x-device-key");
    if (!apiKey) {
      return NextResponse.json({ error: "Missing device API key" }, { status: 401 });
    }

    const body = await request.json();
    const data = deviceEventSchema.parse(body);

    const device = await prisma.device.findUnique({
      where: { deviceCode: data.deviceCode },
      include: { gate: true },
    });

    const keyHash = crypto.createHash("sha256").update(apiKey).digest("hex");
    if (!device || !device.isActive || device.apiKeyHash !== keyHash) {
      throw new DomainError("Invalid or inactive device credentials", "DEVICE_UNAUTHORIZED", 401);
    }

    const event = await prisma.$transaction(async (tx) => {
      await tx.device.update({
        where: { id: device.id },
        data: { lastSeenAt: new Date() },
      });

      return tx.deviceEvent.create({
        data: {
          deviceId: device.id,
          eventType: data.eventType,
          payload: data.payload as never,
          decision: "ACKNOWLEDGED",
        },
      });
    });

    return NextResponse.json({ acknowledged: true, eventId: event.id, decision: event.decision });
  } catch (err) {
    return handleApiError(err);
  }
}
