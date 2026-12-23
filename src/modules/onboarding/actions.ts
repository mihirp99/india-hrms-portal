"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { logAudit } from "@/lib/audit";
import { requireModule, requireUser } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { assignableLoginRoles, canManageEmployees, fullName } from "@/modules/employees/rules";
import { formatCalendarDate, formValues, type FieldErrors } from "@/modules/employees/schema";
import { createEmployeeRecord, createLoginForEmployee } from "@/modules/employees/service";
import type { EmployeeActionResult } from "@/modules/employees/actions";
import { renderEmail } from "@/modules/notifications/email-template";
import { notify, sendEmail } from "@/modules/notifications/service";
import { cancelOnboarding, completeOnboarding, createOnboarding, reopenOnboarding, updateTask } from "./service";
import { canEditTemplates, canManageOnboarding, checkJoinerEligible, type TaskAction } from "./rules";
import { addTemplateItem, createTemplate, deleteTemplate, deleteTemplateItem, ensureDefaultTemplate, moveTemplateItem, setDefaultTemplate, setTemplateActive, updateTemplate, updateTemplateItem, type TemplateResult } from "./templates";
import { cancelReasonSchema, checked, idSchema, joinerOptionsSchema, noteSchema } from "./schema";
import { WELCOME_TITLE, buildWelcomeBody } from "./welcome";

/**
 * Onboarding actions. Admin/HR actions start with guardManage() (requireModule("onboarding") + role check); template edits
 * with guardAdmin(). The task actions are the one exception: they use requireUser() because a reporting manager with the Staff
 * role must be able to tick off their own tasks, and the service then checks, task by task, that the person is the owner,
 * HR or an Admin. Input is validated with zod on the server and everything is audited.
 */

export interface ActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
  fieldErrors?: FieldErrors;
}

export interface JoinerActionResult extends EmployeeActionResult {
  onboardingId?: string;
  welcomeSent?: boolean;
  managerFallback?: boolean;
}

const BASE = "/modules/onboarding";

function refresh() {
  revalidatePath(BASE, "layout");
}

async function guardManage() {
  const user = await requireModule("onboarding");
  if (!canManageOnboarding(user.role)) throw new Error("Not allowed.");
  return user;
}

async function guardAdmin() {
  const user = await requireModule("onboarding");
  if (!canEditTemplates(user.role)) throw new Error("Only an Admin can change templates.");
  return user;
}

// ------------------------------------------------------------------ New joiner wizard

export async function registerJoinerAction(_prev: JoinerActionResult, formData: FormData): Promise<JoinerActionResult> {
  const user = await guardManage();
  const values = formValues(formData);

  const options = joinerOptionsSchema.safeParse({
    mode: values.mode,
    templateId: values.templateId,
    employeeId: values.employeeId,
    createLogin: checked(values.createLogin),
    loginRole: values.loginRole || "STAFF",
    sendWelcome: checked(values.sendWelcome),
  });
  if (!options.success) {
    const fieldErrors: FieldErrors = {};
    for (const issue of options.error.issues) fieldErrors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { error: options.error.issues[0]?.message ?? "Check the onboarding options.", fieldErrors };
  }
  const opts = options.data;

  const template = await db.onboardingTemplate.findUnique({ where: { id: opts.templateId }, select: { isActive: true, _count: { select: { items: true } } } });
  if (!template || !template.isActive) return { error: "Choose an active onboarding template.", fieldErrors: { templateId: "Choose an active onboarding template." } };
  if (template._count.items === 0) return { error: "This template has no tasks yet. Choose another template.", fieldErrors: { templateId: "This template has no tasks yet." } };

  if (opts.createLogin && !assignableLoginRoles(user.role).includes(opts.loginRole)) {
    return { error: "You cannot create a login with that role.", fieldErrors: { loginRole: "Choose a role you are allowed to give." } };
  }

  let employeeId: string;
  if (opts.mode === "existing") {
    if (!opts.employeeId) return { error: "Choose the employee who is joining.", fieldErrors: { employeeId: "Choose an employee." } };
    const existing = await db.employee.findUnique({ where: { id: opts.employeeId }, select: { id: true, status: true, onboarding: { select: { id: true } } } });
    if (!existing) return { error: "This employee no longer exists.", fieldErrors: { employeeId: "Choose an employee." } };
    const eligible = checkJoinerEligible({ employeeStatus: existing.status, hasOnboarding: existing.onboarding !== null });
    if (!eligible.ok) return { error: eligible.error, fieldErrors: { employeeId: eligible.error } };
    employeeId = existing.id;
  } else {
    if (!canManageEmployees(user.role)) throw new Error("Not allowed.");
    const created = await createEmployeeRecord(user, values);
    if (!created.ok) return { error: created.error, ...(created.fieldErrors ? { fieldErrors: created.fieldErrors } : {}) };
    employeeId = created.id;
    revalidatePath("/modules/employees");
  }

  const employee = await db.employee.findUniqueOrThrow({
    where: { id: employeeId },
    select: { firstName: true, lastName: true, workEmail: true, personalEmail: true, dateOfJoining: true, userId: true, reportingManager: { select: { firstName: true, lastName: true } } },
  });

  let login: Awaited<ReturnType<typeof createLoginForEmployee>> | null = null;
  if (opts.createLogin && !employee.userId) login = await createLoginForEmployee(user, employeeId, opts.loginRole);

  const started = await createOnboarding(user, { employeeId, templateId: opts.templateId, portalLoginCreated: login?.ok === true });
  const credentials = login?.ok ? { tempPassword: login.tempPassword, userName: login.userName, userEmail: login.userEmail } : {};
  refresh();
  if (!started.ok) {
    return {
      error: opts.mode === "new" ? `The employee record was created, but onboarding could not start: ${started.error} Use "Existing employee" in the New joiner wizard to start it.` : started.error,
      ...credentials,
    };
  }

  let welcomeSent = false;
  if (login?.ok && opts.sendWelcome) {
    const body = buildWelcomeBody({
      firstName: employee.firstName,
      joiningDateText: formatCalendarDate(employee.dateOfJoining),
      workEmail: login.userEmail,
      managerName: employee.reportingManager ? fullName(employee.reportingManager) : null,
      portalUrl: process.env.APP_URL?.trim() || "https://team.solidcam.in",
    });
    await notify({ userId: login.userId, type: "onboarding.welcome", title: WELCOME_TITLE, body, linkPath: "/", email: true });
    if (employee.personalEmail) {
      const rendered = renderEmail({ title: WELCOME_TITLE, body, linkPath: "/", appUrl: process.env.APP_URL?.trim() || "http://localhost:3000", recipientName: employee.firstName });
      await sendEmail({ toEmail: employee.personalEmail, subject: rendered.subject, text: rendered.text, html: rendered.html });
    }
    await logAudit({ userId: user.id, action: "onboarding.welcome_sent", entity: "onboarding", entityId: started.id, detail: { toLogin: login.userId, alsoPersonalEmail: Boolean(employee.personalEmail) } });
    welcomeSent = true;
  }

  const warnings: string[] = [];
  if (opts.createLogin && employee.userId) warnings.push("This employee already had a portal login, so no new login was created.");
  if (login && !login.ok) warnings.push(`The portal login was not created: ${login.error}`);
  return {
    ok: true,
    onboardingId: started.id,
    welcomeSent,
    managerFallback: started.managerFellBack,
    message: `Onboarding started for ${fullName(employee)} with ${started.taskCount} tasks.${warnings.length ? ` ${warnings.join(" ")}` : ""}`,
    ...credentials,
  };
}

// ------------------------------------------------------------------ tasks (any signed-in user; the service checks ownership)

export async function updateTaskAction(taskId: string, action: TaskAction, noteInput?: string): Promise<ActionResult> {
  const user = await requireUser();
  const id = idSchema.safeParse(taskId);
  if (!id.success) return { error: "Unknown task." };
  if (action !== "done" && action !== "skip" && action !== "reopen") return { error: "Unknown action." };
  const note = noteSchema.safeParse(noteInput ?? "");
  if (!note.success) return { error: note.error.issues[0]?.message ?? "Check the note." };

  const result = await updateTask(user, id.data, action, note.data ?? null);
  if (!result.ok) return { error: result.error };
  refresh();
  return { ok: true, message: result.readyToComplete ? `${result.message} Every required task is done: HR can now complete the onboarding.` : result.message };
}

// ------------------------------------------------------------------ onboarding

export async function completeOnboardingAction(onboardingId: string): Promise<ActionResult> {
  const user = await guardManage();
  const id = idSchema.safeParse(onboardingId);
  if (!id.success) return { error: "Unknown onboarding." };
  const result = await completeOnboarding(user, id.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { ok: true, message: result.message };
}

export async function cancelOnboardingAction(onboardingId: string, reasonInput: string): Promise<ActionResult> {
  const user = await guardManage();
  const id = idSchema.safeParse(onboardingId);
  if (!id.success) return { error: "Unknown onboarding." };
  const reason = cancelReasonSchema.safeParse(reasonInput);
  if (!reason.success) return { error: reason.error.issues[0]?.message ?? "Give a reason for cancelling." };
  const result = await cancelOnboarding(user, id.data, reason.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { ok: true, message: result.message };
}

export async function reopenOnboardingAction(onboardingId: string): Promise<ActionResult> {
  const user = await guardManage();
  const id = idSchema.safeParse(onboardingId);
  if (!id.success) return { error: "Unknown onboarding." };
  const result = await reopenOnboarding(user, id.data);
  if (!result.ok) return { error: result.error };
  refresh();
  return { ok: true, message: result.message };
}

// ------------------------------------------------------------------ templates

function toResult(result: TemplateResult, message: string): ActionResult {
  if (!result.ok) return { error: result.error, ...(result.fieldErrors ? { fieldErrors: result.fieldErrors } : {}) };
  refresh();
  return { ok: true, message };
}

/** Admin or HR: creates the standard Day-1 checklist (safe to click twice). */
export async function createDefaultTemplateAction(): Promise<ActionResult> {
  const user = await guardManage();
  const { created } = await ensureDefaultTemplate(user.id);
  refresh();
  return { ok: true, message: created ? "The default Day-1 template was created." : "The default Day-1 template already exists." };
}

export async function createTemplateAction(_prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await guardAdmin();
  const result = await createTemplate(user.id, formValues(formData));
  if (!result.ok) return { error: result.error, ...(result.fieldErrors ? { fieldErrors: result.fieldErrors } : {}) };
  refresh();
  redirect(`${BASE}/templates/${result.id}`);
}

export async function updateTemplateAction(templateId: string, _prev: ActionResult, formData: FormData): Promise<ActionResult> {
  const user = await guardAdmin();
  const id = idSchema.safeParse(templateId);
  if (!id.success) return { error: "Unknown template." };
  return toResult(await updateTemplate(user.id, id.data, formValues(formData)), "Template saved.");
}

export async function setTemplateActiveAction(templateId: string, active: boolean): Promise<ActionResult> {
  const user = await guardAdmin();
  const id = idSchema.safeParse(templateId);
  if (!id.success) return { error: "Unknown template." };
  return toResult(await setTemplateActive(user.id, id.data, active), active ? "Template activated." : "Template deactivated.");
}

export async function setDefaultTemplateAction(templateId: string): Promise<ActionResult> {
  const user = await guardAdmin();
  const id = idSchema.safeParse(templateId);
  if (!id.success) return { error: "Unknown template." };
  return toResult(await setDefaultTemplate(user.id, id.data), "This is now the default template.");
}

export async function deleteTemplateAction(templateId: string): Promise<ActionResult> {
  const user = await guardAdmin();
  const id = idSchema.safeParse(templateId);
  if (!id.success) return { error: "Unknown template." };
  const result = await deleteTemplate(user.id, id.data);
  if (!result.ok) return { error: result.error };
  refresh();
  redirect(`${BASE}/templates`);
}

export async function addTemplateItemAction(templateId: string, values: Record<string, string>): Promise<ActionResult> {
  const user = await guardAdmin();
  const id = idSchema.safeParse(templateId);
  if (!id.success) return { error: "Unknown template." };
  return toResult(await addTemplateItem(user.id, id.data, values), "Task added.");
}

export async function updateTemplateItemAction(itemId: string, values: Record<string, string>): Promise<ActionResult> {
  const user = await guardAdmin();
  const id = idSchema.safeParse(itemId);
  if (!id.success) return { error: "Unknown task." };
  return toResult(await updateTemplateItem(user.id, id.data, values), "Task saved.");
}

export async function deleteTemplateItemAction(itemId: string): Promise<ActionResult> {
  const user = await guardAdmin();
  const id = idSchema.safeParse(itemId);
  if (!id.success) return { error: "Unknown task." };
  return toResult(await deleteTemplateItem(user.id, id.data), "Task removed.");
}

export async function moveTemplateItemAction(itemId: string, direction: "up" | "down"): Promise<ActionResult> {
  const user = await guardAdmin();
  const id = idSchema.safeParse(itemId);
  if (!id.success || (direction !== "up" && direction !== "down")) return { error: "Unknown task." };
  return toResult(await moveTemplateItem(user.id, id.data, direction), "Order changed.");
}
