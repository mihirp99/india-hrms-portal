import "server-only";
import { db } from "@/lib/db";
import type { Role } from "@/lib/rbac/roles";
import type { EmployeeStatus } from "./schema";

export interface ReportingManager {
  employeeId: string;
  name: string;
  status: EmployeeStatus;
  /** The manager's portal login, when they have one. Null = they cannot approve anything in the portal. */
  userId: string | null;
  userActive: boolean;
  userRole: Role | null;
}

/**
 * The reporting manager of the person who owns this portal login, or null when they have no employee record,
 * no manager, or the manager cannot be resolved. Other modules (leave, WFH, ...) can call this to show
 * "your manager"; the approval resolver uses it to route requests.
 */
export async function findReportingManager(requesterUserId: string): Promise<ReportingManager | null> {
  const employee = await db.employee.findUnique({
    where: { userId: requesterUserId },
    select: {
      reportingManager: { select: { id: true, firstName: true, lastName: true, status: true, userId: true, user: { select: { status: true, role: true } } } },
    },
  });
  const m = employee?.reportingManager;
  if (!m) return null;
  return { employeeId: m.id, name: `${m.firstName} ${m.lastName}`.trim(), status: m.status, userId: m.userId, userActive: m.user?.status === "ACTIVE", userRole: m.user?.role ?? null };
}
