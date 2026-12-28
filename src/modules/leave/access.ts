import "server-only";
import { redirect } from "next/navigation";
import { requireModule, type CurrentUser } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { reportingManagerIdFor } from "@/modules/employees/queries";
import { canManageLeave } from "./rules";

/**
 * The leave module is open to every signed-in role (registry), but its management screens (balances, leave types)
 * are for HR only. Everybody else is sent to /forbidden and the attempt is audited.
 */
export async function requireLeaveManager(): Promise<CurrentUser> {
  const user = await requireModule("leave");
  if (!canManageLeave(user.role)) {
    await logAudit({ userId: user.id, action: "access.denied", entity: "module", entityId: "leave:manage", detail: { role: user.role } });
    redirect("/forbidden");
  }
  return user;
}

/** HR sees every request. A reporting manager sees only their direct reports (`managerId`). Everyone else is refused. */
export async function requireLeaveTeamView(): Promise<{ user: CurrentUser; managerId: string | null }> {
  const user = await requireModule("leave");
  if (canManageLeave(user.role)) return { user, managerId: null };
  const managerId = await reportingManagerIdFor(user.id);
  if (!managerId) {
    await logAudit({ userId: user.id, action: "access.denied", entity: "module", entityId: "leave:manage", detail: { role: user.role } });
    redirect("/forbidden");
  }
  return { user, managerId };
}
