import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { dbDateToIso, isoToDbDate, yearOf } from "@/modules/leave/rules";
import { adminPunchSchema, cycleSettleSchema, profileUpdateSchema, selfPunchSchema } from "./schema";
import { approvedLeaveDates, ensureDayRow, getProfile, requireLinkedEmployee, type AttendanceActor } from "./queries";
import { getHolidays } from "@/modules/leave/calendar";
import {
  DEFAULT_EXPECTED_MINUTES,
  canManageAttendance,
  classifyDay,
  computeWorkedMinutes,
  cycleContaining,
  isWeeklyOff,
  istToday,
  leaveDaysFromDeficitMinutes,
  parseCycleKey,
  settlementIdempotencyKey,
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

/**
 * Apply rotational hour deficits for a closed cycle to Annual Leave (AL).
 * Uses leave's adjustBalance with a negative amount. Idempotent per employee+cycle.
 */
export async function settleCycle(actor: AttendanceActor, raw: unknown): Promise<AttendanceResult> {
  if (!canManageAttendance(actor.role)) return { error: "Only HR or an Admin can settle an attendance cycle." };
  const parsed = cycleSettleSchema.safeParse(raw);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const cycle = parseCycleKey(parsed.data.cycleKey) ?? cycleContaining(parsed.data.cycleKey.split("_")[0] ?? istToday());
  if (istToday() <= cycle.end) {
    return { error: `This cycle runs until ${cycle.end}. Settle it only after the cycle has ended.` };
  }

  const emp = await db.employee.findUnique({
    where: { id: parsed.data.employeeId },
    select: { id: true, firstName: true, lastName: true, attendanceProfile: true },
  });
  if (!emp) return { error: "Unknown employee." };
  const scheduleKind = (emp.attendanceProfile?.scheduleKind as ScheduleKind) ?? "STANDARD";
  if (scheduleKind !== "ROTATIONAL") {
    return { error: "Hour-deficit settlement applies only to rotational / roster staff." };
  }

  const existing = await db.attendanceCycleSettlement.findUnique({
    where: { employeeId_cycleKey: { employeeId: emp.id, cycleKey: cycle.key } },
  });
  if (existing) {
    return { ok: true, message: `Already settled for this cycle (${Number(existing.leaveDaysCharged)} Annual Leave day(s)).` };
  }

  // Refresh each day in the cycle so deficits are current.
  const profile = await getProfile(emp.id);
  for (const d of await db.attendanceDay.findMany({ where: { employeeId: emp.id, date: { gte: isoToDbDate(cycle.start), lte: isoToDbDate(cycle.end) } } })) {
    await refreshDayDerived(d.id, emp.id, dbDateToIso(d.date), profile.scheduleKind, new Date(`${cycle.end}T18:00:00+05:30`));
  }

  const days = await db.attendanceDay.findMany({
    where: { employeeId: emp.id, date: { gte: isoToDbDate(cycle.start), lte: isoToDbDate(cycle.end) } },
  });
  const deficitMinutes = days.reduce((s, d) => s + d.deficitMinutes, 0);
  const leaveDays = leaveDaysFromDeficitMinutes(deficitMinutes);
  if (leaveDays <= 0) {
    await db.attendanceCycleSettlement.create({
      data: {
        employeeId: emp.id,
        cycleKey: cycle.key,
        deficitMinutes,
        leaveDaysCharged: new Prisma.Decimal(0),
        idempotencyKey: settlementIdempotencyKey(emp.id, cycle.key),
        note: "No leave charged — deficit under 4 hours.",
        createdById: actor.id,
      },
    });
    return { ok: true, message: "Cycle settled. Deficit was under 4 hours, so no Annual Leave was charged." };
  }

  const al = await db.leaveType.findFirst({ where: { code: "AL", isActive: true }, select: { id: true } });
  if (!al) return { error: "Annual Leave (AL) is not set up yet. Load the SolidCAM policy leave types first." };

  const year = yearOf(cycle.end);
  const reason = `Attendance cycle ${cycle.label}: ${deficitMinutes} deficit minutes → ${leaveDays} Annual Leave. If the balance goes negative, treat the rest as LOP in payroll.`;

  try {
    await db.$transaction(async (tx) => {
      const settleKey = settlementIdempotencyKey(emp.id, cycle.key);
      await tx.leaveBalanceEntry.create({
        data: {
          employeeId: emp.id,
          leaveTypeId: al.id,
          year,
          kind: "ADJUSTMENT",
          days: -leaveDays,
          note: reason,
          idempotencyKey: settleKey,
          createdById: actor.id,
        },
      });
      await tx.attendanceCycleSettlement.create({
        data: {
          employeeId: emp.id,
          cycleKey: cycle.key,
          deficitMinutes,
          leaveDaysCharged: new Prisma.Decimal(leaveDays),
          idempotencyKey: settleKey,
          note: `Charged ${leaveDays} AL for ${deficitMinutes} deficit minutes.`,
          createdById: actor.id,
        },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: true, message: "Already settled for this cycle." };
    }
    throw error;
  }

  await logAudit({
    userId: actor.id,
    action: "attendance.cycle.settled",
    entity: "employee",
    entityId: emp.id,
    detail: { cycleKey: cycle.key, deficitMinutes, leaveDays },
  });

  return {
    ok: true,
    message: `Settled ${cycle.label} for ${emp.firstName} ${emp.lastName}: ${leaveDays} Annual Leave day(s) for ${deficitMinutes} deficit minutes.`,
  };
}
