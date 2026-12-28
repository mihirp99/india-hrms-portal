import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { teamScope } from "@/modules/employees/queries";
import { getOffDays } from "@/modules/leave/calendar";
import { WFH_PAGE_SIZE, type WfhFilters } from "./filters";
import { addDays, dbDateToIso, isoToDbDate, yearOf, type BusyRange, type EmployeeStatus, type WfhStatus } from "./rules";

export const NO_EMPLOYEE_MESSAGE =
  "Your portal login is not linked to an employee record yet, so work from home cannot be requested. Ask HR to open Employee master, find or create your record, and link your login to it. This page will then work.";

export interface LinkedEmployee {
  id: string;
  employeeCode: string;
  name: string;
  userId: string | null;
  dateOfJoining: string;
  dateOfLeaving: string | null;
  status: EmployeeStatus;
  reportingManagerName: string | null;
}

export async function getEmployeeByUser(userId: string): Promise<LinkedEmployee | null> {
  const found = await loadEmployee({ userId });
  return found && found.userId ? found : null;
}

export async function getEmployeeById(id: string): Promise<LinkedEmployee | null> {
  return loadEmployee({ id });
}

async function loadEmployee(where: { userId: string } | { id: string }): Promise<LinkedEmployee | null> {
  const e = await db.employee.findUnique({
    where,
    select: {
      id: true,
      employeeCode: true,
      firstName: true,
      lastName: true,
      userId: true,
      dateOfJoining: true,
      dateOfLeaving: true,
      status: true,
      reportingManager: { select: { firstName: true, lastName: true } },
    },
  });
  if (!e) return null;
  return {
    id: e.id,
    employeeCode: e.employeeCode,
    name: `${e.firstName} ${e.lastName}`.trim(),
    userId: e.userId,
    dateOfJoining: dbDateToIso(e.dateOfJoining),
    dateOfLeaving: e.dateOfLeaving ? dbDateToIso(e.dateOfLeaving) : null,
    status: e.status,
    reportingManagerName: e.reportingManager ? `${e.reportingManager.firstName} ${e.reportingManager.lastName}`.trim() : null,
  };
}

/** Employees HR can request for: not exited, and with a portal login so the approval can be routed. */
export async function listRequestableEmployees(): Promise<Array<{ id: string; name: string; employeeCode: string }>> {
  const rows = await db.employee.findMany({
    where: { status: { not: "EXITED" }, userId: { not: null } },
    select: { id: true, firstName: true, lastName: true, employeeCode: true },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    take: 500,
  });
  return rows.map((e) => ({ id: e.id, name: `${e.firstName} ${e.lastName}`.trim(), employeeCode: e.employeeCode }));
}

export interface WfhRequestRow {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: WfhStatus;
  approvalRequestId: string | null;
  createdAt: Date;
  decidedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
}

const requestInclude = {
  employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, userId: true } },
} satisfies Prisma.WfhRequestInclude;

type RequestRecord = Prisma.WfhRequestGetPayload<{ include: typeof requestInclude }>;

function toRow(r: RequestRecord): WfhRequestRow {
  return {
    id: r.id,
    employeeId: r.employeeId,
    employeeName: `${r.employee.firstName} ${r.employee.lastName}`.trim(),
    employeeCode: r.employee.employeeCode,
    startDate: dbDateToIso(r.startDate),
    endDate: dbDateToIso(r.endDate),
    days: r.days,
    reason: r.reason,
    status: r.status,
    approvalRequestId: r.approvalRequestId,
    createdAt: r.createdAt,
    decidedAt: r.decidedAt,
    cancelledAt: r.cancelledAt,
    cancelReason: r.cancelReason,
  };
}

export async function listRequestsForEmployee(employeeId: string, limit = 100): Promise<WfhRequestRow[]> {
  const rows = await db.wfhRequest.findMany({
    where: { employeeId },
    include: requestInclude,
    orderBy: [{ startDate: "desc" }, { createdAt: "desc" }],
    take: limit,
  });
  return rows.map(toRow);
}

export async function listBusyRanges(employeeId: string, exceptWfhId?: string): Promise<BusyRange[]> {
  const [wfh, leave] = await Promise.all([
    db.wfhRequest.findMany({
      where: { employeeId, status: { in: ["PENDING", "APPROVED"] }, ...(exceptWfhId ? { id: { not: exceptWfhId } } : {}) },
      select: { startDate: true, endDate: true, status: true },
      take: 2000,
    }),
    db.leaveRequest.findMany({
      where: { employeeId, status: { in: ["PENDING", "APPROVED"] } },
      select: { startDate: true, endDate: true, status: true, leaveType: { select: { name: true } } },
      take: 2000,
    }),
  ]);
  return [
    ...wfh.map((r) => ({
      startDate: dbDateToIso(r.startDate),
      endDate: dbDateToIso(r.endDate),
      status: r.status as "PENDING" | "APPROVED",
      label: "another work-from-home request",
    })),
    ...leave.map((r) => ({
      startDate: dbDateToIso(r.startDate),
      endDate: dbDateToIso(r.endDate),
      status: r.status as "PENDING" | "APPROVED",
      label: r.leaveType.name,
    })),
  ];
}

export async function holidaysForWindow(today: string): Promise<string[]> {
  const from = addDays(today, -1);
  const to = `${yearOf(today) + 1}-12-31`;
  return [...(await getOffDays(from, to))];
}

/** `managerId` limits the list and the status counts to that person's direct reports. */
export async function listAllRequests(filters: WfhFilters, managerId: string | null = null) {
  const scope = teamScope(managerId);
  const terms = filters.q.split(" ").filter(Boolean).slice(0, 6);
  const where: Prisma.WfhRequestWhereInput = {
    ...scope,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.from ? { endDate: { gte: isoToDbDate(filters.from) } } : {}),
    ...(filters.to ? { startDate: { lte: isoToDbDate(filters.to) } } : {}),
    ...(terms.length
      ? {
          AND: terms.map((term) => ({
            employee: {
              OR: [
                { firstName: { contains: term, mode: "insensitive" as const } },
                { lastName: { contains: term, mode: "insensitive" as const } },
                { employeeCode: { contains: term, mode: "insensitive" as const } },
              ],
            },
          })),
        }
      : {}),
  };
  const [total, rows, counts] = await Promise.all([
    db.wfhRequest.count({ where }),
    db.wfhRequest.findMany({ where, include: requestInclude, orderBy: { createdAt: "desc" }, skip: (filters.page - 1) * WFH_PAGE_SIZE, take: WFH_PAGE_SIZE }),
    db.wfhRequest.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
  ]);
  const byStatus: Record<WfhStatus, number> = { PENDING: 0, APPROVED: 0, REJECTED: 0, CANCELLED: 0 };
  for (const c of counts) byStatus[c.status] = c._count._all;
  return { rows: rows.map(toRow), total, pages: Math.max(1, Math.ceil(total / WFH_PAGE_SIZE)), byStatus };
}

export interface WfhRequestDetail extends WfhRequestRow {
  ownerUserId: string | null;
  appliedByName: string | null;
  appliedByOther: boolean;
}

export async function getRequestDetail(id: string): Promise<WfhRequestDetail | null> {
  const r = await db.wfhRequest.findUnique({
    where: { id },
    include: { ...requestInclude, appliedBy: { select: { id: true, name: true } } },
  });
  if (!r) return null;
  return {
    ...toRow(r),
    ownerUserId: r.employee.userId,
    appliedByName: r.appliedBy?.name ?? null,
    appliedByOther: r.appliedById !== null && r.appliedById !== r.employee.userId,
  };
}

export async function countPending(): Promise<number> {
  return db.wfhRequest.count({ where: { status: "PENDING" } });
}
