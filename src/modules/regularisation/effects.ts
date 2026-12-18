import type { Prisma } from "@/generated/prisma/client";
import { getHolidays } from "@/modules/leave/calendar";
import { dbDateToIso, isoToDbDate } from "@/modules/leave/rules";
import {
  DEFAULT_EXPECTED_MINUTES,
  classifyDay,
  computeWorkedMinutes,
  isWeeklyOff,
  istToday,
  type PunchKind,
  type ScheduleKind,
} from "@/modules/attendance/rules";
import { HandlerRefusal } from "@/modules/approvals/handlers";
import type { RequestedPunch } from "./rules";
import { validateRequestedPunches } from "./rules";

type Tx = Prisma.TransactionClient;

async function approvedLeaveOn(tx: Tx, employeeId: string, date: string): Promise<boolean> {
  const rows = await tx.leaveRequest.findMany({
    where: {
      employeeId,
      status: "APPROVED",
      startDate: { lte: isoToDbDate(date) },
      endDate: { gte: isoToDbDate(date) },
    },
    select: { id: true },
    take: 1,
  });
  return rows.length > 0;
}

async function ensureDay(tx: Tx, employeeId: string, date: string, scheduleKind: ScheduleKind, expectedMinutesPerDay: number, now: Date) {
  const existing = await tx.attendanceDay.findUnique({
    where: { employeeId_date: { employeeId, date: isoToDbDate(date) } },
  });
  if (existing) return existing;

  const holidays = await getHolidays(date, date);
  const onLeave = await approvedLeaveOn(tx, employeeId, date);
  const classified = classifyDay({
    date,
    isWeeklyOff: isWeeklyOff(date),
    isHoliday: holidays.some((h) => !h.isOptional),
    onApprovedLeave: onLeave,
    scheduleKind,
    workedMinutes: 0,
    checkedIn: false,
    checkedOut: false,
    dayIsToday: date === istToday(now),
  });

  return tx.attendanceDay.create({
    data: {
      employeeId,
      date: isoToDbDate(date),
      status: classified.status,
      expectedMinutes: classified.expectedMinutes ?? expectedMinutesPerDay,
      deficitMinutes: classified.deficitMinutes,
      dayLeaveCharge: classified.dayLeaveCharge,
      finalizedAt: classified.status === "OPEN" ? null : now,
    },
  });
}

async function refreshDay(tx: Tx, dayId: string, employeeId: string, date: string, scheduleKind: ScheduleKind, now: Date) {
  const punches = await tx.attendancePunch.findMany({ where: { dayId }, orderBy: { punchedAt: "asc" } });
  const computed = computeWorkedMinutes(
    punches.map((p) => ({ kind: p.kind as PunchKind, punchedAt: p.punchedAt })),
    now,
    true,
  );
  const holidays = await getHolidays(date, date);
  const onLeave = await approvedLeaveOn(tx, employeeId, date);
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

  await tx.attendanceDay.update({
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

/**
 * Applies an approved regularisation inside the approvals decision transaction:
 * inserts REGULARISATION punches and refreshes the attendance day.
 */
export async function applyApprovedRegularisation(tx: Tx, subjectId: string, actorId: string): Promise<void> {
  const req = await tx.regularisationRequest.findUnique({ where: { id: subjectId } });
  if (!req) throw new HandlerRefusal("The regularisation request behind this approval no longer exists.");
  if (req.status !== "PENDING") throw new HandlerRefusal(`This regularisation is already ${req.status.toLowerCase()}.`);

  const date = dbDateToIso(req.date);
  const raw = req.punches as Array<{ kind: string; punchedAt: string }>;
  const requested: RequestedPunch[] = raw.map((p) => ({ kind: p.kind as PunchKind, punchedAt: new Date(p.punchedAt) }));

  const profile = await tx.employeeAttendanceProfile.findUnique({ where: { employeeId: req.employeeId } });
  const scheduleKind = (profile?.scheduleKind as ScheduleKind) ?? "STANDARD";
  const expected = profile?.expectedMinutesPerDay ?? DEFAULT_EXPECTED_MINUTES;

  const now = new Date();
  const day = await ensureDay(tx, req.employeeId, date, scheduleKind, expected, now);
  const existing = await tx.attendancePunch.findMany({ where: { dayId: day.id }, orderBy: { punchedAt: "asc" } });
  const problem = validateRequestedPunches(
    existing.map((p) => ({ kind: p.kind as PunchKind, punchedAt: p.punchedAt })),
    requested,
    date,
  );
  if (problem) throw new HandlerRefusal(problem);

  for (const p of requested) {
    await tx.attendancePunch.create({
      data: {
        employeeId: req.employeeId,
        dayId: day.id,
        kind: p.kind,
        punchedAt: p.punchedAt,
        source: "REGULARISATION",
        note: req.reason,
        createdById: actorId,
      },
    });
  }

  await refreshDay(tx, day.id, req.employeeId, date, scheduleKind, now);

  const updated = await tx.regularisationRequest.updateMany({
    where: { id: req.id, status: "PENDING" },
    data: { status: "APPROVED", decidedAt: now },
  });
  if (updated.count !== 1) throw new HandlerRefusal("This regularisation was changed a moment ago. Please refresh and try again.");
}
