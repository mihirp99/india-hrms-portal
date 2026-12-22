import "server-only";

import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { adminPunchSchema, profileUpdateSchema, selfPunchSchema } from "./schema";
import { approvedLeaveDates, ensureDayRow, getProfile, requireLinkedEmployee, type AttendanceActor } from "./queries";
import { getHolidays } from "@/modules/leave/calendar";
import {
  DEFAULT_EXPECTED_MINUTES,
  canManageAttendance,
  classifyDay,
  computeWorkedMinutes,
  isWeeklyOff,
  istToday,
  validatePunchTransition,
  type PunchKind,
  type ScheduleKind,
} from "./rules";

export interface AttendanceResult {
  ok?: boolean;
  error?: string;
  message?: string;
}

async function refreshDayDerived(dayId: string, employeeId: string, date: string, scheduleKind: ScheduleKind, now: Date) {
  const punches = await db.attendancePunch.findMany({ where: { dayId }, orderBy: { punchedAt: "asc" } });
  const computed = computeWorkedMinutes(
    punches.map((p) => ({ kind: p.kind as PunchKind, punchedAt: p.punchedAt })),
    now,
    true,
  );
  const holidays = await getHolidays(date, date);
  const onLeave = (await approvedLeaveDates(employeeId, date, date)).has(date);
  const classified = classifyDay({
    date,
    isWeeklyOff: isWeeklyOff(date),
    isHoliday: holidays.some((h) => !h.isOptional),
    onApprovedLeave: onLeave,
    scheduleKind,
    workedMinutes: computed.workedMinutes,
    checkedIn: computed.checkedIn,
    checkedOut: !!computed.checkOutAt && !computed.checkedIn,
    dayIsToday: date === istToday(now),
  });

  await db.attendanceDay.update({
    where: { id: dayId },
    data: {
      status: classified.status,
      checkInAt: computed.checkInAt,
      checkOutAt: computed.checkOutAt && !computed.checkedIn ? computed.checkOutAt : computed.checkedIn ? null : computed.checkOutAt,
      breakMinutes: computed.breakMinutes,
      workedMinutes: computed.workedMinutes,
      expectedMinutes: classified.expectedMinutes,
      deficitMinutes: classified.deficitMinutes,
      dayLeaveCharge: classified.dayLeaveCharge,
      finalizedAt: classified.status === "OPEN" ? null : now,
    },
  });
}

export async function punchSelf(actor: AttendanceActor, raw: unknown): Promise<AttendanceResult> {
  const parsed = selfPunchSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const employee = await requireLinkedEmployee(actor.id);
  if (!employee) {
    return { error: "Your login is not linked to an employee record. Ask HR to link it in Employee master before using attendance." };
  }

  const now = new Date();
  const today = istToday(now);
  const profile = await getProfile(employee.id);

  if (isWeeklyOff(today) || (await getHolidays(today, today)).some((h) => !h.isOptional)) {
    if (parsed.data.kind === "CHECK_IN") {
      return { error: "Today is a weekly off or a company holiday. You do not need to check in." };
    }
  }
  if ((await approvedLeaveDates(employee.id, today, today)).has(today) && parsed.data.kind === "CHECK_IN") {
    return { error: "You are on approved leave today. Cancel the leave first if you are working." };
  }

  const day = await ensureDayRow(employee.id, today, profile, now);
  const punches = await db.attendancePunch.findMany({ where: { dayId: day.id }, orderBy: { punchedAt: "asc" } });
  const state = computeWorkedMinutes(
    punches.map((p) => ({ kind: p.kind as PunchKind, punchedAt: p.punchedAt })),
    now,
    true,
  );
  const transition = validatePunchTransition(
    { checkedIn: state.checkedIn, onBreak: state.onBreak, checkedOut: !!state.checkOutAt && !state.checkedIn },
    parsed.data.kind,
  );
  if (transition) return { error: transition };

  await db.attendancePunch.create({
    data: {
      employeeId: employee.id,
      dayId: day.id,
      kind: parsed.data.kind,
      punchedAt: now,
      source: "SELF",
      note: parsed.data.note,
      createdById: actor.id,
    },
  });

  await refreshDayDerived(day.id, employee.id, today, profile.scheduleKind, now);
  await logAudit({
    userId: actor.id,
    action: "attendance.punch",
    entity: "attendance_day",
    entityId: day.id,
    detail: { kind: parsed.data.kind, employeeId: employee.id, date: today },
  });

  const labels = { CHECK_IN: "Checked in", CHECK_OUT: "Checked out", BREAK_START: "Break started", BREAK_END: "Break ended" } as const;
  return { ok: true, message: `${labels[parsed.data.kind]}.` };
}

export async function punchForEmployee(actor: AttendanceActor, raw: unknown): Promise<AttendanceResult> {
  if (!canManageAttendance(actor.role)) return { error: "Only HR or an Admin can record punches for someone else." };
  const parsed = adminPunchSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const emp = await db.employee.findUnique({
    where: { id: parsed.data.employeeId },
    select: { id: true, firstName: true, lastName: true, status: true },
  });
  if (!emp || emp.status === "EXITED") return { error: "Unknown employee." };

  const punchedAt = parsed.data.punchedAt ? new Date(parsed.data.punchedAt) : new Date();
  if (Number.isNaN(punchedAt.getTime())) return { error: "Enter a valid date and time." };
  const date = istToday(punchedAt);
  const profile = await getProfile(emp.id);
  const day = await ensureDayRow(emp.id, date, profile, punchedAt);

  await db.attendancePunch.create({
    data: {
      employeeId: emp.id,
      dayId: day.id,
      kind: parsed.data.kind,
      punchedAt,
      source: "ADMIN",
      note: parsed.data.note,
      createdById: actor.id,
    },
  });
  await refreshDayDerived(day.id, emp.id, date, profile.scheduleKind, new Date());
  await logAudit({
    userId: actor.id,
    action: "attendance.punch.admin",
    entity: "attendance_day",
    entityId: day.id,
    detail: { kind: parsed.data.kind, employeeId: emp.id, date, note: parsed.data.note },
  });
  return { ok: true, message: `Punch recorded for ${emp.firstName} ${emp.lastName}.` };
}

export async function saveProfile(actor: AttendanceActor, raw: unknown): Promise<AttendanceResult> {
  if (!canManageAttendance(actor.role)) return { error: "Only HR or an Admin can change attendance settings." };
  const parsed = profileUpdateSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  if (parsed.data.scheduleKind === "ROTATIONAL") {
    return { error: "Attendance uses fixed hours only." };
  }

  const emp = await db.employee.findUnique({ where: { id: parsed.data.employeeId }, select: { id: true } });
  if (!emp) return { error: "Unknown employee." };

  await db.employeeAttendanceProfile.upsert({
    where: { employeeId: emp.id },
    create: {
      employeeId: emp.id,
      scheduleKind: parsed.data.scheduleKind,
      expectedMinutesPerDay: parsed.data.expectedMinutesPerDay ?? DEFAULT_EXPECTED_MINUTES,
      updatedById: actor.id,
    },
    update: {
      scheduleKind: parsed.data.scheduleKind,
      expectedMinutesPerDay: parsed.data.expectedMinutesPerDay ?? DEFAULT_EXPECTED_MINUTES,
      updatedById: actor.id,
    },
  });
  await logAudit({
    userId: actor.id,
    action: "attendance.profile.updated",
    entity: "employee",
    entityId: emp.id,
    detail: { scheduleKind: parsed.data.scheduleKind, expectedMinutesPerDay: parsed.data.expectedMinutesPerDay },
  });
  return { ok: true, message: "Attendance settings saved." };
}

/** Cycle settlement is unused: office hours are fixed, so hour deficits are not charged to Annual Leave. */
export async function settleCycle(actor: AttendanceActor): Promise<AttendanceResult> {
  if (!canManageAttendance(actor.role)) return { error: "Only HR or an Admin can settle an attendance cycle." };
  return { error: "Attendance uses fixed hours only, so cycle settlement is not used." };
}
