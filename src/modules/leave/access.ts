import "server-only";
import { redirect } from "next/navigation";
import { requireModule, type CurrentUser } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { canManageLeave } from "./rules";

/**
 * The leave module is open to every signed-in role (registry), but its management screens (team calendar, all requests,
 * balances, leave types) are for Admin and HR only. Everybody else is sent to /forbidden and the attempt is audited.
 */
export async function requireLeaveManager(): Promise<CurrentUser> {
  const user = await requireModule("leave");
  if (!canManageLeave(user.role)) {
    await logAudit({ userId: user.id, action: "access.denied", entity: "module", entityId: "leave:manage", detail: { role: user.role } });
    redirect("/forbidden");
  }
  return user;
}
