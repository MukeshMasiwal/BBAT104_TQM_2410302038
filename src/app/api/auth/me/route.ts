import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getAccessibleModules } from "@/lib/rbac";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({
    user,
    accessibleModules: getAccessibleModules(user.roles),
  });
}
