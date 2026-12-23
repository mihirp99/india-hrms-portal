import "server-only";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import type { Role } from "@/lib/rbac/roles";
import { dbDateToIso, formatCalendarDate, isoToDbDate, istToday } from "@/modules/employees/schema";
import { fullName } from "@/modules/employees/rules";
import { isUniqueViolation } from "@/modules/employees/service";
import { notify } from "@/modules/notifications/service";
import {
  buildTasks,
  checkCancel,
  checkCompletion,
  checkJoinerEligible,
  checkTaskAction,
  resolveRecipients,
  sortTemplateItems,
  statusAfterTaskChange,
  summarizeProgress,
  taskCountLabel,
  type ManagerInfo,
  type OwnerRole,
  type TaskAction,
  type OnboardingStatus,
  type TaskStatus,
} from "./rules";

/**
 * Onboarding logic. These functions do not check who the caller is (the server actions do, see actions.ts), but they
 * enforce every business rule (who may touch a task, what blocks completion) so the rules cannot be bypassed from one screen.
 */

export type ServiceResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const OPEN: OnboardingStatus[] = ["NOT_STARTED", "IN_PROGRESS"];

async function activeUsersByRole(): Promise<{ byRole: Partial<Record<Role, string[]>>; roles: Map<string, Role> }> {
  const users = await db.user.findMany({ where: { status: "ACTIVE" }, select: { id: true, role: true } });
  const byRole: Partial<Record<Role, string[]>> = {};
  const roles = new Map<string, Role>();
  for (const u of users) {
    (byRole[u.role] ??= []).push(u.id);
    roles.set(u.id, u.role);
  }
  return { byRole, roles };
}

/** Admin and HR open the joiner page; everybody else gets the page that lists only their own tasks. */
export function taskLinkFor(role: Role | undefined, onboardingId: string): string {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "HR" ? `/modules/onboarding/${onboardingId}` : "/modules/onboarding/my-tasks";
}

// ------------------------------------------------------------------ create

export interface CreateOnboardingInput {
  employeeId: string;
  templateId: string;
  /** The wizard created the portal login just now (the "create portal login" task is then already done). */
  portalLoginCreated?: boolean;
}

export type CreateOnboardingResult = ServiceResult<{ id: string; taskCount: number; managerFellBack: boolean }>;

export async function createOnboarding(actor: { id: string }, input: CreateOnboardingInput): Promise<CreateOnboardingResult> {
  const employee = await db.employee.findUnique({
    where: { id: input.employeeId },
    select: {
      id: true,
      employeeCode: true,
      firstName: true,
      lastName: true,
      status: true,
      userId: true,
      dateOfJoining: true,
      onboarding: { select: { id: true } },
      reportingManager: { select: { status: true, userId: true, user: { select: { status: true } } } },
    },
  });
  if (!employee) return { ok: false, error: "This employee no longer exists." };
  const eligible = checkJoinerEligible({ employeeStatus: employee.status, hasOnboarding: employee.onboarding !== null });
  if (!eligible.ok) return eligible;

  const template = await db.onboardingTemplate.findUnique({ where: { id: input.templateId }, include: { items: true } });
  if (!template || !template.isActive) return { ok: false, error: "Choose an active onboarding template." };
  if (template.items.length === 0) return { ok: false, error: "This template has no tasks yet. Add tasks to it or choose another template." };

  const manager: ManagerInfo | null = employee.reportingManager
    ? { userId: employee.reportingManager.userId, userActive: employee.reportingManager.user?.status === "ACTIVE", employeeStatus: employee.reportingManager.status }
    : null;
  const joiningDate = dbDateToIso(employee.dateOfJoining);
  const tasks = buildTasks({ items: sortTemplateItems(template.items), joiningDate, manager, joinerUserId: employee.userId, portalLoginCreated: input.portalLoginCreated });
  const today = istToday();
  const now = new Date();
  const anyDone = tasks.some((t) => t.status === "DONE");

  let created: { id: string };
  try {
    created = await db.onboarding.create({
      data: {
        employeeId: employee.id,
        templateId: template.id,
        status: anyDone ? "IN_PROGRESS" : "NOT_STARTED",
        startedAt: anyDone ? now : null,
        createdById: actor.id,
        tasks: {
          create: tasks.map((t) => ({
            sortOrder: t.sortOrder,
            title: t.title,
            description: t.description,
            ownerRole: t.ownerRole,
            assigneeUserId: t.assigneeUserId,
            dueDate: isoToDbDate(t.dueDate),
            isRequired: t.isRequired,
            status: t.status,
            note: t.note,
            ...(t.status === "DONE" ? { completedById: actor.id, completedAt: now } : {}),
            // Tasks that are already due are announced right now, so the "due today" reminder does not repeat them.
            ...(t.dueDate <= today ? { dueNotifiedAt: now } : {}),
          })),
        },
      },
      select: { id: true },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "This employee already has an onboarding." };
    throw error;
  }

  await logAudit({
    userId: actor.id,
    action: "onboarding.created",
    entity: "onboarding",
    entityId: created.id,
    detail: { employeeId: employee.id, employeeCode: employee.employeeCode, templateId: template.id, tasks: tasks.length, ...(input.portalLoginCreated ? { portalLoginCreated: true } : {}) },
  });

  const managerFellBack = tasks.some((t) => t.managerFallback);
  await notifyAssignees(created.id, fullName(employee), joiningDate, await loadOpenTasks(created.id));
  return { ok: true, id: created.id, taskCount: tasks.length, managerFellBack };
}

async function loadOpenTasks(onboardingId: string) {
  return db.onboardingTask.findMany({ where: { onboardingId, status: "PENDING" }, select: { id: true, ownerRole: true, assigneeUserId: true, title: true, dueDate: true } });
}

/** One in-portal notification per person, listing how many tasks are theirs. Never throws (notify() never does). */
async function notifyAssignees(onboardingId: string, joinerName: string, joiningDate: string, tasks: { id: string; ownerRole: OwnerRole; assigneeUserId: string | null }[]) {
  const { byRole, roles } = await activeUsersByRole();
  const recipients = resolveRecipients(tasks, byRole);
  for (const [userId, taskIds] of recipients) {
    await notify({
      userId,
      type: "onboarding.assigned",
      title: `New joiner: ${joinerName}`,
      body: `${taskCountLabel(taskIds.length)} ${taskIds.length === 1 ? "is" : "are"} assigned to you for ${joinerName}, who joins on ${formatCalendarDate(joiningDate)}.`,
      linkPath: taskLinkFor(roles.get(userId), onboardingId),
    });
  }
}

// ------------------------------------------------------------------ tasks

export type TaskResult = ServiceResult<{ message: string; readyToComplete: boolean }>;

const ACTION_LABEL: Record<TaskAction, string> = { done: "marked done", skip: "skipped", reopen: "reopened" };

/** Marks one task done or skipped (with a note), or reopens it. Only the task's owner, HR or an Admin may do this. */
export async function updateTask(actor: { id: string; role: Role }, taskId: string, action: TaskAction, note?: string | null): Promise<TaskResult> {
  const task = await db.onboardingTask.findUnique({
    where: { id: taskId },
    select: {
      id: true,
      title: true,
      ownerRole: true,
      assigneeUserId: true,
      status: true,
      isRequired: true,
      onboardingId: true,
      onboarding: { select: { id: true, status: true, employee: { select: { firstName: true, lastName: true, employeeCode: true } } } },
    },
  });
  if (!task) return { ok: false, error: "This task no longer exists." };

  const check = checkTaskAction({ action, viewer: actor, task, onboardingStatus: task.onboarding.status, note });
  if (!check.ok) return check;

  const trimmed = note?.trim() || null;
  const now = new Date();
  const expected: TaskStatus[] = action === "reopen" ? ["DONE", "SKIPPED"] : ["PENDING"];
  const nextStatus: TaskStatus = action === "done" ? "DONE" : action === "skip" ? "SKIPPED" : "PENDING";

  const changed = await db.$transaction(async (tx) => {
    const updated = await tx.onboardingTask.updateMany({
      where: { id: task.id, status: { in: expected }, onboarding: { status: { in: OPEN } } },
      data: action === "reopen" ? { status: "PENDING", completedById: null, completedAt: null, note: trimmed } : { status: nextStatus, completedById: actor.id, completedAt: now, note: trimmed },
    });
    if (updated.count !== 1) return false;
    if (action !== "reopen") await tx.onboarding.updateMany({ where: { id: task.onboardingId, status: "NOT_STARTED" }, data: { status: statusAfterTaskChange("NOT_STARTED", true), startedAt: now } });
    return true;
  });
  if (!changed) return { ok: false, error: "Someone else has just changed this task. Refresh the page to see its current state." };

  await logAudit({
    userId: actor.id,
    action: `onboarding.task_${action === "done" ? "done" : action === "skip" ? "skipped" : "reopened"}`,
    entity: "onboarding_task",
    entityId: task.id,
    detail: { onboardingId: task.onboardingId, title: task.title, ownerRole: task.ownerRole, hasNote: Boolean(trimmed) },
  });

  let readyToComplete = false;
  if (action === "done") {
    const tasks = await db.onboardingTask.findMany({ where: { onboardingId: task.onboardingId }, select: { status: true, isRequired: true, dueDate: true } });
    const progress = summarizeProgress(tasks.map((t) => ({ status: t.status, isRequired: t.isRequired, dueDate: dbDateToIso(t.dueDate) })));
    readyToComplete = progress.requiredPending === 0 && progress.requiredTotal > 0;
    if (readyToComplete) {
      const name = fullName(task.onboarding.employee);
      const { byRole } = await activeUsersByRole();
      await notify({
        userIds: byRole.HR ?? [],
        type: "onboarding.ready",
        title: `Ready to complete: ${name}`,
        body: `Every required onboarding task for ${name} (${task.onboarding.employee.employeeCode}) is done. Open the onboarding to complete it.`,
        linkPath: `/modules/onboarding/${task.onboardingId}`,
      });
    }
  }
  return { ok: true, message: `Task ${ACTION_LABEL[action]}.`, readyToComplete };
}

// ------------------------------------------------------------------ completing and cancelling

/** Completes an onboarding once every required task is done. Optional tasks still open are closed as skipped. */
export async function completeOnboarding(actor: { id: string }, onboardingId: string): Promise<ServiceResult<{ message: string }>> {
  const onboarding = await db.onboarding.findUnique({
    where: { id: onboardingId },
    select: { id: true, status: true, startedAt: true, employee: { select: { firstName: true, lastName: true, employeeCode: true } }, tasks: { select: { id: true, status: true, isRequired: true, dueDate: true } } },
  });
  if (!onboarding) return { ok: false, error: "This onboarding no longer exists." };
  const check = checkCompletion(onboarding.status, onboarding.tasks.map((t) => ({ status: t.status, isRequired: t.isRequired, dueDate: dbDateToIso(t.dueDate) })));
  if (!check.ok) return { ok: false, error: check.error ?? "This onboarding cannot be completed yet." };

  const now = new Date();
  const done = await db.$transaction(async (tx) => {
    const updated = await tx.onboarding.updateMany({ where: { id: onboarding.id, status: { in: OPEN } }, data: { status: "COMPLETED", completedAt: now, startedAt: onboarding.startedAt ?? now } });
    if (updated.count !== 1) return false;
    // Re-check inside the transaction: a required task may have been reopened a moment ago.
    const stillPending = await tx.onboardingTask.count({ where: { onboardingId: onboarding.id, isRequired: true, status: { not: "DONE" } } });
    if (stillPending > 0) throw new Error("REQUIRED_PENDING");
    await tx.onboardingTask.updateMany({
      where: { onboardingId: onboarding.id, status: "PENDING", isRequired: false },
      data: { status: "SKIPPED", completedById: actor.id, completedAt: now, note: "Closed when the onboarding was completed." },
    });
    return true;
  }).catch((error: unknown) => {
    if (error instanceof Error && error.message === "REQUIRED_PENDING") return null;
    throw error;
  });
  if (done === null) return { ok: false, error: "A required task was reopened a moment ago. Refresh the page and finish it first." };
  if (!done) return { ok: false, error: "Someone else has just changed this onboarding. Refresh the page." };

  await logAudit({ userId: actor.id, action: "onboarding.completed", entity: "onboarding", entityId: onboarding.id, detail: { employeeCode: onboarding.employee.employeeCode, optionalClosed: check.optionalPending } });
  const name = fullName(onboarding.employee);
  const { byRole } = await activeUsersByRole();
  await notify({
    userIds: [...(byRole.HR ?? []), ...(byRole.FINANCE ?? [])],
    type: "onboarding.completed",
    title: `Onboarding completed: ${name}`,
    body: `${name} (${onboarding.employee.employeeCode}) has finished onboarding. The joiner and HR have finished their parts.`,
    linkPath: `/modules/onboarding/${onboarding.id}`,
    email: true,
  });
  return { ok: true, message: `Onboarding of ${name} is complete.` };
}

export async function cancelOnboarding(actor: { id: string }, onboardingId: string, reason: string): Promise<ServiceResult<{ message: string }>> {
  const onboarding = await db.onboarding.findUnique({ where: { id: onboardingId }, select: { id: true, status: true, employee: { select: { firstName: true, lastName: true, employeeCode: true } } } });
  if (!onboarding) return { ok: false, error: "This onboarding no longer exists." };
  const check = checkCancel(onboarding.status, reason);
  if (!check.ok) return check;

  const updated = await db.onboarding.updateMany({ where: { id: onboarding.id, status: { in: OPEN } }, data: { status: "CANCELLED", cancelledAt: new Date(), cancelReason: reason.trim() } });
  if (updated.count !== 1) return { ok: false, error: "Someone else has just changed this onboarding. Refresh the page." };
  await logAudit({ userId: actor.id, action: "onboarding.cancelled", entity: "onboarding", entityId: onboarding.id, detail: { employeeCode: onboarding.employee.employeeCode, hasReason: true } });
  return { ok: true, message: `Onboarding of ${fullName(onboarding.employee)} was cancelled.` };
}

/** Puts a cancelled onboarding back to work (its tasks are kept exactly as they were). */
export async function reopenOnboarding(actor: { id: string }, onboardingId: string): Promise<ServiceResult<{ message: string }>> {
  const onboarding = await db.onboarding.findUnique({ where: { id: onboardingId }, select: { id: true, status: true, startedAt: true, employee: { select: { firstName: true, lastName: true, employeeCode: true } } } });
  if (!onboarding) return { ok: false, error: "This onboarding no longer exists." };
  if (onboarding.status !== "CANCELLED") return { ok: false, error: "Only a cancelled onboarding can be reopened." };
  const updated = await db.onboarding.updateMany({ where: { id: onboarding.id, status: "CANCELLED" }, data: { status: onboarding.startedAt ? "IN_PROGRESS" : "NOT_STARTED", cancelledAt: null, cancelReason: null } });
  if (updated.count !== 1) return { ok: false, error: "Someone else has just changed this onboarding. Refresh the page." };
  await logAudit({ userId: actor.id, action: "onboarding.reopened", entity: "onboarding", entityId: onboarding.id, detail: { employeeCode: onboarding.employee.employeeCode } });
  return { ok: true, message: `Onboarding of ${fullName(onboarding.employee)} was reopened.` };
}

// ------------------------------------------------------------------ "due today" reminders

/**
 * Tells the owners about tasks that have reached their due date (once per task: the task remembers it was announced).
 * Nothing runs by itself on a schedule, so the portal calls this when somebody opens a page (throttled), and
 * `npm run onboarding:reminders` can be put on a daily cron job. Safe to call as often as you like and from several
 * places at once.
 */
export async function sendDueReminders(now: Date = new Date()): Promise<{ tasks: number; notified: number }> {
  const today = istToday(now);
  const due = await db.onboardingTask.findMany({
    where: { status: "PENDING", dueNotifiedAt: null, dueDate: { lte: isoToDbDate(today) }, onboarding: { status: { in: OPEN } } },
    select: { id: true, title: true, ownerRole: true, assigneeUserId: true, dueDate: true, onboardingId: true, onboarding: { select: { employee: { select: { firstName: true, lastName: true } } } } },
    orderBy: [{ dueDate: "asc" }, { sortOrder: "asc" }],
    take: 500,
  });
  if (due.length === 0) return { tasks: 0, notified: 0 };

  const claimed: typeof due = [];
  for (const task of due) {
    const result = await db.onboardingTask.updateMany({ where: { id: task.id, dueNotifiedAt: null, status: "PENDING" }, data: { dueNotifiedAt: now } });
    if (result.count === 1) claimed.push(task);
  }
  if (claimed.length === 0) return { tasks: 0, notified: 0 };

  const { byRole, roles } = await activeUsersByRole();
  const recipients = resolveRecipients(claimed, byRole);
  const byId = new Map(claimed.map((t) => [t.id, t]));
  let notified = 0;
  for (const [userId, taskIds] of recipients) {
    const mine = taskIds.map((id) => byId.get(id)).filter((t): t is (typeof claimed)[number] => Boolean(t));
    const overdue = mine.filter((t) => dbDateToIso(t.dueDate) < today).length;
    const lines = mine.slice(0, 4).map((t) => `${t.title} (${fullName(t.onboarding.employee)})`);
    const more = mine.length > lines.length ? ` and ${mine.length - lines.length} more` : "";
    const first = mine[0];
    const result = await notify({
      userId,
      type: "onboarding.due",
      title: mine.length === 1 ? "An onboarding task is due" : `${mine.length} onboarding tasks are due`,
      body: `${overdue > 0 ? `${overdue} of them ${overdue === 1 ? "is" : "are"} already overdue. ` : ""}${lines.join("; ")}${more}.`,
      linkPath: mine.length === 1 && first ? taskLinkFor(roles.get(userId), first.onboardingId) : "/modules/onboarding/my-tasks",
    });
    notified += result.notified;
  }
  return { tasks: claimed.length, notified };
}

let lastReminderRun = 0;
const REMINDER_THROTTLE_MS = 10 * 60 * 1000;

/** Called from the portal layout on every page view; does real work at most once per 10 minutes per server process. */
export async function maybeSendDueReminders(): Promise<void> {
  const now = Date.now();
  if (now - lastReminderRun < REMINDER_THROTTLE_MS) return;
  lastReminderRun = now;
  try {
    await sendDueReminders();
  } catch (error) {
    console.error("[onboarding] due reminders failed:", error instanceof Error ? error.message : "unknown error");
  }
}
