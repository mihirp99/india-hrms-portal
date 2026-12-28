import "server-only";

import type { AttendanceBoardView } from "@/components/attendance/types";
import type { DashboardData } from "@/components/dashboard/AdminDashboardView";
import type { CurrentUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { listAnnouncements } from "@/modules/announcements/queries";
import { approvalSubjectPath, listPendingFor } from "@/modules/approvals/service";
import { getTodayBoard, requireLinkedEmployee, teamToday } from "@/modules/attendance/queries";
import { cycleContaining, istToday } from "@/modules/attendance/rules";
import { listHolidaysForYear } from "@/modules/holidays/queries";
import { parseDaysByYear } from "@/modules/leave/ledger";
import { getBalanceCards } from "@/modules/leave/queries";
import { isoToDbDate } from "@/modules/leave/rules";
import { listPoliciesForUser } from "@/modules/policies/queries";

const IST_LONG = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Kolkata",
});
const IST_SHORT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", timeZone: "Asia/Kolkata" });
const IST_WEEKDAY = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "Asia/Kolkata" });

function greetingFor(now = new Date()): string {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(now));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function displayNameOf(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return "there";
  // Seeded "Test Admin" / "Portal Staff" names look odd as a single first word in the greeting.
  if (/^(test|portal)\b/i.test(trimmed)) return trimmed;
  return trimmed.split(/\s+/)[0] || trimmed;
}

function relativeWhen(at: Date, now = new Date()): string {
  const mins = Math.round((now.getTime() - at.getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days === 1) return "Yesterday";
  if (days < 7) return `${days} days ago`;
  return IST_SHORT.format(at);
}

function monthLabels(): string[] {
  return ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
}

function formatHolidayDate(iso: string): { date: string; day: string } {
  const d = new Date(`${iso}T12:00:00+05:30`);
  return { date: IST_SHORT.format(d), day: IST_WEEKDAY.format(d) };
}

async function leaveDaysByMonth(year: number): Promise<number[]> {
  const start = isoToDbDate(`${year}-01-01`);
  const end = isoToDbDate(`${year}-12-31`);
  const rows = await db.leaveRequest.findMany({
    where: { status: "APPROVED", startDate: { lte: end }, endDate: { gte: start } },
    select: { daysByYear: true, startDate: true, days: true },
  });
  const values = Array.from({ length: 12 }, () => 0);
  for (const r of rows) {
    const part = parseDaysByYear(r.daysByYear).find((p) => p.year === year);
    const days = part?.days ?? Number(r.days);
    const month = r.startDate.getUTCMonth();
    if (month >= 0 && month < 12) values[month] += days;
  }
  return values.map((v) => Math.round(v * 10) / 10);
}

async function averageHoursLast7WorkingDays(): Promise<{ labels: string[]; values: number[] }> {
  const today = istToday();
  const labels: string[] = [];
  const values: number[] = [];
  let cursor = new Date(`${today}T12:00:00+05:30`);
  for (let guard = 0; guard < 21 && labels.length < 7; guard++) {
    const iso = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(cursor);
    const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: "Asia/Kolkata" }).format(cursor);
    if (weekday !== "Sat" && weekday !== "Sun") {
      const dayRows = await db.attendanceDay.findMany({
        where: { date: isoToDbDate(iso), workedMinutes: { gt: 0 } },
        select: { workedMinutes: true },
      });
      const avg = dayRows.length ? dayRows.reduce((s, d) => s + d.workedMinutes, 0) / dayRows.length / 60 : 0;
      labels.unshift(`${weekday} ${Number(iso.slice(8, 10))}`);
      values.unshift(Math.round(avg * 10) / 10);
    }
    cursor = new Date(cursor.getTime() - 24 * 60 * 60 * 1000);
  }
  while (labels.length < 7) {
    labels.unshift("—");
    values.unshift(0);
  }
  return { labels, values };
}

async function wfhCountToday(today: string): Promise<number> {
  try {
    return await db.wfhRequest.count({
      where: {
        status: "APPROVED",
        startDate: { lte: isoToDbDate(today) },
        endDate: { gte: isoToDbDate(today) },
      },
    });
  } catch {
    return 0;
  }
}

export async function loadOpsDashboard(user: CurrentUser): Promise<DashboardData> {
  const now = new Date();
  const today = istToday(now);
  const year = Number(today.slice(0, 4));
  const cycle = cycleContaining(today);

  const linked = await requireLinkedEmployee(user.id);
  const [headcount, team, pending, announcements, holidaysYear, onboardingRows, activityRows, leaveByMonth, hours, wfhToday, punchBoard] =
    await Promise.all([
      db.employee.count({ where: { status: { in: ["ACTIVE", "ON_NOTICE"] } } }),
      teamToday(null, true, now),
      listPendingFor({ id: user.id, role: user.role }),
      listAnnouncements(user.role),
      listHolidaysForYear(year),
      db.onboarding.findMany({
        where: { status: { in: ["IN_PROGRESS", "NOT_STARTED"] } },
        orderBy: { employee: { dateOfJoining: "asc" } },
        take: 5,
        select: {
          employee: {
            select: {
              firstName: true,
              lastName: true,
              dateOfJoining: true,
              designation: { select: { name: true } },
              location: { select: { name: true } },
            },
          },
          tasks: { select: { status: true, isRequired: true } },
        },
      }),
      db.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 8,
        select: { action: true, createdAt: true },
      }),
      leaveDaysByMonth(year),
      averageHoursLast7WorkingDays(),
      wfhCountToday(today),
      linked ? getTodayBoard(linked.id, now) : Promise.resolve(null),
    ]);

  const present = team.filter((p) => p.status === "PRESENT" || p.status === "HALF_DAY").length;
  const onLeave = team.filter((p) => p.status === "ON_LEAVE").length;
  const notIn = team.filter((p) => p.status === "OPEN" || p.status === "ABSENT").length;
  const presentPercent = headcount > 0 ? Math.round((present / headcount) * 100) : 0;

  const todayLeave = await db.leaveRequest.findMany({
    where: {
      status: "APPROVED",
      startDate: { lte: isoToDbDate(today) },
      endDate: { gte: isoToDbDate(today) },
    },
    take: 8,
    orderBy: { endDate: "asc" },
    select: {
      endDate: true,
      leaveType: { select: { name: true } },
      employee: { select: { firstName: true, lastName: true } },
    },
  });

  return {
    firstName: displayNameOf(user.name),
    greeting: greetingFor(now),
    dateLabel: IST_LONG.format(now),
    cycleLabel: `${IST_SHORT.format(new Date(`${cycle.start}T12:00:00+05:30`))} - ${IST_SHORT.format(new Date(`${cycle.end}T12:00:00+05:30`))}`,
    kpis: [
      {
        label: "Total employees",
        value: String(headcount),
        note: headcount === 0 ? "Add people in Employee master" : "Active and on notice",
        tone: "dark",
      },
      {
        label: "Present today",
        value: String(present),
        note: headcount ? `${presentPercent}% checked in` : "No employees yet",
        percent: presentPercent,
        tone: "green",
      },
      {
        label: "On leave today",
        value: String(onLeave),
        note: headcount ? `${Math.round((onLeave / headcount) * 100)}% of the team` : "No leave recorded",
        percent: headcount ? Math.round((onLeave / headcount) * 100) : 0,
        tone: "gold",
      },
      {
        label: "Not checked in",
        value: String(notIn),
        note: notIn ? "Follow up with managers" : "All accounted for",
        percent: headcount ? Math.round((notIn / headcount) * 100) : 0,
        tone: "red",
      },
    ],
    hours,
    today: {
      total: headcount,
      presentPercent: `${presentPercent}%`,
      segments: [
        { label: "Present", value: present, color: "#2e7d32" },
        { label: "Work from home", value: wfhToday, color: "#7c8aa5" },
        { label: "On leave", value: onLeave, color: "#d9a441" },
        { label: "Not checked in", value: notIn, color: "#d31a22" },
      ],
    },
    leaveByMonth: {
      labels: monthLabels(),
      values: leaveByMonth,
      currentIndex: Number(today.slice(5, 7)) - 1,
      year,
    },
    approvals: pending.slice(0, 5).map((p) => {
      const step = p.steps.find((s) => s.stepOrder === p.currentStep);
      return {
        id: p.id,
        name: p.requesterName,
        type: p.title,
        dates: p.summary,
        step: step?.approverLabel ?? `Step ${p.currentStep}`,
      };
    }),
    approvalsTotal: pending.length,
    announcements: announcements
      .filter((a) => a.isPublished)
      .slice(0, 3)
      .map((a) => ({
        title: a.title,
        date: a.publishedAt ? IST_SHORT.format(a.publishedAt) : IST_SHORT.format(a.updatedAt),
        text: a.body.length > 140 ? `${a.body.slice(0, 137)}…` : a.body,
      })),
    holidays: holidaysYear
      .filter((h) => h.date >= today)
      .slice(0, 4)
      .map((h) => ({ name: h.name, optional: h.isOptional, ...formatHolidayDate(h.date) })),
    onboarding: onboardingRows.map((o) => {
      const required = o.tasks.filter((t) => t.isRequired);
      const pool = required.length ? required : o.tasks;
      const done = pool.filter((t) => t.status === "DONE").length;
      const total = pool.length || 1;
      return {
        name: `${o.employee.firstName} ${o.employee.lastName}`.trim(),
        role: [o.employee.designation?.name, o.employee.location?.name].filter(Boolean).join(", ") || "New joiner",
        joining: IST_SHORT.format(o.employee.dateOfJoining),
        done,
        total,
      };
    }),
    outToday: todayLeave.map((r) => ({
      name: `${r.employee.firstName} ${r.employee.lastName}`.trim(),
      type: r.leaveType.name,
      until: IST_SHORT.format(r.endDate),
    })),
    activity: activityRows.map((a) => ({
      text: a.action.replace(/\./g, " · "),
      when: relativeWhen(a.createdAt, now),
    })),
    punchBoard,
    employeeLabel: linked ? `${linked.name} (${linked.code})` : null,
  };
}

export interface StaffHomeData {
  firstName: string;
  greeting: string;
  dateLabel: string;
  linked: boolean;
  employeeLabel: string | null;
  todayStatus: string;
  todayWorked: string;
  checkedIn: boolean;
  checkInAt: string | null;
  leaveAvailable: string;
  leaveBalances: { name: string; code: string; available: string }[];
  policiesPending: number;
  approvalsWaiting: number;
  pendingDecisions: { id: string; title: string; summary: string; href: string }[];
  myPendingRequests: { id: string; title: string; summary: string; status: string }[];
  announcements: { title: string; date: string; text: string }[];
  holidays: { name: string; date: string; day: string; optional?: boolean }[];
  policies: { name: string; version: string }[];
  punchBoard: AttendanceBoardView | null;
}

export async function loadStaffHome(user: CurrentUser): Promise<StaffHomeData> {
  const now = new Date();
  const today = istToday(now);
  const year = Number(today.slice(0, 4));
  const linked = await requireLinkedEmployee(user.id);

  const [pendingApprovals, announcements, holidaysYear, policies] = await Promise.all([
    listPendingFor({ id: user.id, role: user.role }),
    listAnnouncements(user.role),
    listHolidaysForYear(year),
    listPoliciesForUser({ id: user.id, role: user.role }, "needs"),
  ]);

  let todayStatus = "Link your employee record to punch";
  let todayWorked = "—";
  let checkedIn = false;
  let checkInAt: string | null = null;
  let leaveAvailable = "—";
  let leaveBalances: StaffHomeData["leaveBalances"] = [];
  let myPendingRequests: StaffHomeData["myPendingRequests"] = [];
  let punchBoard: AttendanceBoardView | null = null;
  const employeeLabel = linked ? `${linked.name} (${linked.code})` : null;

  if (linked) {
    const [board, balances, myLeave, myWfh] = await Promise.all([
      getTodayBoard(linked.id, now),
      getBalanceCards(linked.id, year),
      db.leaveRequest.findMany({
        where: { employeeId: linked.id, status: "PENDING" },
        orderBy: { createdAt: "desc" },
        take: 4,
        select: { id: true, startDate: true, endDate: true, days: true, leaveType: { select: { name: true } } },
      }),
      db.wfhRequest
        .findMany({
          where: { employeeId: linked.id, status: "PENDING" },
          orderBy: { createdAt: "desc" },
          take: 3,
          select: { id: true, startDate: true, endDate: true },
        })
        .catch(() => [] as { id: string; startDate: Date; endDate: Date }[]),
    ]);
    punchBoard = board;
    todayStatus = board.statusLabel;
    todayWorked = board.workedLabel;
    checkedIn = board.checkedIn || !!board.checkInAt;
    checkInAt = board.checkInAt;
    const totalAvail = balances.reduce((s, b) => s + (b.available > 0 ? b.available : 0), 0);
    leaveAvailable = `${Math.round(totalAvail * 10) / 10} days`;
    leaveBalances = balances
      .filter((b) => b.isActive)
      .slice(0, 4)
      .map((b) => ({
        name: b.name,
        code: b.code,
        available: String(Math.round(b.available * 10) / 10),
      }));
    myPendingRequests = [
      ...myLeave.map((r) => ({
        id: r.id,
        title: r.leaveType.name,
        summary: `${IST_SHORT.format(r.startDate)} – ${IST_SHORT.format(r.endDate)} · ${Number(r.days)} day${Number(r.days) === 1 ? "" : "s"}`,
        status: "Pending",
      })),
      ...myWfh.map((r) => ({
        id: r.id,
        title: "Work from home",
        summary: `${IST_SHORT.format(r.startDate)} – ${IST_SHORT.format(r.endDate)}`,
        status: "Pending",
      })),
    ].slice(0, 5);
  }

  return {
    firstName: displayNameOf(user.name),
    greeting: greetingFor(now),
    dateLabel: IST_LONG.format(now),
    linked: !!linked,
    employeeLabel,
    todayStatus,
    todayWorked,
    checkedIn,
    checkInAt,
    leaveAvailable,
    leaveBalances,
    policiesPending: policies.filter((p) => p.needsAck).length,
    approvalsWaiting: pendingApprovals.length,
    pendingDecisions: pendingApprovals.slice(0, 5).map((item) => ({
      id: item.id,
      title: item.title,
      summary: item.summary,
      href: approvalSubjectPath(item.typeKey, item.subjectId, item.id),
    })),
    myPendingRequests,
    announcements: announcements
      .filter((a) => a.isPublished)
      .slice(0, 3)
      .map((a) => ({
        title: a.title,
        date: a.publishedAt ? IST_SHORT.format(a.publishedAt) : IST_SHORT.format(a.updatedAt),
        text: a.body.length > 140 ? `${a.body.slice(0, 137)}…` : a.body,
      })),
    holidays: holidaysYear
      .filter((h) => h.date >= today)
      .slice(0, 4)
      .map((h) => ({ name: h.name, optional: h.isOptional, ...formatHolidayDate(h.date) })),
    policies: policies
      .filter((p) => p.needsAck)
      .slice(0, 5)
      .map((p) => ({
        name: p.title,
        version: p.latestVersion ? `v${p.latestVersion}` : "Latest",
      })),
    punchBoard,
  };
}

export interface FinanceHomeData {
  firstName: string;
  greeting: string;
  dateLabel: string;
  headcount: number;
  onLeaveToday: number;
  pendingApprovals: number;
  onboardingFinanceTasks: number;
  approvals: { id: string; name: string; type: string; dates: string; step: string }[];
  announcements: { title: string; date: string; text: string }[];
  holidays: { name: string; date: string; day: string; optional?: boolean }[];
  activity: { text: string; when: string }[];
}

export async function loadFinanceHome(user: CurrentUser): Promise<FinanceHomeData> {
  const now = new Date();
  const today = istToday(now);
  const year = Number(today.slice(0, 4));

  const [headcount, onLeaveToday, pending, announcements, holidaysYear, financeTasks, activityRows] = await Promise.all([
    db.employee.count({ where: { status: { in: ["ACTIVE", "ON_NOTICE"] } } }),
    db.leaveRequest.count({
      where: {
        status: "APPROVED",
        startDate: { lte: isoToDbDate(today) },
        endDate: { gte: isoToDbDate(today) },
      },
    }),
    listPendingFor({ id: user.id, role: user.role }),
    listAnnouncements(user.role),
    listHolidaysForYear(year),
    db.onboardingTask.count({
      where: {
        ownerRole: "FINANCE",
        status: "PENDING",
        onboarding: { status: { in: ["IN_PROGRESS", "NOT_STARTED"] } },
      },
    }).catch(() => 0),
    db.auditLog.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { action: true, createdAt: true },
    }),
  ]);

  return {
    firstName: displayNameOf(user.name),
    greeting: greetingFor(now),
    dateLabel: IST_LONG.format(now),
    headcount,
    onLeaveToday,
    pendingApprovals: pending.length,
    onboardingFinanceTasks: financeTasks,
    approvals: pending.slice(0, 5).map((p) => {
      const step = p.steps.find((s) => s.stepOrder === p.currentStep);
      return {
        id: p.id,
        name: p.requesterName,
        type: p.title,
        dates: p.summary,
        step: step?.approverLabel ?? `Step ${p.currentStep}`,
      };
    }),
    announcements: announcements
      .filter((a) => a.isPublished)
      .slice(0, 3)
      .map((a) => ({
        title: a.title,
        date: a.publishedAt ? IST_SHORT.format(a.publishedAt) : IST_SHORT.format(a.updatedAt),
        text: a.body.length > 140 ? `${a.body.slice(0, 137)}…` : a.body,
      })),
    holidays: holidaysYear
      .filter((h) => h.date >= today)
      .slice(0, 4)
      .map((h) => ({ name: h.name, optional: h.isOptional, ...formatHolidayDate(h.date) })),
    activity: activityRows.map((a) => ({
      text: a.action.replace(/\./g, " · "),
      when: relativeWhen(a.createdAt, now),
    })),
  };
}
