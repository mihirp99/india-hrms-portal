import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { canLeadTeam, isReportingManagerRole, type Role } from "@/lib/rbac/roles";
import { EMPLOYEES_PAGE_SIZE, searchTerms, type EmployeeFilters } from "./filters";
import type { ManagerMap } from "./rules";

const listSelect = {
  id: true,
  employeeCode: true,
  firstName: true,
  lastName: true,
  workEmail: true,
  status: true,
  employmentType: true,
  dateOfJoining: true,
  userId: true,
  department: { select: { name: true } },
  designation: { select: { name: true } },
  location: { select: { name: true } },
  reportingManager: { select: { id: true, firstName: true, lastName: true } },
  sensitive: { select: { id: true } },
} satisfies Prisma.EmployeeSelect;

export function buildEmployeeWhere(filters: EmployeeFilters, searchPhone = true): Prisma.EmployeeWhereInput {
  const terms = searchTerms(filters.q);
  return {
    ...(filters.departmentId ? { departmentId: filters.departmentId } : {}),
    ...(filters.designationId ? { designationId: filters.designationId } : {}),
    ...(filters.locationId ? { locationId: filters.locationId } : {}),
    ...(filters.managerId ? { reportingManagerId: filters.managerId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(terms.length
      ? {
          AND: terms.map((term) => ({
            OR: [
              { firstName: { contains: term, mode: "insensitive" as const } },
              { lastName: { contains: term, mode: "insensitive" as const } },
              { workEmail: { contains: term, mode: "insensitive" as const } },
              { employeeCode: { contains: term, mode: "insensitive" as const } },
              ...(searchPhone ? [{ phone: { contains: term.replace(/[\s-]/g, "") } }] : []),
            ],
          })),
        }
      : {}),
  };
}

export async function listEmployees(filters: EmployeeFilters, searchPhone = true) {
  const where = buildEmployeeWhere(filters, searchPhone);
  const [total, rows, totals] = await Promise.all([
    db.employee.count({ where }),
    db.employee.findMany({
      where,
      orderBy: [{ firstName: "asc" }, { lastName: "asc" }, { employeeCode: "asc" }],
      skip: (filters.page - 1) * EMPLOYEES_PAGE_SIZE,
      take: EMPLOYEES_PAGE_SIZE,
      select: listSelect,
    }),
    db.employee.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const byStatus = { ACTIVE: 0, ON_NOTICE: 0, EXITED: 0 };
  for (const t of totals) byStatus[t.status] = t._count._all;
  return { rows, total, pages: Math.max(1, Math.ceil(total / EMPLOYEES_PAGE_SIZE)), byStatus, all: byStatus.ACTIVE + byStatus.ON_NOTICE + byStatus.EXITED };
}

export interface Option {
  id: string;
  label: string;
}

/** Choices for the filters and forms. `include` keeps an inactive value selectable when it is already in use. */
export async function listFormOptions(include: { departmentId?: string; designationId?: string; locationId?: string } = {}) {
  const pick = (selected?: string) => ({ OR: [{ isActive: true }, ...(selected ? [{ id: selected }] : [])] });
  const [departments, designations, locations] = await Promise.all([
    db.department.findMany({ where: pick(include.departmentId), orderBy: { name: "asc" }, select: { id: true, name: true, isActive: true } }),
    db.designation.findMany({ where: pick(include.designationId), orderBy: { name: "asc" }, select: { id: true, name: true, isActive: true } }),
    db.location.findMany({ where: pick(include.locationId), orderBy: { name: "asc" }, select: { id: true, name: true, isActive: true } }),
  ]);
  const label = (r: { name: string; isActive: boolean }) => (r.isActive ? r.name : `${r.name} (inactive)`);
  return {
    departments: departments.map((r) => ({ id: r.id, label: label(r) })),
    designations: designations.map((r) => ({ id: r.id, label: label(r) })),
    locations: locations.map((r) => ({ id: r.id, label: label(r) })),
  };
}

/** Current employees who can be chosen as a manager (everyone who has not exited), optionally without one person. */
export async function listManagerOptions(excludeId?: string, opts: { withCode?: boolean } = {}): Promise<Option[]> {
  const rows = await db.employee.findMany({
    where: { status: { not: "EXITED" }, ...(excludeId ? { id: { not: excludeId } } : {}) },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    select: { id: true, employeeCode: true, firstName: true, lastName: true },
  });
  const withCode = opts.withCode !== false;
  return rows.map((r) => ({ id: r.id, label: withCode ? `${r.firstName} ${r.lastName} (${r.employeeCode})` : `${r.firstName} ${r.lastName}` }));
}

/** Everybody's manager id, for loop detection and the reporting line. Small table, one cheap query. */
export async function loadManagerMap(): Promise<ManagerMap> {
  const rows = await db.employee.findMany({ select: { id: true, reportingManagerId: true } });
  return new Map(rows.map((r) => [r.id, r.reportingManagerId]));
}

export async function getEmployee(id: string) {
  return db.employee.findUnique({
    where: { id },
    include: {
      department: { select: { id: true, name: true, code: true } },
      designation: { select: { id: true, name: true, code: true } },
      location: { select: { id: true, name: true } },
      reportingManager: { select: { id: true, employeeCode: true, firstName: true, lastName: true, status: true, userId: true } },
      directReports: {
        orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
        select: { id: true, employeeCode: true, firstName: true, lastName: true, status: true, designation: { select: { name: true } } },
      },
      user: { select: { id: true, name: true, email: true, role: true, status: true, mustChangePassword: true, lastLoginAt: true } },
      createdBy: { select: { name: true } },
      onboarding: { select: { id: true, status: true } },
      sensitive: {
        select: { panNumberEnc: true, aadhaarLast4Enc: true, uanNumberEnc: true, updatedAt: true },
      },
    },
  });
}

export type EmployeeDetail = NonNullable<Awaited<ReturnType<typeof getEmployee>>>;

/** Active portal users that do not belong to an employee yet (for "Link existing login"). */
export async function listLinkableUsers() {
  return db.user.findMany({
    where: { status: "ACTIVE", employee: { is: null } },
    orderBy: [{ name: "asc" }, { email: "asc" }],
    select: { id: true, name: true, email: true, role: true },
  });
}

export const ACTIVITY_LIMIT = 50;

/** The audit trail of ONE employee (changes, status, manager, access, sensitive views). Field names only, never values. */
export async function listEmployeeActivity(employeeId: string) {
  return db.auditLog.findMany({
    where: { entity: "employee", entityId: employeeId },
    orderBy: { createdAt: "desc" },
    take: ACTIVITY_LIMIT,
    select: { id: true, action: true, detail: true, createdAt: true, user: { select: { name: true } } },
  });
}

/** Names for a list of employee ids, in the order given (used for the chain of managers). */
export async function listEmployeeBriefs(ids: readonly string[]) {
  if (ids.length === 0) return [];
  const rows = await db.employee.findMany({ where: { id: { in: [...ids] } }, select: { id: true, firstName: true, lastName: true, employeeCode: true } });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids.map((id) => byId.get(id)).filter((r): r is NonNullable<typeof r> => r !== undefined);
}

const ACTIVE_EMPLOYEES: ("ACTIVE" | "ON_NOTICE")[] = ["ACTIVE", "ON_NOTICE"];

/**
 * The employee id of a person who may see their team, otherwise null. The login must be linked to an active employee.
 * A Finance user also needs at least one active direct report.
 */
export async function reportingManagerIdFor(user: { id: string; role: Role }): Promise<string | null> {
  if (!canLeadTeam(user.role)) return null;
  const me = await db.employee.findFirst({
    where: {
      userId: user.id,
      status: { in: ACTIVE_EMPLOYEES },
      ...(isReportingManagerRole(user.role) ? {} : { directReports: { some: { status: { in: ACTIVE_EMPLOYEES } } } }),
    },
    select: { id: true },
  });
  return me?.id ?? null;
}

/** True when `employeeId` reports directly to this Reporting Manager or Finance user. */
export async function isDirectReportOf(user: { id: string; role: Role }, employeeId: string): Promise<boolean> {
  if (!canLeadTeam(user.role)) return false;
  const found = await db.employee.findFirst({
    where: { id: employeeId, status: { in: ACTIVE_EMPLOYEES }, reportingManager: { userId: user.id, status: { in: ACTIVE_EMPLOYEES } } },
    select: { id: true },
  });
  return found !== null;
}

/** Limits a request list to the active direct reports of `managerId`. Null means no limit. */
export function teamScope(managerId: string | null): { employee?: Prisma.EmployeeWhereInput } {
  return managerId ? { employee: { reportingManagerId: managerId, status: { in: ACTIVE_EMPLOYEES } } } : {};
}
