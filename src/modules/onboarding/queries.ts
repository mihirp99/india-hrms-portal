import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { addDays, dbDateToIso, formatCalendarDate, isoToDbDate } from "@/modules/employees/schema";
import { fullName } from "@/modules/employees/rules";
import { statusesFor, type OnboardingFilters } from "./filters";
import { countOverdue, isWithin, sortTemplateItems, summarizeProgress, weekRange, type OwnerRole, type Viewer } from "./rules";

const OPEN = ["NOT_STARTED", "IN_PROGRESS"] as const;

// ------------------------------------------------------------------ dashboard

export async function getDashboard(filters: OnboardingFilters, today: string) {
  const week = weekRange(today);
  const horizon = addDays(today, 30);
  const statuses = statusesFor(filters.status);

  const joiningWhere: Prisma.EmployeeWhereInput | null =
    filters.when === "week" ? { dateOfJoining: { gte: isoToDbDate(week.from), lte: isoToDbDate(week.to) } } : filters.when === "30d" ? { dateOfJoining: { gte: isoToDbDate(today), lte: isoToDbDate(horizon) } } : null;

  const [rows, openForCards, overdueTasks] = await Promise.all([
    db.onboarding.findMany({
      where: { ...(statuses ? { status: { in: statuses } } : {}), ...(joiningWhere ? { employee: joiningWhere } : {}) },
      select: {
        id: true,
        status: true,
        employee: { select: { id: true, employeeCode: true, firstName: true, lastName: true, dateOfJoining: true, department: { select: { name: true } }, designation: { select: { name: true } }, reportingManager: { select: { firstName: true, lastName: true } } } },
        tasks: { select: { status: true, isRequired: true, dueDate: true } },
      },
      take: 300,
    }),
    db.onboarding.findMany({ where: { status: { in: [...OPEN] } }, select: { employee: { select: { dateOfJoining: true } } } }),
    db.onboardingTask.findMany({
      where: { status: "PENDING", dueDate: { lt: isoToDbDate(today) }, onboarding: { status: { in: [...OPEN] } } },
      orderBy: [{ dueDate: "asc" }, { sortOrder: "asc" }],
      select: { id: true, title: true, ownerRole: true, dueDate: true, onboarding: { select: { id: true, employee: { select: { firstName: true, lastName: true } } } }, assignee: { select: { name: true } } },
    }),
  ]);

  const joiners = rows
    .map((r) => {
      const tasks = r.tasks.map((t) => ({ status: t.status, isRequired: t.isRequired, dueDate: dbDateToIso(t.dueDate) }));
      return {
        id: r.id,
        status: r.status,
        employee: r.employee,
        joiningDate: dbDateToIso(r.employee.dateOfJoining),
        progress: summarizeProgress(tasks),
        overdue: r.status === "NOT_STARTED" || r.status === "IN_PROGRESS" ? countOverdue(tasks, today) : 0,
      };
    })
    .sort((a, b) => {
      const open = (s: string) => (s === "NOT_STARTED" || s === "IN_PROGRESS" ? 0 : 1);
      return open(a.status) - open(b.status) || (open(a.status) === 0 ? a.joiningDate.localeCompare(b.joiningDate) : b.joiningDate.localeCompare(a.joiningDate));
    });

  const openJoiningDates = openForCards.map((o) => dbDateToIso(o.employee.dateOfJoining));
  return {
    joiners,
    cards: {
      open: openForCards.length,
      thisWeek: openJoiningDates.filter((d) => isWithin(d, week.from, week.to)).length,
      next30: openJoiningDates.filter((d) => isWithin(d, today, horizon)).length,
      overdue: overdueTasks.length,
    },
    week,
    overdueTasks: overdueTasks.slice(0, 10).map((t) => ({
      id: t.id,
      title: t.title,
      ownerRole: t.ownerRole as OwnerRole,
      assigneeName: t.assignee?.name ?? null,
      dueDate: dbDateToIso(t.dueDate),
      onboardingId: t.onboarding.id,
      joinerName: fullName(t.onboarding.employee),
    })),
    overdueTotal: overdueTasks.length,
    truncated: rows.length >= 300,
  };
}

export type DashboardData = Awaited<ReturnType<typeof getDashboard>>;

// ------------------------------------------------------------------ one onboarding

export async function getOnboarding(id: string) {
  const row = await db.onboarding.findUnique({
    where: { id },
    include: {
      employee: {
        select: {
          id: true,
          employeeCode: true,
          firstName: true,
          lastName: true,
          workEmail: true,
          dateOfJoining: true,
          status: true,
          userId: true,
          department: { select: { name: true } },
          designation: { select: { name: true } },
          location: { select: { name: true } },
          reportingManager: { select: { id: true, firstName: true, lastName: true, userId: true } },
        },
      },
      template: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
      tasks: { orderBy: { sortOrder: "asc" }, include: { assignee: { select: { name: true } }, completedBy: { select: { name: true } } } },
    },
  });
  if (!row) return null;
  const tasks = row.tasks.map((t) => ({
    id: t.id,
    sortOrder: t.sortOrder,
    title: t.title,
    description: t.description,
    ownerRole: t.ownerRole as OwnerRole,
    assigneeUserId: t.assigneeUserId,
    assigneeName: t.assignee?.name ?? null,
    dueDate: dbDateToIso(t.dueDate),
    isRequired: t.isRequired,
    status: t.status,
    completedByName: t.completedBy?.name ?? null,
    completedAt: t.completedAt,
    note: t.note,
  }));
  return {
    id: row.id,
    status: row.status,
    startedAt: row.startedAt,
    completedAt: row.completedAt,
    cancelledAt: row.cancelledAt,
    cancelReason: row.cancelReason,
    createdAt: row.createdAt,
    createdByName: row.createdBy?.name ?? null,
    template: row.template,
    employee: row.employee,
    joiningDate: dbDateToIso(row.employee.dateOfJoining),
    tasks,
    progress: summarizeProgress(tasks),
  };
}

export type OnboardingDetail = NonNullable<Awaited<ReturnType<typeof getOnboarding>>>;

// ------------------------------------------------------------------ my tasks (any signed-in user, only their own)

/** Prisma filter for "tasks that belong to this person": assigned to their login, or owned by their role (not MANAGER). */
function mineWhere(viewer: Viewer): Prisma.OnboardingTaskWhereInput {
  const roleOwned: OwnerRole | null = viewer.role === "SUPER_ADMIN" ? "ADMIN" : viewer.role === "ADMIN" || viewer.role === "HR" || viewer.role === "FINANCE" ? viewer.role : null;
  return { OR: [{ assigneeUserId: viewer.id }, ...(roleOwned ? [{ assigneeUserId: null, ownerRole: roleOwned }] : [])] };
}

export async function countMyOpenTasks(viewer: Viewer): Promise<number> {
  return db.onboardingTask.count({ where: { AND: [mineWhere(viewer), { status: "PENDING", onboarding: { status: { in: [...OPEN] } } }] } });
}

export async function listMyTasks(viewer: Viewer) {
  const since = new Date(Date.now() - 14 * 86_400_000);
  const select = {
    id: true,
    title: true,
    description: true,
    ownerRole: true,
    assigneeUserId: true,
    dueDate: true,
    isRequired: true,
    status: true,
    note: true,
    completedAt: true,
    sortOrder: true,
    onboarding: { select: { id: true, employee: { select: { employeeCode: true, firstName: true, lastName: true, dateOfJoining: true } } } },
  } satisfies Prisma.OnboardingTaskSelect;
  const [pending, recent] = await Promise.all([
    db.onboardingTask.findMany({ where: { AND: [mineWhere(viewer), { status: "PENDING", onboarding: { status: { in: [...OPEN] } } }] }, orderBy: [{ dueDate: "asc" }, { sortOrder: "asc" }], select, take: 200 }),
    db.onboardingTask.findMany({ where: { AND: [mineWhere(viewer), { status: { in: ["DONE", "SKIPPED"] }, completedAt: { gte: since } }] }, orderBy: { completedAt: "desc" }, select, take: 20 }),
  ]);
  const shape = (t: (typeof pending)[number]) => ({
    id: t.id,
    title: t.title,
    description: t.description,
    ownerRole: t.ownerRole as OwnerRole,
    assigneeUserId: t.assigneeUserId,
    dueDate: dbDateToIso(t.dueDate),
    isRequired: t.isRequired,
    status: t.status,
    note: t.note,
    completedAt: t.completedAt,
    sortOrder: t.sortOrder,
    onboardingId: t.onboarding.id,
    joinerName: fullName(t.onboarding.employee),
    joinerCode: t.onboarding.employee.employeeCode,
    joiningDate: dbDateToIso(t.onboarding.employee.dateOfJoining),
  });
  return { pending: pending.map(shape), recent: recent.map(shape) };
}

export type MyTask = Awaited<ReturnType<typeof listMyTasks>>["pending"][number];

// ------------------------------------------------------------------ wizard

export async function listEligibleEmployees() {
  const rows = await db.employee.findMany({
    where: { status: "ACTIVE", onboarding: { is: null } },
    orderBy: [{ dateOfJoining: "desc" }, { firstName: "asc" }],
    select: { id: true, employeeCode: true, firstName: true, lastName: true, dateOfJoining: true, userId: true, designation: { select: { name: true } } },
    take: 500,
  });
  return rows.map((r) => ({ id: r.id, label: `${fullName(r)} (${r.employeeCode}) - ${r.designation.name}, joins ${formatCalendarDate(r.dateOfJoining)}`, hasLogin: r.userId !== null }));
}

export async function listActiveTemplates() {
  const rows = await db.onboardingTemplate.findMany({ where: { isActive: true }, orderBy: [{ isDefault: "desc" }, { name: "asc" }], select: { id: true, name: true, isDefault: true, _count: { select: { items: true } } } });
  return rows.filter((r) => r._count.items > 0).map((r) => ({ id: r.id, label: `${r.name}${r.isDefault ? " (default)" : ""} - ${r._count.items} tasks`, isDefault: r.isDefault }));
}

// ------------------------------------------------------------------ templates

export async function listTemplates() {
  const rows = await db.onboardingTemplate.findMany({
    orderBy: [{ isDefault: "desc" }, { isActive: "desc" }, { name: "asc" }],
    select: { id: true, name: true, description: true, isDefault: true, isActive: true, updatedAt: true, _count: { select: { items: true, onboardings: true } } },
  });
  return rows.map((r) => ({ id: r.id, name: r.name, description: r.description, isDefault: r.isDefault, isActive: r.isActive, updatedAt: r.updatedAt, itemCount: r._count.items, usedCount: r._count.onboardings }));
}

export async function getTemplate(id: string) {
  const row = await db.onboardingTemplate.findUnique({ where: { id }, include: { items: true, _count: { select: { onboardings: true } } } });
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isDefault: row.isDefault,
    isActive: row.isActive,
    usedCount: row._count.onboardings,
    items: sortTemplateItems(row.items).map((i) => ({ id: i.id, sortOrder: i.sortOrder, title: i.title, description: i.description, ownerRole: i.ownerRole as OwnerRole, dueOffsetDays: i.dueOffsetDays, isRequired: i.isRequired })),
  };
}

export type TemplateDetail = NonNullable<Awaited<ReturnType<typeof getTemplate>>>;

