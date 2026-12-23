import type { Role } from "@/lib/rbac/roles";
import { addDays, isIsoDate } from "@/modules/employees/schema";

/**
 * Business rules of onboarding. Pure functions (no database, no `server-only`) so `npm test` covers them.
 * Dates are calendar days written "YYYY-MM-DD" (India), never times, so nothing here depends on the server's time zone.
 */

// ------------------------------------------------------------------ vocabulary

export const OWNER_ROLES = ["ADMIN", "HR", "FINANCE", "MANAGER"] as const;
export type OwnerRole = (typeof OWNER_ROLES)[number];
export const OWNER_ROLE_LABELS: Record<OwnerRole, string> = { ADMIN: "Admin", HR: "HR", FINANCE: "Finance", MANAGER: "Reporting manager" };

export const ONBOARDING_STATUSES = ["NOT_STARTED", "IN_PROGRESS", "COMPLETED", "CANCELLED"] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];
export const ONBOARDING_STATUS_LABELS: Record<OnboardingStatus, string> = { NOT_STARTED: "Not started", IN_PROGRESS: "In progress", COMPLETED: "Completed", CANCELLED: "Cancelled" };

export const TASK_STATUSES = ["PENDING", "DONE", "SKIPPED"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = { PENDING: "To do", DONE: "Done", SKIPPED: "Skipped" };

/** An onboarding in one of these states is still being worked on. */
export const OPEN_STATUSES: readonly OnboardingStatus[] = ["NOT_STARTED", "IN_PROGRESS"];

export function isOpenStatus(status: OnboardingStatus): boolean {
  return OPEN_STATUSES.includes(status);
}

/** Admin and HR run onboarding (the module registry enforces the same on every route). */
export function canManageOnboarding(role: Role): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "HR";
}

/** Only an Admin or Super Admin edits templates; HR can read them and pick one when registering a joiner. */
export function canEditTemplates(role: Role): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN";
}

// ------------------------------------------------------------------ dates

export const MIN_OFFSET_DAYS = -90;
export const MAX_OFFSET_DAYS = 365;

export function isValidOffset(offset: number): boolean {
  return Number.isInteger(offset) && offset >= MIN_OFFSET_DAYS && offset <= MAX_OFFSET_DAYS;
}

/**
 * The due date of a task: the joining date plus the offset in calendar days. Weekends and holidays are NOT adjusted:
 * a task "1 day before" a Monday joining date is due on the Sunday (HR can read it as "before the joiner arrives").
 */
export function computeDueDate(joiningDate: string, offsetDays: number): string {
  if (!isIsoDate(joiningDate)) throw new Error("The joining date must be a valid date (YYYY-MM-DD).");
  if (!isValidOffset(offsetDays)) throw new Error(`The due offset must be a whole number of days between ${MIN_OFFSET_DAYS} and ${MAX_OFFSET_DAYS}.`);
  return addDays(joiningDate, offsetDays);
}

/** Whole days from one calendar day to another (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** "Joining day", "3 days before joining", "7 days after joining". */
export function offsetLabel(offsetDays: number): string {
  if (offsetDays === 0) return "Joining day";
  const n = Math.abs(offsetDays);
  return `${n} ${n === 1 ? "day" : "days"} ${offsetDays < 0 ? "before" : "after"} joining`;
}

/** The Monday to Sunday week that contains `today`. */
export function weekRange(today: string): { from: string; to: string } {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 = Sunday
  const sinceMonday = (weekday + 6) % 7;
  const from = addDays(today, -sinceMonday);
  return { from, to: addDays(from, 6) };
}

/** True when `date` is on or between the two days. */
export function isWithin(date: string, from: string, to: string): boolean {
  return date >= from && date <= to;
}

// ------------------------------------------------------------------ template items

export interface OrderedItem {
  id: string;
  sortOrder: number;
  title: string;
}

/** Items in checklist order: by sort order, then by title so equal orders stay stable. Does not change the input. */
export function sortTemplateItems<T extends OrderedItem>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title) || a.id.localeCompare(b.id));
}

/** The next free sort order for an item added at the end of the list. */
export function nextSortOrder(items: readonly { sortOrder: number }[]): number {
  return items.reduce((max, i) => Math.max(max, i.sortOrder), 0) + 1;
}

/** Ids in their new order after moving one item up or down by one place. Moving past either end changes nothing. */
export function moveItem<T extends OrderedItem>(items: readonly T[], id: string, direction: "up" | "down"): string[] {
  const ids = sortTemplateItems(items).map((i) => i.id);
  const from = ids.indexOf(id);
  if (from === -1) return ids;
  const to = direction === "up" ? from - 1 : from + 1;
  if (to < 0 || to >= ids.length) return ids;
  [ids[from], ids[to]] = [ids[to], ids[from]];
  return ids;
}

/** Sort orders 1..n for an ordered list of ids (what gets written to the database after a move or a delete). */
export function renumber(ids: readonly string[]): { id: string; sortOrder: number }[] {
  return ids.map((id, index) => ({ id, sortOrder: index + 1 }));
}

// ------------------------------------------------------------------ generating tasks

export interface ManagerInfo {
  userId: string | null;
  userActive: boolean;
  employeeStatus: "ACTIVE" | "ON_NOTICE" | "EXITED";
}

export interface TaskOwner {
  ownerRole: OwnerRole;
  assigneeUserId: string | null;
  /** True when a MANAGER task had to go to HR because there is no usable reporting manager. */
  fellBack: boolean;
}

export const MANAGER_FALLBACK_NOTE = "There is no reporting manager with an active portal login, so HR owns this task.";

/**
 * Who owns a task. MANAGER tasks go to the reporting manager's portal login. Without a manager, or when the manager has no
 * active login, has exited, or is the joiner themselves, HR owns it instead. Every other role keeps the role.
 */
export function resolveTaskOwner(input: { ownerRole: OwnerRole; manager: ManagerInfo | null; joinerUserId?: string | null }): TaskOwner {
  const { ownerRole, manager, joinerUserId } = input;
  if (ownerRole !== "MANAGER") return { ownerRole, assigneeUserId: null, fellBack: false };
  const usable = manager && manager.userId && manager.userActive && manager.employeeStatus !== "EXITED" && manager.userId !== joinerUserId;
  return usable ? { ownerRole: "MANAGER", assigneeUserId: manager.userId as string, fellBack: false } : { ownerRole: "HR", assigneeUserId: null, fellBack: true };
}

export interface TemplateItemInput extends OrderedItem {
  description: string | null;
  ownerRole: OwnerRole;
  dueOffsetDays: number;
  isRequired: boolean;
}

export interface GeneratedTask {
  sortOrder: number;
  title: string;
  description: string | null;
  ownerRole: OwnerRole;
  assigneeUserId: string | null;
  dueDate: string;
  isRequired: boolean;
  /** Tasks that were already done when the checklist was created (for example the portal login made by the wizard). */
  status: "PENDING" | "DONE";
  note: string | null;
  /** True when a MANAGER task was given to HR because there is no usable reporting manager. */
  managerFallback: boolean;
}

/** Title of the default "create portal login" task. The wizard completes it when it creates the login itself. */
export const PORTAL_LOGIN_TASK_TITLE = "Create the portal login";
export const PORTAL_LOGIN_DONE_NOTE = "Created in the New joiner wizard.";

/**
 * Copies a template into the tasks of one joiner: checklist order, due dates from the joining date, owners resolved.
 * Sort orders are renumbered 1..n so gaps in the template never leak into the checklist.
 */
export function buildTasks(input: { items: readonly TemplateItemInput[]; joiningDate: string; manager: ManagerInfo | null; joinerUserId?: string | null; portalLoginCreated?: boolean }): GeneratedTask[] {
  return sortTemplateItems(input.items).map((item, index) => {
    const owner = resolveTaskOwner({ ownerRole: item.ownerRole, manager: input.manager, joinerUserId: input.joinerUserId });
    const description = [item.description?.trim(), owner.fellBack ? MANAGER_FALLBACK_NOTE : null].filter(Boolean).join(" ") || null;
    const autoDone = Boolean(input.portalLoginCreated) && item.title === PORTAL_LOGIN_TASK_TITLE;
    return {
      sortOrder: index + 1,
      title: item.title,
      description,
      ownerRole: owner.ownerRole,
      assigneeUserId: owner.assigneeUserId,
      dueDate: computeDueDate(input.joiningDate, item.dueOffsetDays),
      isRequired: item.isRequired,
      status: autoDone ? "DONE" : "PENDING",
      note: autoDone ? PORTAL_LOGIN_DONE_NOTE : null,
      managerFallback: owner.fellBack,
    };
  });
}

// ------------------------------------------------------------------ progress and state

export interface ProgressTask {
  status: TaskStatus;
  isRequired: boolean;
  dueDate: string;
}

export interface Progress {
  total: number;
  done: number;
  skipped: number;
  pending: number;
  /** Share of tasks that are resolved (done or skipped), as a whole percent. 0 when there are no tasks. */
  percent: number;
  requiredTotal: number;
  requiredDone: number;
  requiredPending: number;
}

export function summarizeProgress(tasks: readonly ProgressTask[]): Progress {
  const done = tasks.filter((t) => t.status === "DONE").length;
  const skipped = tasks.filter((t) => t.status === "SKIPPED").length;
  const required = tasks.filter((t) => t.isRequired);
  const requiredDone = required.filter((t) => t.status === "DONE").length;
  return {
    total: tasks.length,
    done,
    skipped,
    pending: tasks.length - done - skipped,
    percent: tasks.length === 0 ? 0 : Math.round(((done + skipped) / tasks.length) * 100),
    requiredTotal: required.length,
    requiredDone,
    requiredPending: required.length - requiredDone,
  };
}

export type TaskState = "done" | "skipped" | "overdue" | "due-today" | "upcoming";

export function taskState(task: { status: TaskStatus; dueDate: string }, today: string): TaskState {
  if (task.status === "DONE") return "done";
  if (task.status === "SKIPPED") return "skipped";
  if (task.dueDate < today) return "overdue";
  return task.dueDate === today ? "due-today" : "upcoming";
}

export function isOverdue(task: { status: TaskStatus; dueDate: string }, today: string): boolean {
  return taskState(task, today) === "overdue";
}

export function countOverdue(tasks: readonly { status: TaskStatus; dueDate: string }[], today: string): number {
  return tasks.filter((t) => isOverdue(t, today)).length;
}

/** "3 days overdue", "Due today", "Due in 2 days". */
export function dueLabel(dueDate: string, today: string): string {
  const diff = daysBetween(today, dueDate);
  if (diff === 0) return "Due today";
  const n = Math.abs(diff);
  return diff < 0 ? `${n} ${n === 1 ? "day" : "days"} overdue` : `Due in ${n} ${n === 1 ? "day" : "days"}`;
}

export interface DueGroup<T> {
  dueDate: string;
  tasks: T[];
}

/** Tasks grouped by due date (earliest first); inside a group the checklist order is kept. */
export function groupByDueDate<T extends { dueDate: string; sortOrder: number }>(tasks: readonly T[]): DueGroup<T>[] {
  const map = new Map<string, T[]>();
  for (const task of [...tasks].sort((a, b) => a.sortOrder - b.sortOrder)) {
    const list = map.get(task.dueDate) ?? [];
    list.push(task);
    map.set(task.dueDate, list);
  }
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dueDate, list]) => ({ dueDate, tasks: list }));
}

// ------------------------------------------------------------------ who may do what

export interface Viewer {
  id: string;
  role: Role;
}

export interface ActionableTask {
  ownerRole: OwnerRole;
  assigneeUserId: string | null;
}

/**
 * May this person tick, skip or reopen this task? Admin and HR always. Finance for Finance tasks. The reporting manager
 * (the assigned login) for their own tasks, whatever their portal role is.
 */
export function canActOnTask(viewer: Viewer, task: ActionableTask): boolean {
  if (viewer.role === "ADMIN" || viewer.role === "SUPER_ADMIN" || viewer.role === "HR") return true;
  if (task.assigneeUserId) return task.assigneeUserId === viewer.id;
  return task.ownerRole !== "MANAGER" && task.ownerRole === viewer.role;
}

/** Does this task belong in the viewer's "My onboarding tasks" list? */
export function isTaskForViewer(viewer: Viewer, task: ActionableTask): boolean {
  if (task.assigneeUserId) return task.assigneeUserId === viewer.id;
  return task.ownerRole !== "MANAGER" && task.ownerRole === viewer.role;
}

export const NOTE_MAX = 500;

export type TaskAction = "done" | "skip" | "reopen";

export interface TaskActionCheck {
  action: TaskAction;
  viewer: Viewer;
  task: ActionableTask & { status: TaskStatus; isRequired: boolean };
  onboardingStatus: OnboardingStatus;
  note?: string | null;
}

export type CheckResult = { ok: true } | { ok: false; error: string };

export function checkTaskAction(input: TaskActionCheck): CheckResult {
  const { action, viewer, task, onboardingStatus } = input;
  if (!isOpenStatus(onboardingStatus)) {
    return { ok: false, error: onboardingStatus === "COMPLETED" ? "This onboarding is already completed, so its tasks can no longer be changed." : "This onboarding was cancelled, so its tasks can no longer be changed." };
  }
  if (!canActOnTask(viewer, task)) return { ok: false, error: "This task belongs to somebody else. Only its owner, HR or an Admin can update it." };
  const note = input.note?.trim() ?? "";
  if (note.length > NOTE_MAX) return { ok: false, error: `The note is too long (${NOTE_MAX} characters at most).` };

  if (action === "reopen") {
    if (!canManageOnboarding(viewer.role)) return { ok: false, error: "Only HR or an Admin can reopen a task." };
    if (task.status === "PENDING") return { ok: false, error: "This task is not done yet." };
    return { ok: true };
  }
  if (task.status !== "PENDING") return { ok: false, error: `This task is already ${task.status === "DONE" ? "done" : "skipped"}.` };
  if (action === "skip") {
    if (task.isRequired) return { ok: false, error: "This task is required, so it cannot be skipped. Mark it done instead." };
    if (note.length < 3) return { ok: false, error: "Say why this task is skipped (a few words)." };
  }
  return { ok: true };
}

/** First resolved task moves a not-started onboarding to in progress. Otherwise the status is unchanged. */
export function statusAfterTaskChange(current: OnboardingStatus, anyResolved: boolean): OnboardingStatus {
  return current === "NOT_STARTED" && anyResolved ? "IN_PROGRESS" : current;
}

export interface CompletionCheck {
  ok: boolean;
  error?: string;
  /** Required tasks still waiting. */
  requiredPending: number;
  /** Optional tasks still waiting; they are closed as skipped when the onboarding completes. */
  optionalPending: number;
}

/** An onboarding can be completed only when every required task is done (skipped is not enough). */
export function checkCompletion(status: OnboardingStatus, tasks: readonly ProgressTask[]): CompletionCheck {
  const requiredPending = tasks.filter((t) => t.isRequired && t.status !== "DONE").length;
  const optionalPending = tasks.filter((t) => !t.isRequired && t.status === "PENDING").length;
  if (!isOpenStatus(status)) return { ok: false, error: status === "COMPLETED" ? "This onboarding is already completed." : "This onboarding was cancelled.", requiredPending, optionalPending };
  if (tasks.length === 0) return { ok: false, error: "There are no tasks on this onboarding.", requiredPending, optionalPending };
  if (requiredPending > 0) {
    return { ok: false, error: `${requiredPending} required ${requiredPending === 1 ? "task is" : "tasks are"} not done yet. Finish ${requiredPending === 1 ? "it" : "them"} before completing the onboarding.`, requiredPending, optionalPending };
  }
  return { ok: true, requiredPending, optionalPending };
}

export const CANCEL_REASON_MIN = 3;
export const CANCEL_REASON_MAX = 300;

export function checkCancel(status: OnboardingStatus, reason: string): CheckResult {
  if (!isOpenStatus(status)) return { ok: false, error: status === "COMPLETED" ? "A completed onboarding cannot be cancelled." : "This onboarding is already cancelled." };
  const trimmed = reason.trim();
  if (trimmed.length < CANCEL_REASON_MIN) return { ok: false, error: "Give a reason for cancelling." };
  if (trimmed.length > CANCEL_REASON_MAX) return { ok: false, error: `The reason is too long (${CANCEL_REASON_MAX} characters at most).` };
  return { ok: true };
}

/** An employee can be put through onboarding once: they must be active and have no onboarding yet. */
export function checkJoinerEligible(input: { employeeStatus: "ACTIVE" | "ON_NOTICE" | "EXITED"; hasOnboarding: boolean }): CheckResult {
  if (input.hasOnboarding) return { ok: false, error: "This employee already has an onboarding." };
  if (input.employeeStatus !== "ACTIVE") return { ok: false, error: "Onboarding can only be started for an active employee." };
  return { ok: true };
}

// ------------------------------------------------------------------ notifications

export interface RecipientTask {
  id: string;
  ownerRole: OwnerRole;
  assigneeUserId: string | null;
}

/**
 * Which login gets told about which tasks. A task with an assignee goes to that login; any other task goes to every
 * active login that holds the owner role. Returns user id -> task ids (each user once).
 */
export function resolveRecipients(tasks: readonly RecipientTask[], usersByRole: Readonly<Partial<Record<Role, readonly string[]>>>): Map<string, string[]> {
  const result = new Map<string, string[]>();
  const add = (userId: string, taskId: string) => result.set(userId, [...(result.get(userId) ?? []), taskId]);
  for (const task of tasks) {
    if (task.assigneeUserId) {
      add(task.assigneeUserId, task.id);
      continue;
    }
    if (task.ownerRole === "MANAGER") continue;
    for (const userId of new Set(usersByRole[task.ownerRole] ?? [])) add(userId, task.id);
  }
  return result;
}

export function taskCountLabel(count: number): string {
  return `${count} onboarding ${count === 1 ? "task" : "tasks"}`;
}
