import "server-only";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";

/**
 * After the first successful password reset, make sure the login is active and linked
 * to the employee whose work email matches. HR does not have to do this by hand.
 */
export async function activateAndLinkPortalAccess(userId: string): Promise<void> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, status: true, employee: { select: { id: true } } },
  });
  if (!user || user.status === "DELETED") return;

  if (user.status !== "ACTIVE") {
    await db.user.update({
      where: { id: user.id },
      data: { status: "ACTIVE", failedLoginCount: 0, lockedUntil: null },
    });
    await logAudit({ userId: user.id, action: "user.activated", entity: "user", entityId: user.id, detail: { email: user.email, reason: "first_password_reset" } });
  }

  if (user.employee) return;

  const employee = await db.employee.findFirst({
    where: { workEmail: { equals: user.email, mode: "insensitive" }, userId: null, status: { not: "EXITED" } },
    select: { id: true, employeeCode: true },
  });
  if (!employee) return;

  await db.employee.update({ where: { id: employee.id }, data: { userId: user.id } });
  await logAudit({
    userId: user.id,
    action: "employee.user_linked",
    entity: "employee",
    entityId: employee.id,
    detail: { employeeCode: employee.employeeCode, linkedUserId: user.id, reason: "first_password_reset" },
  });
}
