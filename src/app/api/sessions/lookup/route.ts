import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { requirePermission } from "@/lib/auth";
import { handleApiError } from "@/lib/api-handler";
import { lookupSessionForExit } from "@/lib/parking-service";

export async function GET(request: Request) {
  try {
    await requirePermission("M03_ENTRY_EXIT", "view");
    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q") || "";

    const result = await lookupSessionForExit(q);
    const qrDataUrl = result.session.ticket
      ? await QRCode.toDataURL(result.session.ticket.qrPayload, { width: 180, margin: 1 })
      : null;

    return NextResponse.json({ ...result, qrDataUrl });
  } catch (err) {
    return handleApiError(err);
  }
}
