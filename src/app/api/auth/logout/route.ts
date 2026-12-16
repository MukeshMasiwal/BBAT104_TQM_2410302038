import { NextResponse } from "next/server";
import { getSessionUser, revokeCurrentSession } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST() {
  const user = await getSessionUser();
  await revokeCurrentSession();
  if (user) {
    await recordAuditLog({
      actorId: user.id,
      actorEmail: user.email,
      action: "LOGOUT",
      module: "M10_ADMIN",
      entityType: "User",
      entityId: user.id,
    });
  }
  return NextResponse.json({ success: true });
}
