import "server-only";

import { db } from "@/lib/db";
import { formatDateTimeIST } from "@/lib/format";
import { dbDateToIso, isoToDbDate } from "@/modules/leave/rules";
import { PUNCH_KIND_LABELS, type PunchKind } from "@/modules/attendance/rules";
import { STATUS_LABELS, type RegularisationStatus } from "./rules";

export const NO_EMPLOYEE_MESSAGE =
  "Ask HR to create or link your employee in Employee master so you can request attendance corrections.";

export async function getEmployeeByUser(userId: string) {
  return db.employee.findFirst({
    where: { userId, status: { in: ["ACTIVE", "ON_NOTICE"] } },
    select: { id: true, firstName: true, lastName: true, employeeCode: true, userId: true },
  });
}

function mapRequest<T extends {
  id: string;
  date: Date;
  reason: string;
  punches: unknown;
  status: RegularisationStatus;
  approvalRequestId: string | null;
  createdAt: Date;
  decidedAt: Date | null;
  cancelledAt: Date | null;
  cancelReason: string | null;
  employee: { id: string; firstName: string; lastName: string; employeeCode: string; userId: string | null };
  appliedBy: { id: string; name: string };
}>(row: T) {
  const punches = (row.punches as Array<{ kind: PunchKind; punchedAt: string }>).map((p) => ({
    kind: p.kind,
    kindLabel: PUNCH_KIND_LABELS[p.kind] ?? p.kind,
    punchedAt: p.punchedAt,
    atLabel: formatDateTimeIST(p.punchedAt),
  }));
  return {
    id: row.id,
    date: dbDateToIso(row.date),
    reason: row.reason,
    punches,
    status: row.status,
    statusLabel: STATUS_LABELS[row.status],
    approvalRequestId: row.approvalRequestId,
    createdAt: formatDateTimeIST(row.createdAt),
    decidedAt: row.decidedAt ? formatDateTimeIST(row.decidedAt) : null,
    cancelledAt: row.cancelledAt ? formatDateTimeIST(row.cancelledAt) : null,
    cancelReason: row.cancelReason,
    employeeId: row.employee.id,
    employeeName: `${row.employee.firstName} ${row.employee.lastName}`.trim(),
    employeeCode: row.employee.employeeCode,
    ownerUserId: row.employee.userId,
    appliedById: row.appliedBy.id,
    appliedByName: row.appliedBy.name,
  };
}

const include = {
  employee: { select: { id: true, firstName: true, lastName: true, employeeCode: true, userId: true } },
  appliedBy: { select: { id: true, name: true } },
} as const;

export async function listRequestsForEmployee(employeeId: string) {
  const rows = await db.regularisationRequest.findMany({
    where: { employeeId },
    include,
    orderBy: [{ createdAt: "desc" }],
    take: 50,
  });
  return rows.map(mapRequest);
}

export async function listAllRequests(filters: { status?: string; page?: number }) {
  const page = Math.max(1, filters.page ?? 1);
  const take = 30;
  const where = {
    ...(filters.status && filters.status in STATUS_LABELS ? { status: filters.status as RegularisationStatus } : {}),
  };
  const [total, rows] = await Promise.all([
    db.regularisationRequest.count({ where }),
    db.regularisationRequest.findMany({
      where,
      include,
      orderBy: [{ createdAt: "desc" }],
      skip: (page - 1) * take,
      take,
    }),
  ]);
  return { total, page, pageSize: take, rows: rows.map(mapRequest) };
}

export async function getRequestDetail(id: string) {
  const row = await db.regularisationRequest.findUnique({ where: { id }, include });
  return row ? mapRequest(row) : null;
}

export async function listEmployeesForPicker() {
  const people = await db.employee.findMany({
    where: { status: { in: ["ACTIVE", "ON_NOTICE"] } },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    select: { id: true, firstName: true, lastName: true, employeeCode: true },
    take: 500,
  });
  return people.map((p) => ({
    id: p.id,
    name: `${p.firstName} ${p.lastName}`.trim(),
    code: p.employeeCode,
  }));
}

/** Existing punches for a day, for the apply dialog preview. */
export async function existingPunchesForDay(employeeId: string, date: string) {
  const day = await db.attendanceDay.findUnique({
    where: { employeeId_date: { employeeId, date: isoToDbDate(date) } },
    select: {
      punches: { orderBy: { punchedAt: "asc" }, select: { kind: true, punchedAt: true, source: true, note: true } },
    },
  });
  if (!day) return [];
  return day.punches.map((p) => ({
    kind: p.kind as PunchKind,
    kindLabel: PUNCH_KIND_LABELS[p.kind as PunchKind] ?? p.kind,
    atLabel: formatDateTimeIST(p.punchedAt),
    source: p.source,
  }));
}
