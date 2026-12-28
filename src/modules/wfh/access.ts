import "server-only";
import { redirect } from "next/navigation";
import { requireModule, type CurrentUser } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { reportingManagerIdFor } from "@/modules/employees/queries";
import { canManageWfh } from "./rules";

/** HR sees every request. A reporting manager sees only their direct reports (`managerId`). Everyone else is refused. */
export async function requireWfhTeamView(): Promise<{ user: CurrentUser; managerId: string | null }> {
  const user = await requireModule("wfh");
  if (canManageWfh(user.role)) return { user, managerId: null };
  const managerId = await reportingManagerIdFor(user.id);
  if (!managerId) {
    await logAudit({ userId: user.id, action: "access.denied", entity: "module", entityId: "wfh:manage", detail: { role: user.role } });
    redirect("/forbidden");
  }
  return { user, managerId };
}
