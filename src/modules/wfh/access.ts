import "server-only";
import { redirect } from "next/navigation";
import { requireModule, type CurrentUser } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { canManageWfh } from "./rules";

/** All requests is Admin and HR only. Everyone else is sent to /forbidden and the attempt is audited. */
export async function requireWfhManager(): Promise<CurrentUser> {
  const user = await requireModule("wfh");
  if (!canManageWfh(user.role)) {
    await logAudit({ userId: user.id, action: "access.denied", entity: "module", entityId: "wfh:manage", detail: { role: user.role } });
    redirect("/forbidden");
  }
  return user;
}
