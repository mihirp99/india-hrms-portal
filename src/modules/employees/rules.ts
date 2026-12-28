import { isAdminRole, ROLES, type Role } from "@/lib/rbac/roles";
import type { StepSpec } from "@/modules/approvals/rules";
import { STATUS_LABELS, type EmployeeStatus } from "./schema";

/**
 * Business rules of the Employee master. Pure functions (no database, no `server-only`) so `npm test` covers them.
 */

// ------------------------------------------------------------------ roles

/** Super Admin, Admin and HR may add or change employee records. Finance may open records but not change them. */
export const EMPLOYEE_ROLES: readonly Role[] = ["SUPER_ADMIN", "ADMIN", "HR"];

export function canManageEmployees(role: Role): boolean {
  return EMPLOYEE_ROLES.includes(role);
}

/** Admin, HR and Finance may see masked PAN, Aadhaar and UAN and reveal them. Super Admin never sees these values. */
export function canViewSensitive(role: Role): boolean {
  return role === "ADMIN" || role === "HR" || role === "FINANCE";
}

/** Reveal is the same set of roles as viewing. Super Admin is excluded on purpose. */
export function canRevealSensitive(role: Role): boolean {
  return canViewSensitive(role);
}

/** Personal and family details, portal access and the activity history stay with the roles that manage records. */
export function canViewPersonalDetails(role: Role): boolean {
  return canManageEmployees(role);
}

/** Roles a person may give to a portal login they create for an employee. HR can only create ordinary Staff logins. */
export function assignableLoginRoles(actorRole: Role): readonly Role[] {
  if (actorRole === "SUPER_ADMIN") return ["STAFF", ...ROLES.filter((role) => role !== "STAFF")];
  if (actorRole === "ADMIN") return ["STAFF", ...ROLES.filter((role) => role !== "STAFF" && role !== "SUPER_ADMIN")];
  return actorRole === "HR" ? ["STAFF"] : [];
}

const SENSITIVE_WRITE_KEYS = ["panNumber", "aadhaarLast4", "aadhaarNumber", "uanNumber", "clearSensitive"] as const;

/** Employee master must not accept PAN, Aadhaar or UAN. Those are saved only from My profile. */
export function sensitiveWriteAttempted(values: Record<string, string>): boolean {
  return SENSITIVE_WRITE_KEYS.some((key) => {
    const value = values[key]?.trim() ?? "";
    return value !== "" && value !== "false";
  });
}

export const SENSITIVE_WRITE_BLOCKED = "PAN, Aadhaar and UAN can be added or changed only by the employee in My profile.";

// ------------------------------------------------------------------ employee code

/** Prefix of generated employee codes, for example SCI-0001. Change it here if the company wants another style. */
export const EMPLOYEE_CODE_PREFIX = "SCI-";
export const EMPLOYEE_CODE_WIDTH = 4;

/** The next code after the highest existing "<prefix><number>". Codes without the prefix are ignored. */
export function nextEmployeeCode(existingCodes: readonly string[], prefix: string = EMPLOYEE_CODE_PREFIX, width: number = EMPLOYEE_CODE_WIDTH): string {
  let highest = 0;
  for (const code of existingCodes) {
    if (!code.startsWith(prefix)) continue;
    const digits = code.slice(prefix.length);
    if (!/^\d+$/.test(digits)) continue;
    highest = Math.max(highest, Number.parseInt(digits, 10));
  }
  return `${prefix}${String(highest + 1).padStart(width, "0")}`;
}

// ------------------------------------------------------------------ reporting line

export type ManagerMap = ReadonlyMap<string, string | null>;

/**
 * Walks up from `managerId` and checks that `employeeId` is not on the way. Returns a friendly message when the
 * assignment is not allowed (the person themselves, or someone who already reports to them, directly or not).
 * `managerOf` maps every employee id to the id of their current manager (null = none). It tolerates data that
 * already contains a loop (it stops instead of running forever).
 */
export function findManagerProblem(input: { employeeId: string; managerId: string; managerOf: ManagerMap }): string | null {
  const { employeeId, managerId, managerOf } = input;
  if (managerId === employeeId) return "An employee cannot be their own reporting manager.";
  const seen = new Set<string>();
  let current: string | null | undefined = managerId;
  while (current) {
    if (current === employeeId) return "This would create a reporting loop: the chosen manager already reports to this employee (directly or through someone else).";
    if (seen.has(current)) break;
    seen.add(current);
    current = managerOf.get(current);
  }
  return null;
}

/** A manager must be a current employee. */
export function checkManagerEligible(manager: { status: EmployeeStatus } | null): string | null {
  if (!manager) return "The chosen reporting manager does not exist.";
  if (manager.status === "EXITED") return "The chosen reporting manager has left the company. Choose a current employee.";
  return null;
}

/** The chain of managers above an employee, nearest first (used to show the reporting line). Stops at loops. */
export function managerChain(employeeId: string, managerOf: ManagerMap, limit = 20): string[] {
  const chain: string[] = [];
  const seen = new Set<string>([employeeId]);
  let current = managerOf.get(employeeId);
  while (current && !seen.has(current) && chain.length < limit) {
    chain.push(current);
    seen.add(current);
    current = managerOf.get(current);
  }
  return chain;
}

// ------------------------------------------------------------------ status

export const STATUS_TRANSITIONS: Record<EmployeeStatus, readonly EmployeeStatus[]> = {
  ACTIVE: ["ON_NOTICE", "EXITED"],
  ON_NOTICE: ["ACTIVE", "EXITED"],
  EXITED: ["ACTIVE"],
};

export interface StatusChangeCheck {
  from: EmployeeStatus;
  to: EmployeeStatus;
  dateOfJoining: string;
  /** Last working day typed by the user (YYYY-MM-DD) or empty. */
  dateOfLeaving?: string | null;
  today: string;
  directReportCount: number;
}

export type StatusChangeResult = { ok: true; dateOfLeaving: string | null } | { ok: false; error: string };

/**
 * Validates a status change and decides the leaving date to store:
 * - EXITED needs a last working day (not before joining, not more than 30 days in the future).
 * - ON_NOTICE may carry the expected last working day (optional, not before joining).
 * - back to ACTIVE clears the leaving date.
 * Somebody with direct reports cannot exit until those people have a new manager.
 */
export function checkStatusChange(input: StatusChangeCheck): StatusChangeResult {
  const { from, to, dateOfJoining, today, directReportCount } = input;
  if (from === to) return { ok: false, error: `This employee is already ${STATUS_LABELS[to].toLowerCase()}.` };
  if (!STATUS_TRANSITIONS[from].includes(to)) {
    return { ok: false, error: `An employee who is ${STATUS_LABELS[from].toLowerCase()} cannot be marked ${STATUS_LABELS[to].toLowerCase()} directly.${from === "EXITED" ? " Reinstate them as Active first." : ""}` };
  }

  const leaving = input.dateOfLeaving?.trim() ? input.dateOfLeaving.trim() : null;

  if (to === "ACTIVE") return { ok: true, dateOfLeaving: null };

  if (to === "EXITED") {
    if (!leaving) return { ok: false, error: "Enter the last working day." };
    if (directReportCount > 0) {
      return { ok: false, error: `${directReportCount} ${directReportCount === 1 ? "person reports" : "people report"} to this employee. Give them a new reporting manager before marking this employee as exited.` };
    }
  }
  if (leaving) {
    if (leaving < dateOfJoining) return { ok: false, error: "The last working day cannot be before the date of joining." };
    if (to === "EXITED" && leaving > addDaysIso(today, 30)) return { ok: false, error: "The last working day is too far in the future. Mark the employee as exited on or shortly before that day." };
  }
  return { ok: true, dateOfLeaving: leaving };
}

function addDaysIso(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// ------------------------------------------------------------------ change tracking

/** Names (never values) of the fields that differ. Dates and primitives are compared by their string form. */
export function changedFieldNames<T extends Record<string, unknown>>(before: T, after: T, fields: readonly (keyof T & string)[]): string[] {
  const norm = (v: unknown) => (v === undefined || v === null || v === "" ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v));
  return fields.filter((f) => norm(before[f]) !== norm(after[f]));
}

// ------------------------------------------------------------------ display

export function fullName(e: { firstName: string; lastName: string }): string {
  return `${e.firstName} ${e.lastName}`.trim();
}

export function initialsOf(e: { firstName: string; lastName: string }): string {
  return `${e.firstName.charAt(0)}${e.lastName.charAt(0)}`.toUpperCase();
}

// ------------------------------------------------------------------ approvals

/**
 * Approval steps for a request made by an employee: the reporting manager first (when the manager has an active
 * portal login and has not left), then HR. Without a usable manager it is HR only, exactly like the default.
 */
export function buildApprovalSteps(input: { requesterUserId: string; manager: { userId: string | null; userActive: boolean; employeeStatus: EmployeeStatus } | null }): StepSpec[] {
  const { manager, requesterUserId } = input;
  const usable = manager && manager.userId && manager.userActive && manager.employeeStatus !== "EXITED" && manager.userId !== requesterUserId;
  return usable ? [{ approverUserId: manager.userId as string }, { approverRole: "HR" }] : [{ approverRole: "HR" }];
}
