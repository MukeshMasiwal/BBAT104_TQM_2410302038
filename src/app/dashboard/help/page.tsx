import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { HelpClient } from "@/components/modules/help-client";

export default async function HelpPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <DashboardShell user={user} title="Help Center, User Guide & FAQ">
      <HelpClient userRoles={user.roles} />
    </DashboardShell>
  );
}
