import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { teamScope } from "@/modules/employees/queries";
import { LEAVE_PAGE_SIZE, type LeaveFilters } from "./filters";
import { balancesForYear, parseDaysByYear, typeAppliesTo } from "./ledger";
import { dbDateToIso, isoToDbDate, roundDays, summariseLedger, type AccrualMode, type BalanceSummary, type EmploymentTypeValue, type EntryKind, type GenderValue, type LeaveHalf, type LeaveStatus, type RequestFact } from "./rules";

/** Reads for the Leave screens. Everything returned is plain data (numbers, strings) so it can be passed to client components. */

export const NO_EMPLOYEE_MESSAGE =
  "Your portal login is not linked to an employee record yet, so leave cannot be applied for. Ask HR to open Employee master, find or create your record, and link your login to it. This page will then work.";

export interface LinkedEmployee {
  id: string;
  employeeCode: string;
  name: string;
  userId: string | null;
  dateOfJoining: string;
  dateOfLeaving: string | null;
  gender: GenderValue | null;
  status: "ACTIVE" | "ON_NOTICE" | "EXITED";
  employmentType: EmploymentTypeValue;
  reportingManagerName: string | null;
}

export async function getEmployeeByUser(userId: string): Promise<LinkedEmployee | null> {
  const found = await loadEmployee({ userId });
  return found && found.userId ? found : null;
}

/** Any employee by id (Admin / HR applying on their behalf); `userId` is null when the person has no portal login yet. */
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
      gender: true,
      status: true,
      employmentType: true,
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
    gender: e.gender,
    status: e.status,
    employmentType: e.employmentType,
    reportingManagerName: e.reportingManager ? `${e.reportingManager.firstName} ${e.reportingManager.lastName}`.trim() : null,
  };
}

// ------------------------------------------------------------------ leave types

export interface LeaveTypeRow {
  id: string;
  name: string;
  code: string;
  annualQuota: number;
  isPaid: boolean;
  allowHalfDay: boolean;
  carryForwardLimit: number;
  allowNegativeBalance: boolean;
  maxConsecutiveDays: number | null;
  minNoticeDays: number;
  requiresReasonAlways: boolean;
  attachmentRequiredAfterDays: number | null;
  countWeekendsAndHolidays: boolean;
  applicableGender: GenderValue | null;
  isActive: boolean;
  sortOrder: number;
  accrualMode: AccrualMode;
  accrualPerMonth: number;
  maxAccumulation: number | null;
  advanceDaysAllowed: number;
  allowClubbing: boolean;
  lifetimeLimitCount: number | null;
  applicableEmploymentTypes: EmploymentTypeValue[];
  allowBackdated: boolean;
  requiredFields: string[];
  entitlementDaysPerEvent: number | null;
  validWithinDaysOfEvent: number | null;
  earliestStartDaysBeforeEvent: number | null;
  proofNote: string | null;
  blockedDuringNotice: boolean;
  prerequisiteTypeCode: string | null;
  proRataFirstYear: boolean;
  /** Requests plus ledger rows: a type with any use can be deactivated but never deleted. */
  usage: number;
}

type TypeRecord = Prisma.LeaveTypeGetPayload<{ include: { _count: { select: { requests: true; entries: true } } } }>;

function toTypeRow(t: TypeRecord): LeaveTypeRow {
  return {
    id: t.id,
    name: t.name,
    code: t.code,
    annualQuota: Number(t.annualQuota),
    isPaid: t.isPaid,
    allowHalfDay: t.allowHalfDay,
    carryForwardLimit: Number(t.carryForwardLimit),
    allowNegativeBalance: t.allowNegativeBalance,
    maxConsecutiveDays: t.maxConsecutiveDays,
    minNoticeDays: t.minNoticeDays,
    requiresReasonAlways: t.requiresReasonAlways,
    attachmentRequiredAfterDays: t.attachmentRequiredAfterDays,
    countWeekendsAndHolidays: t.countWeekendsAndHolidays,
    applicableGender: t.applicableGender,
    isActive: t.isActive,
    sortOrder: t.sortOrder,
    accrualMode: t.accrualMode,
    accrualPerMonth: Number(t.accrualPerMonth),
    maxAccumulation: t.maxAccumulation === null ? null : Number(t.maxAccumulation),
    advanceDaysAllowed: Number(t.advanceDaysAllowed),
    allowClubbing: t.allowClubbing,
    lifetimeLimitCount: t.lifetimeLimitCount,
    applicableEmploymentTypes: t.applicableEmploymentTypes,
    allowBackdated: t.allowBackdated,
    requiredFields: t.requiredFields,
    entitlementDaysPerEvent: t.entitlementDaysPerEvent === null ? null : Number(t.entitlementDaysPerEvent),
    validWithinDaysOfEvent: t.validWithinDaysOfEvent,
    earliestStartDaysBeforeEvent: t.earliestStartDaysBeforeEvent,
    proofNote: t.proofNote,
    blockedDuringNotice: t.blockedDuringNotice,
    prerequisiteTypeCode: t.prerequisiteTypeCode,
    proRataFirstYear: t.proRataFirstYear,
    usage: t._count.requests + t._count.entries,
  };
}

export async function listLeaveTypes(opts: { activeOnly?: boolean } = {}): Promise<LeaveTypeRow[]> {
  const rows = await db.leaveType.findMany({
    where: opts.activeOnly ? { isActive: true } : {},
    orderBy: [{ isActive: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { requests: true, entries: true } } },
  });
  return rows.map(toTypeRow);
}

// ------------------------------------------------------------------ balances

export interface BalanceCard {
  leaveTypeId: string;
  name: string;
  code: string;
  isPaid: boolean;
  isActive: boolean;
  annualQuota: number;
  allowNegativeBalance: boolean;
  accrualMode: AccrualMode;
  accrualPerMonth: number;
  advanceDaysAllowed: number;
  maxAccumulation: number | null;
  entitlementDaysPerEvent: number | null;
  /** Event types: how many requests (events) and days are pending or approved over the whole career. */
  eventsUsed: number;
  eventDaysUsed: number;
  summary: BalanceSummary;
  /** Days of requests waiting for approval in this year. */
  pending: number;
  available: number;
}

/** Days of PENDING requests per employee/type for one year, from the frozen daysByYear of each request. */
export async function pendingDaysByKey(year: number, where: { employeeId?: string; employeeIds?: string[] } = {}): Promise<Map<string, number>> {
  const rows = await db.leaveRequest.findMany({
    where: { status: "PENDING", ...(where.employeeId ? { employeeId: where.employeeId } : {}), ...(where.employeeIds ? { employeeId: { in: where.employeeIds } } : {}) },
    select: { employeeId: true, leaveTypeId: true, daysByYear: true },
  });
  const map = new Map<string, number>();
  for (const r of rows) {
    const part = parseDaysByYear(r.daysByYear).find((p) => p.year === year);
    if (!part) continue;
    const key = `${r.employeeId}:${r.leaveTypeId}`;
    map.set(key, roundDays((map.get(key) ?? 0) + part.days));
  }
  return map;
}

export async function getBalanceCards(employeeId: string, year: number, employee?: Pick<LinkedEmployee, "gender" | "employmentType">): Promise<BalanceCard[]> {
  const [types, entries, pending, eventRows] = await Promise.all([
    db.leaveType.findMany({ orderBy: [{ sortOrder: "asc" }, { name: "asc" }] }),
    db.leaveBalanceEntry.findMany({ where: { employeeId, year }, select: { leaveTypeId: true, kind: true, days: true } }),
    pendingDaysByKey(year, { employeeId }),
    db.leaveRequest.groupBy({ by: ["leaveTypeId"], where: { employeeId, status: { in: ["PENDING", "APPROVED"] }, leaveType: { accrualMode: "EVENT" } }, _count: { _all: true }, _sum: { days: true } }),
  ]);
  const events = new Map(eventRows.map((r) => [r.leaveTypeId, { count: r._count._all, days: Number(r._sum.days ?? 0) }]));
  const byType = new Map<string, Array<{ kind: EntryKind; days: number }>>();
  for (const e of entries) byType.set(e.leaveTypeId, [...(byType.get(e.leaveTypeId) ?? []), { kind: e.kind, days: Number(e.days) }]);
  return types
    .filter((t) => (t.isActive || byType.has(t.id) || events.has(t.id)) && (!employee || typeAppliesTo(t, employee)))
    .map((t) => {
      const summary = summariseLedger(byType.get(t.id) ?? []);
      const waiting = pending.get(`${employeeId}:${t.id}`) ?? 0;
      return {
        leaveTypeId: t.id,
        name: t.name,
        code: t.code,
        isPaid: t.isPaid,
        isActive: t.isActive,
        annualQuota: Number(t.annualQuota),
        allowNegativeBalance: t.allowNegativeBalance,
        accrualMode: t.accrualMode,
        accrualPerMonth: Number(t.accrualPerMonth),
        advanceDaysAllowed: Number(t.advanceDaysAllowed),
        maxAccumulation: t.maxAccumulation === null ? null : Number(t.maxAccumulation),
        entitlementDaysPerEvent: t.entitlementDaysPerEvent === null ? null : Number(t.entitlementDaysPerEvent),
        eventsUsed: events.get(t.id)?.count ?? 0,
        eventDaysUsed: events.get(t.id)?.days ?? 0,
        summary,
        pending: waiting,
        available: roundDays(summary.balance - waiting),
      };
    });
}

/** Balance and waiting days of EVERY active type for the given years, so the Apply dialog can preview without a round trip. */
export async function getAllTypeBalances(employeeId: string, years: number[]): Promise<Record<string, Record<string, { balance: number; pending: number }>>> {
  const result: Record<string, Record<string, { balance: number; pending: number }>> = {};
  const types = await db.leaveType.findMany({ where: { isActive: true }, select: { id: true } });
  for (const year of years) {
    const [balances, pending] = await Promise.all([balancesForYear(db, year, { employeeIds: [employeeId] }), pendingDaysByKey(year, { employeeId })]);
    for (const t of types) {
      (result[t.id] ??= {})[String(year)] = { balance: balances.get(`${employeeId}:${t.id}`) ?? 0, pending: pending.get(`${employeeId}:${t.id}`) ?? 0 };
    }
  }
  return result;
}

// ------------------------------------------------------------------ requests

export interface LeaveRequestRow {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeCode: string;
  leaveTypeId: string;
  typeName: string;
  typeCode: string;
  startDate: string;
  endDate: string;
  startHalf: LeaveHalf;
  endHalf: LeaveHalf;
  days: number;
  reason: string | null;
  status: LeaveStatus;
  approvalRequestId: string | null;
  createdAt: Date;
  decidedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
}

const requestInclude = {
  employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, userId: true } },
  leaveType: { select: { id: true, name: true, code: true } },
} satisfies Prisma.LeaveRequestInclude;

type RequestRecord = Prisma.LeaveRequestGetPayload<{ include: typeof requestInclude }>;

function toRequestRow(r: RequestRecord): LeaveRequestRow {
  return {
    id: r.id,
    employeeId: r.employeeId,
    employeeName: `${r.employee.firstName} ${r.employee.lastName}`.trim(),
    employeeCode: r.employee.employeeCode,
    leaveTypeId: r.leaveTypeId,
    typeName: r.leaveType.name,
    typeCode: r.leaveType.code,
    startDate: dbDateToIso(r.startDate),
    endDate: dbDateToIso(r.endDate),
    startHalf: r.startHalf,
    endHalf: r.endHalf,
    days: Number(r.days),
    reason: r.reason,
    status: r.status,
    approvalRequestId: r.approvalRequestId,
    createdAt: r.createdAt,
    decidedAt: r.decidedAt,
    cancelledAt: r.cancelledAt,
    cancelReason: r.cancelReason,
  };
}

export async function listRequestsForEmployee(employeeId: string, limit = 100): Promise<LeaveRequestRow[]> {
  const rows = await db.leaveRequest.findMany({ where: { employeeId }, include: requestInclude, orderBy: [{ startDate: "desc" }, { createdAt: "desc" }], take: limit });
  return rows.map(toRequestRow);
}

/** Every pending or approved request of the employee, with what the policy checks need (type rules, event key). */
export async function listRequestFacts(employeeId: string): Promise<RequestFact[]> {
  const rows = await db.leaveRequest.findMany({
    where: { employeeId, status: { in: ["PENDING", "APPROVED"] } },
    select: {
      leaveTypeId: true,
      startDate: true,
      endDate: true,
      startHalf: true,
      endHalf: true,
      days: true,
      status: true,
      eventDate: true,
      expectedDeliveryDate: true,
      leaveType: { select: { code: true, name: true, allowClubbing: true } },
    },
    orderBy: { startDate: "asc" },
    take: 2000,
  });
  return rows.map((r) => ({
    leaveTypeId: r.leaveTypeId,
    typeCode: r.leaveType.code,
    typeName: r.leaveType.name,
    allowClubbing: r.leaveType.allowClubbing,
    startDate: dbDateToIso(r.startDate),
    endDate: dbDateToIso(r.endDate),
    startHalf: r.startHalf,
    endHalf: r.endHalf,
    days: Number(r.days),
    status: r.status as "PENDING" | "APPROVED",
    eventKey: r.expectedDeliveryDate ? dbDateToIso(r.expectedDeliveryDate) : r.eventDate ? dbDateToIso(r.eventDate) : null,
  }));
}

/** `managerId` limits the list and the status counts to that person's direct reports. */
export async function listAllRequests(filters: LeaveFilters, managerId: string | null = null) {
  const scope = teamScope(managerId);
  const terms = filters.q.split(" ").filter(Boolean).slice(0, 6);
  const where: Prisma.LeaveRequestWhereInput = {
    ...scope,
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.typeId ? { leaveTypeId: filters.typeId } : {}),
    // Overlap with the chosen date range: the leave touches at least one day of it.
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
    db.leaveRequest.count({ where }),
    db.leaveRequest.findMany({ where, include: requestInclude, orderBy: [{ createdAt: "desc" }], skip: (filters.page - 1) * LEAVE_PAGE_SIZE, take: LEAVE_PAGE_SIZE }),
    db.leaveRequest.groupBy({ by: ["status"], where: scope, _count: { _all: true } }),
  ]);
  const byStatus: Record<LeaveStatus, number> = { PENDING: 0, APPROVED: 0, REJECTED: 0, CANCELLED: 0 };
  for (const c of counts) byStatus[c.status] = c._count._all;
  return { rows: rows.map(toRequestRow), total, pages: Math.max(1, Math.ceil(total / LEAVE_PAGE_SIZE)), byStatus };
}

export interface LeaveRequestDetail extends LeaveRequestRow {
  ownerUserId: string | null;
  eventDate: string | null;
  expectedDeliveryDate: string | null;
  relationship: string | null;
  proofDeclared: boolean;
  overrideReason: string | null;
  appliedByName: string | null;
  appliedByOther: boolean;
  daysByYear: Array<{ year: number; days: number }>;
  entries: Array<{ id: string; kind: EntryKind; year: number; days: number; note: string | null; createdAt: Date }>;
}

export async function getRequestDetail(id: string): Promise<LeaveRequestDetail | null> {
  const r = await db.leaveRequest.findUnique({
    where: { id },
    include: { ...requestInclude, appliedBy: { select: { id: true, name: true } }, entries: { orderBy: { createdAt: "asc" }, select: { id: true, kind: true, year: true, days: true, note: true, createdAt: true } } },
  });
  if (!r) return null;
  return {
    ...toRequestRow(r),
    ownerUserId: r.employee.userId,
    eventDate: r.eventDate ? dbDateToIso(r.eventDate) : null,
    expectedDeliveryDate: r.expectedDeliveryDate ? dbDateToIso(r.expectedDeliveryDate) : null,
    relationship: r.relationship,
    proofDeclared: r.proofDeclared,
    overrideReason: r.overrideReason,
    appliedByName: r.appliedBy?.name ?? null,
    appliedByOther: r.appliedById !== null && r.appliedById !== r.employee.userId,
    daysByYear: parseDaysByYear(r.daysByYear),
    entries: r.entries.map((e) => ({ ...e, days: Number(e.days) })),
  };
}

// ------------------------------------------------------------------ team calendar

export interface CalendarEntry {
  id: string;
  employeeId: string;
  employeeName: string;
  typeName: string;
  typeCode: string;
  status: "PENDING" | "APPROVED";
  startDate: string;
  endDate: string;
  startHalf: LeaveHalf;
  endHalf: LeaveHalf;
}

export async function listCalendarEntries(from: string, to: string, managerId: string | null = null): Promise<CalendarEntry[]> {
  const rows = await db.leaveRequest.findMany({
    where: { ...teamScope(managerId), status: { in: ["PENDING", "APPROVED"] }, startDate: { lte: isoToDbDate(to) }, endDate: { gte: isoToDbDate(from) } },
    include: requestInclude,
    orderBy: [{ startDate: "asc" }, { createdAt: "asc" }],
    take: 1000,
  });
  return rows.map((r) => ({
    id: r.id,
    employeeId: r.employeeId,
    employeeName: `${r.employee.firstName} ${r.employee.lastName}`.trim(),
    typeName: r.leaveType.name,
    typeCode: r.leaveType.code,
    status: r.status as "PENDING" | "APPROVED",
    startDate: dbDateToIso(r.startDate),
    endDate: dbDateToIso(r.endDate),
    startHalf: r.startHalf,
    endHalf: r.endHalf,
  }));
}

// ------------------------------------------------------------------ balances overview (Admin / HR)

export const BALANCE_PAGE_SIZE = 25;

export interface BalanceOverview {
  types: Array<{ id: string; name: string; code: string; allowNegativeBalance: boolean }>;
  rows: Array<{
    employeeId: string;
    name: string;
    employeeCode: string;
    status: "ACTIVE" | "ON_NOTICE" | "EXITED";
    cells: Record<string, { balance: number; pending: number; applies: boolean }>;
    gender: GenderValue | null;
    employmentType: EmploymentTypeValue;
  }>;
  total: number;
  pages: number;
  /** Employees (active or on notice) with no grant row at all for the year although a type with a quota exists. */
  ungranted: number;
}

export async function getBalanceOverview(year: number, q: string, page: number): Promise<BalanceOverview> {
  const terms = q.split(" ").filter(Boolean).slice(0, 6);
  const where: Prisma.EmployeeWhereInput = {
    status: { not: "EXITED" },
    ...(terms.length
      ? {
          AND: terms.map((term) => ({
            OR: [
              { firstName: { contains: term, mode: "insensitive" as const } },
              { lastName: { contains: term, mode: "insensitive" as const } },
              { employeeCode: { contains: term, mode: "insensitive" as const } },
            ],
          })),
        }
      : {}),
  };
  const [types, total] = await Promise.all([
    db.leaveType.findMany({ where: { isActive: true, accrualMode: { not: "EVENT" } }, orderBy: [{ sortOrder: "asc" }, { name: "asc" }], select: { id: true, name: true, code: true, allowNegativeBalance: true, annualQuota: true, accrualMode: true, applicableGender: true, applicableEmploymentTypes: true } }),
    db.employee.count({ where }),
  ]);
  const employees = await db.employee.findMany({
    where,
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    skip: (page - 1) * BALANCE_PAGE_SIZE,
    take: BALANCE_PAGE_SIZE,
    select: { id: true, firstName: true, lastName: true, employeeCode: true, status: true, gender: true, employmentType: true },
  });
  const ids = employees.map((e) => e.id);
  const [balances, pending] = await Promise.all([balancesForYear(db, year, { employeeIds: ids }), pendingDaysByKey(year, { employeeIds: ids })]);

  let ungranted = 0;
  if (types.some((t) => t.accrualMode === "UPFRONT" && Number(t.annualQuota) > 0)) {
    ungranted = await db.employee.count({
      where: { status: { not: "EXITED" }, dateOfJoining: { lt: new Date(`${year + 1}-01-01T00:00:00Z`) }, leaveEntries: { none: { year, kind: "GRANT" } } },
    });
  }

  return {
    types: types.map((t) => ({ id: t.id, name: t.name, code: t.code, allowNegativeBalance: t.allowNegativeBalance })),
    rows: employees.map((e) => ({
      employeeId: e.id,
      name: `${e.firstName} ${e.lastName}`.trim(),
      employeeCode: e.employeeCode,
      status: e.status,
      gender: e.gender,
      employmentType: e.employmentType,
      cells: Object.fromEntries(types.map((t) => [t.id, { balance: balances.get(`${e.id}:${t.id}`) ?? 0, pending: pending.get(`${e.id}:${t.id}`) ?? 0, applies: typeAppliesTo(t, e) }])),
    })),
    total,
    pages: Math.max(1, Math.ceil(total / BALANCE_PAGE_SIZE)),
    ungranted,
  };
}

export interface LedgerEntryRow {
  id: string;
  kind: EntryKind;
  year: number;
  typeName: string;
  days: number;
  note: string | null;
  leaveRequestId: string | null;
  createdByName: string | null;
  createdAt: Date;
}

export async function getLedger(employeeId: string, year: number, leaveTypeId?: string): Promise<LedgerEntryRow[]> {
  const rows = await db.leaveBalanceEntry.findMany({
    where: { employeeId, year, ...(leaveTypeId ? { leaveTypeId } : {}) },
    orderBy: { createdAt: "desc" },
    take: 300,
    select: { id: true, kind: true, year: true, days: true, note: true, leaveRequestId: true, createdAt: true, leaveType: { select: { name: true } }, createdBy: { select: { name: true } } },
  });
  return rows.map((r) => ({ id: r.id, kind: r.kind, year: r.year, typeName: r.leaveType.name, days: Number(r.days), note: r.note, leaveRequestId: r.leaveRequestId, createdByName: r.createdBy?.name ?? null, createdAt: r.createdAt }));
}

export async function getEmployeeBrief(employeeId: string) {
  const e = await db.employee.findUnique({ where: { id: employeeId }, select: { id: true, firstName: true, lastName: true, employeeCode: true, status: true } });
  return e ? { id: e.id, name: `${e.firstName} ${e.lastName}`.trim(), employeeCode: e.employeeCode, status: e.status } : null;
}
