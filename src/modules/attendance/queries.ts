import "server-only";

import { db } from "@/lib/db";
import { formatDateTimeIST } from "@/lib/format";
import type { Role } from "@/lib/rbac/roles";
import { reportingManagerIdFor } from "@/modules/employees/queries";
import { getHolidays } from "@/modules/leave/calendar";
import { dbDateToIso, isoToDbDate } from "@/modules/leave/rules";
import {
  BUSINESS_HOURS_LABEL,
  DAY_STATUS_LABELS,
  DEFAULT_EXPECTED_MINUTES,
  PUNCH_KIND_LABELS,
  SCHEDULE_LABELS,
  canViewTeamAttendance,
  classifyDay,
  computeWorkedMinutes,
  cycleContaining,
  formatMinutes,
  isWeeklyOff,
  istToday,
  listDatesInclusive,
  type DayStatus,
  type PunchKind,
  type ScheduleKind,
} from "./rules";

export interface AttendanceActor {
  id: string;
  name: string;
  role: string;
}

export async function requireLinkedEmployee(userId: string): Promise<{ id: string; name: string; code: string } | null> {
  const emp = await db.employee.findFirst({
    where: { userId, status: { in: ["ACTIVE", "ON_NOTICE"] } },
    select: { id: true, firstName: true, lastName: true, employeeCode: true },
  });
  if (!emp) return null;
  return { id: emp.id, name: `${emp.firstName} ${emp.lastName}`.trim(), code: emp.employeeCode };
}

export async function getProfile(employeeId: string): Promise<{ scheduleKind: ScheduleKind; expectedMinutesPerDay: number }> {
  const row = await db.employeeAttendanceProfile.findUnique({ where: { employeeId } });
  return {
    scheduleKind: (row?.scheduleKind as ScheduleKind) ?? "STANDARD",
    expectedMinutesPerDay: DEFAULT_EXPECTED_MINUTES,
  };
}

async function approvedLeaveDates(employeeId: string, from: string, to: string): Promise<Set<string>> {
  const rows = await db.leaveRequest.findMany({
    where: {
      employeeId,
      status: "APPROVED",
      startDate: { lte: isoToDbDate(to) },
      endDate: { gte: isoToDbDate(from) },
    },
    select: { startDate: true, endDate: true },
  });
  const set = new Set<string>();
  for (const r of rows) {
    for (const d of listDatesInclusive(dbDateToIso(r.startDate), dbDateToIso(r.endDate))) set.add(d);
  }
  return set;
}

export async function getTodayBoard(employeeId: string, now = new Date()) {
  const today = istToday(now);
  const profile = await getProfile(employeeId);
  const day = await ensureDayRow(employeeId, today, profile, now);
  const punches = await db.attendancePunch.findMany({
    where: { dayId: day.id },
    orderBy: { punchedAt: "asc" },
    select: { id: true, kind: true, punchedAt: true, source: true, note: true },
  });
  const computed = computeWorkedMinutes(
    punches.map((p) => ({ kind: p.kind as PunchKind, punchedAt: p.punchedAt })),
    now,
    true,
  );
  const holidays = await getHolidays(today, today);
  const onLeave = (await approvedLeaveDates(employeeId, today, today)).has(today);
  const classified = classifyDay({
    date: today,
    isWeeklyOff: isWeeklyOff(today),
    isHoliday: holidays.some((h) => !h.isOptional),
    onApprovedLeave: onLeave,
    scheduleKind: profile.scheduleKind,
    workedMinutes: computed.workedMinutes,
    checkedIn: computed.checkedIn,
    checkedOut: !!computed.checkOutAt && !computed.checkedIn,
    dayIsToday: true,
  });

  return {
    today,
    businessHoursLabel: BUSINESS_HOURS_LABEL,
    profile: { ...profile, scheduleLabel: SCHEDULE_LABELS[profile.scheduleKind] },
    status: classified.status,
    statusLabel: DAY_STATUS_LABELS[classified.status],
    workedMinutes: computed.workedMinutes,
    workedLabel: formatMinutes(computed.workedMinutes),
    breakMinutes: computed.breakMinutes,
    breakLabel: formatMinutes(computed.breakMinutes),
    checkInAt: computed.checkInAt ? formatDateTimeIST(computed.checkInAt) : null,
    checkOutAt: computed.checkOutAt && !computed.checkedIn ? formatDateTimeIST(computed.checkOutAt) : null,
    onBreak: computed.onBreak,
    checkedIn: computed.checkedIn,
    holidayName: holidays[0]?.name ?? null,
    punches: punches.map((p) => ({
      id: p.id,
      kind: p.kind as PunchKind,
      kindLabel: PUNCH_KIND_LABELS[p.kind as PunchKind],
      at: formatDateTimeIST(p.punchedAt),
      source: p.source,
      note: p.note,
    })),
  };
}

async function ensureDayRow(
  employeeId: string,
  date: string,
  profile: { scheduleKind: ScheduleKind; expectedMinutesPerDay: number },
  now: Date,
) {
  const existing = await db.attendanceDay.findUnique({
    where: { employeeId_date: { employeeId, date: isoToDbDate(date) } },
  });
  if (existing) return existing;

  const holidays = await getHolidays(date, date);
  const onLeave = (await approvedLeaveDates(employeeId, date, date)).has(date);
  const classified = classifyDay({
    date,
    isWeeklyOff: isWeeklyOff(date),
    isHoliday: holidays.some((h) => !h.isOptional),
    onApprovedLeave: onLeave,
    scheduleKind: profile.scheduleKind,
    workedMinutes: 0,
    checkedIn: false,
    checkedOut: false,
    dayIsToday: date === istToday(now),
  });

  return db.attendanceDay.create({
    data: {
      employeeId,
      date: isoToDbDate(date),
      status: classified.status,
      expectedMinutes: classified.expectedMinutes,
      deficitMinutes: classified.deficitMinutes,
      dayLeaveCharge: classified.dayLeaveCharge,
      finalizedAt: classified.status === "OPEN" ? null : now,
    },
  });
}

export async function listMyDays(employeeId: string, from: string, to: string) {
  const profile = await getProfile(employeeId);
  const holidays = new Map((await getHolidays(from, to)).filter((h) => !h.isOptional).map((h) => [h.date, h.name]));
  const leave = await approvedLeaveDates(employeeId, from, to);
  const rows = await db.attendanceDay.findMany({
    where: { employeeId, date: { gte: isoToDbDate(from), lte: isoToDbDate(to) } },
    orderBy: { date: "asc" },
  });
  const byDate = new Map(rows.map((r) => [dbDateToIso(r.date), r]));
  const today = istToday();
  const out = [];
  for (const date of listDatesInclusive(from, to)) {
    const row = byDate.get(date);
    const classified = classifyDay({
      date,
      isWeeklyOff: isWeeklyOff(date),
      isHoliday: holidays.has(date),
      onApprovedLeave: leave.has(date),
      scheduleKind: profile.scheduleKind,
      workedMinutes: row?.workedMinutes ?? 0,
      checkedIn: !!row?.checkInAt,
      checkedOut: !!row?.checkOutAt,
      dayIsToday: date === today,
    });
    const status = (row?.status as DayStatus) ?? classified.status;
    out.push({
      date,
      status,
      statusLabel: DAY_STATUS_LABELS[status],
      workedMinutes: row?.workedMinutes ?? 0,
      workedLabel: formatMinutes(row?.workedMinutes ?? 0),
      checkInAt: row?.checkInAt ? formatDateTimeIST(row.checkInAt) : null,
      checkOutAt: row?.checkOutAt ? formatDateTimeIST(row.checkOutAt) : null,
      holidayName: holidays.get(date) ?? null,
      deficitMinutes: row?.deficitMinutes ?? classified.deficitMinutes,
    });
  }
  return out;
}

/** Role access, plus Finance users who have direct reports. */
export async function canOpenTeamAttendance(user: { id: string; role: Role }): Promise<boolean> {
  return canViewTeamAttendance(user.role) || (await reportingManagerIdFor(user)) !== null;
}

export async function teamToday(managerEmployeeId: string | null, asAdmin: boolean, now = new Date()) {
  const today = istToday(now);
  const active = ["ACTIVE", "ON_NOTICE"] as ("ACTIVE" | "ON_NOTICE")[];
  const where = asAdmin
    ? { status: { in: active } }
    : managerEmployeeId
      ? { status: { in: active }, reportingManagerId: managerEmployeeId }
      : { id: { in: [] as string[] } };

  const people = await db.employee.findMany({
    where,
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
      attendanceProfile: { select: { scheduleKind: true } },
      attendanceDays: { where: { date: isoToDbDate(today) }, take: 1 },
    },
    take: 200,
  });

  const leave = new Set<string>();
  if (people.length) {
    const ids = people.map((p) => p.id);
    const reqs = await db.leaveRequest.findMany({
      where: { employeeId: { in: ids }, status: "APPROVED", startDate: { lte: isoToDbDate(today) }, endDate: { gte: isoToDbDate(today) } },
      select: { employeeId: true },
    });
    for (const r of reqs) leave.add(r.employeeId);
  }
  const holiday = (await getHolidays(today, today)).some((h) => !h.isOptional);
  const weeklyOff = isWeeklyOff(today);

  return people.map((p) => {
    const day = p.attendanceDays[0];
    const scheduleKind = (p.attendanceProfile?.scheduleKind as ScheduleKind) ?? "STANDARD";
    const classified = classifyDay({
      date: today,
      isWeeklyOff: weeklyOff,
      isHoliday: holiday,
      onApprovedLeave: leave.has(p.id),
      scheduleKind,
      workedMinutes: day?.workedMinutes ?? 0,
      checkedIn: !!day?.checkInAt,
      checkedOut: !!day?.checkOutAt,
      dayIsToday: true,
    });
    const status = (day?.status as DayStatus) ?? classified.status;
    return {
      employeeId: p.id,
      name: `${p.firstName} ${p.lastName}`.trim(),
      code: p.employeeCode,
      status,
      statusLabel: DAY_STATUS_LABELS[status],
      workedLabel: formatMinutes(day?.workedMinutes ?? 0),
      checkInAt: day?.checkInAt ? formatDateTimeIST(day.checkInAt) : null,
      scheduleLabel: SCHEDULE_LABELS[scheduleKind],
    };
  });
}

export async function cycleSummary(employeeId: string, cycleKey?: string) {
  const cycle = cycleKey ? cycleContaining(cycleKey.split("_")[0]!) : cycleContaining(istToday());
  const profile = await getProfile(employeeId);
  const days = await db.attendanceDay.findMany({
    where: { employeeId, date: { gte: isoToDbDate(cycle.start), lte: isoToDbDate(cycle.end) } },
  });
  const deficit = days.reduce((s, d) => s + d.deficitMinutes, 0);
  const settlement = await db.attendanceCycleSettlement.findUnique({
    where: { employeeId_cycleKey: { employeeId, cycleKey: cycle.key } },
  });
  return {
    cycle,
    scheduleKind: profile.scheduleKind,
    deficitMinutes: deficit,
    deficitLabel: formatMinutes(deficit),
    dayCount: days.length,
    settled: !!settlement,
    settledDays: settlement ? Number(settlement.leaveDaysCharged) : null,
  };
}

/** Active employees with attendance schedule, for HR cycle settlement and profile edits. */
export async function listEmployeesForAttendance() {
  const people = await db.employee.findMany({
    where: { status: { in: ["ACTIVE", "ON_NOTICE"] } },
    orderBy: [{ firstName: "asc" }, { lastName: "asc" }],
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
      attendanceProfile: { select: { scheduleKind: true, expectedMinutesPerDay: true } },
    },
    take: 500,
  });
  return people.map((p) => ({
    id: p.id,
    name: `${p.firstName} ${p.lastName}`.trim(),
    code: p.employeeCode,
    scheduleKind: (p.attendanceProfile?.scheduleKind as ScheduleKind) ?? "STANDARD",
    scheduleLabel: SCHEDULE_LABELS[(p.attendanceProfile?.scheduleKind as ScheduleKind) ?? "STANDARD"],
    expectedMinutesPerDay: DEFAULT_EXPECTED_MINUTES,
  }));
}

export { ensureDayRow, approvedLeaveDates };
