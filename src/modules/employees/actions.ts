"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireModule } from "@/lib/auth/dal";
import { logAudit, logAuditStrict } from "@/lib/audit";
import { FieldEncryptionError } from "@/lib/crypto/field-encryption";
import { db } from "@/lib/db";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/rbac/roles";
import { notify } from "@/modules/notifications/service";
import { prepareNewUser } from "@/modules/users/provision";
import { checkUserChange } from "@/modules/users/rules";
import { loadManagerMap } from "./queries";
import {
  assignableLoginRoles,
  canManageEmployees,
  changedFieldNames,
  checkManagerEligible,
  checkStatusChange,
  findManagerProblem,
  fullName,
  nextEmployeeCode,
  EMPLOYEE_CODE_PREFIX,
} from "./rules";
import {
  BANK_IFSC_REQUIRED,
  EMPLOYEE_FIELDS,
  buildEmployeeSchema,
  dbDateToIso,
  fieldErrorsOf,
  formValues,
  idSchema,
  isoToDbDate,
  istToday,
  providedSensitiveFields,
  sensitiveBaseSchema,
  sensitiveSchema,
  statusChangeSchema,
  type EmployeeInput,
  type FieldErrors,
} from "./schema";
import { encryptSensitive, getKeyring, readSensitiveValue, storedFields } from "./sensitive";
import { SENSITIVE_LABELS, isSensitiveField, type SensitiveField } from "./sensitive-fields";

/**
 * Employee master actions. EVERY action starts with guard(): requireModule("employees") lets only Admin and HR through
 * (the registry decides), and canManageEmployees double-checks it. Input is validated with zod on the server, every
 * change is written to the audit trail with the NAMES of the changed fields only, and sensitive values are never
 * logged, returned or put in a notification.
 */

export interface EmployeeActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
  fieldErrors?: FieldErrors;
  /** Shown once; only a hash is stored. */
  tempPassword?: string;
  userName?: string;
  userEmail?: string;
  /** For the "Reveal" action: the plain value of the one field that was asked for. */
  value?: string;
}

const PAGE = "/modules/employees";

async function guard() {
  const user = await requireModule("employees");
  if (!canManageEmployees(user.role)) throw new Error("Not allowed.");
  return user;
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

function refresh(employeeId?: string) {
  revalidatePath(PAGE);
  if (employeeId) revalidatePath(`${PAGE}/${employeeId}`);
}

const ENCRYPTION_OFF = "Sensitive details cannot be saved or shown because the encryption key is not configured on the server. Ask the administrator to set FIELD_ENCRYPTION_KEY (see .env.example).";

function keyringOrMessage(): { ok: true; keyring: ReturnType<typeof getKeyring> } | { ok: false; error: string } {
  try {
    return { ok: true, keyring: getKeyring() };
  } catch (error) {
    console.error("[employees] encryption key problem:", error instanceof FieldEncryptionError ? error.message : "unknown");
    return { ok: false, error: ENCRYPTION_OFF };
  }
}

function scalarData(input: EmployeeInput) {
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    workEmail: input.workEmail,
    personalEmail: input.personalEmail ?? null,
    phone: input.phone ?? null,
    dateOfBirth: input.dateOfBirth ? isoToDbDate(input.dateOfBirth) : null,
    gender: input.gender ?? null,
    dateOfJoining: isoToDbDate(input.dateOfJoining),
    employmentType: input.employmentType,
    workMode: input.workMode ?? null,
    departmentId: input.departmentId,
    designationId: input.designationId,
    locationId: input.locationId,
    emergencyContactName: input.emergencyContactName ?? null,
    emergencyContactPhone: input.emergencyContactPhone ?? null,
    address: input.address ?? null,
  };
}

/** The org-master choices must exist and be active (an inactive value is fine when the employee already has it). */
async function checkOrgReferences(input: EmployeeInput, current?: { departmentId: string; designationId: string; locationId: string }): Promise<FieldErrors> {
  const errors: FieldErrors = {};
  const [department, designation, location] = await Promise.all([
    db.department.findUnique({ where: { id: input.departmentId }, select: { isActive: true } }),
    db.designation.findUnique({ where: { id: input.designationId }, select: { isActive: true } }),
    db.location.findUnique({ where: { id: input.locationId }, select: { isActive: true } }),
  ]);
  if (!department || (!department.isActive && current?.departmentId !== input.departmentId)) errors.departmentId = "Choose an active department.";
  if (!designation || (!designation.isActive && current?.designationId !== input.designationId)) errors.designationId = "Choose an active designation.";
  if (!location || (!location.isActive && current?.locationId !== input.locationId)) errors.locationId = "Choose an active location.";
  return errors;
}

async function workEmailTaken(email: string, exceptId?: string): Promise<boolean> {
  const found = await db.employee.findFirst({ where: { workEmail: { equals: email, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } });
  return found !== null;
}

// ------------------------------------------------------------------ create

export async function createEmployeeAction(_prev: EmployeeActionResult, formData: FormData): Promise<EmployeeActionResult> {
  const user = await guard();
  const values = formValues(formData);

  const parsed = buildEmployeeSchema(istToday()).safeParse(values);
  const sensitive = sensitiveSchema.safeParse(values);
  const fieldErrors: FieldErrors = {
    ...(parsed.success ? {} : fieldErrorsOf(parsed.error.issues)),
    ...(sensitive.success ? {} : fieldErrorsOf(sensitive.error.issues)),
  };
  if (Object.keys(fieldErrors).length > 0) return { error: "Some details need your attention. Check the highlighted fields.", fieldErrors };
  if (!parsed.success || !sensitive.success) return { error: "Check the details and try again." };

  const input = parsed.data;
  const provided = providedSensitiveFields(sensitive.data);
  const keyring = provided.length > 0 ? keyringOrMessage() : null;
  if (keyring && !keyring.ok) return { error: keyring.error };

  const referenceErrors = await checkOrgReferences(input);
  if (input.reportingManagerId) {
    const manager = await db.employee.findUnique({ where: { id: input.reportingManagerId }, select: { status: true } });
    const problem = checkManagerEligible(manager);
    if (problem) referenceErrors.reportingManagerId = problem;
  }
  if (await workEmailTaken(input.workEmail)) referenceErrors.workEmail = "An employee with this work email already exists.";
  if (Object.keys(referenceErrors).length > 0) return { error: "Some details need your attention. Check the highlighted fields.", fieldErrors: referenceErrors };

  const id = randomUUID();
  let created: { id: string; employeeCode: string } | null = null;
  for (let attempt = 0; attempt < 4 && !created; attempt++) {
    try {
      created = await db.$transaction(async (tx) => {
        const codes = await tx.employee.findMany({ where: { employeeCode: { startsWith: EMPLOYEE_CODE_PREFIX } }, select: { employeeCode: true } });
        return tx.employee.create({
          data: {
            id,
            employeeCode: nextEmployeeCode(codes.map((c) => c.employeeCode)),
            ...scalarData(input),
            reportingManagerId: input.reportingManagerId ?? null,
            createdById: user.id,
            ...(keyring?.ok ? { sensitive: { create: { ...encryptSensitive(id, sensitive.data, keyring.keyring), updatedById: user.id } } } : {}),
          },
          select: { id: true, employeeCode: true },
        });
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      if (await workEmailTaken(input.workEmail)) return { error: "An employee with this work email already exists.", fieldErrors: { workEmail: "An employee with this work email already exists." } };
      // Otherwise two people were added at the same moment and picked the same code: try again with the next one.
    }
  }
  if (!created) return { error: "The employee could not be saved because several people were adding employees at the same moment. Please try again." };

  await logAudit({
    userId: user.id,
    action: "employee.created",
    entity: "employee",
    entityId: created.id,
    detail: { employeeCode: created.employeeCode, ...(provided.length ? { sensitiveFields: provided } : {}), ...(input.reportingManagerId ? { reportingManagerSet: true } : {}) },
  });
  refresh();
  redirect(`${PAGE}/${created.id}?created=1`);
}

// ------------------------------------------------------------------ update

export async function updateEmployeeAction(employeeId: string, _prev: EmployeeActionResult, formData: FormData): Promise<EmployeeActionResult> {
  const user = await guard();
  const id = idSchema.safeParse(employeeId);
  if (!id.success) return { error: "Unknown employee." };

  const existing = await db.employee.findUnique({
    where: { id: id.data },
    include: { sensitive: { select: { bankIfscEnc: true, panNumberEnc: true, aadhaarLast4Enc: true, bankAccountNumberEnc: true, bankNameEnc: true, uanNumberEnc: true } } },
  });
  if (!existing) return { error: "This employee no longer exists." };

  const values = formValues(formData);
  const parsed = buildEmployeeSchema(istToday()).safeParse(values);
  const clearSensitive = values.clearSensitive === "true";
  const sensitive = sensitiveBaseSchema.safeParse(clearSensitive ? {} : values);
  const fieldErrors: FieldErrors = {
    ...(parsed.success ? {} : fieldErrorsOf(parsed.error.issues)),
    ...(sensitive.success ? {} : fieldErrorsOf(sensitive.error.issues)),
  };
  if (sensitive.success && sensitive.data.bankAccountNumber && !sensitive.data.bankIfsc && !existing.sensitive?.bankIfscEnc) fieldErrors.bankIfsc = BANK_IFSC_REQUIRED;
  if (Object.keys(fieldErrors).length > 0) return { error: "Some details need your attention. Check the highlighted fields.", fieldErrors };
  if (!parsed.success || !sensitive.success) return { error: "Check the details and try again." };

  const input = parsed.data;
  const provided = providedSensitiveFields(sensitive.data);
  const keyring = provided.length > 0 ? keyringOrMessage() : null;
  if (keyring && !keyring.ok) return { error: keyring.error };

  const referenceErrors = await checkOrgReferences(input, existing);
  if (await workEmailTaken(input.workEmail, existing.id)) referenceErrors.workEmail = "Another employee already has this work email.";
  if (existing.dateOfLeaving && input.dateOfJoining > dbDateToIso(existing.dateOfLeaving)) referenceErrors.dateOfJoining = "The date of joining cannot be after the last working day.";
  if (Object.keys(referenceErrors).length > 0) return { error: "Some details need your attention. Check the highlighted fields.", fieldErrors: referenceErrors };

  // The reporting manager is changed from the "Reporting line" tab (with loop checks), never from this form.
  const fields = EMPLOYEE_FIELDS.filter((f) => f !== "reportingManagerId");
  const changed = changedFieldNames(existing as unknown as Record<string, unknown>, input as unknown as Record<string, unknown>, fields);

  try {
    await db.$transaction(async (tx) => {
      await tx.employee.update({ where: { id: existing.id }, data: scalarData(input) });
      if (clearSensitive) {
        await tx.employeeSensitive.deleteMany({ where: { employeeId: existing.id } });
      } else if (keyring?.ok) {
        const data = { ...encryptSensitive(existing.id, sensitive.data, keyring.keyring), updatedById: user.id };
        await tx.employeeSensitive.upsert({ where: { employeeId: existing.id }, create: { employeeId: existing.id, ...data }, update: data });
      }
    });
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "Another employee already has this work email.", fieldErrors: { workEmail: "Another employee already has this work email." } };
    throw error;
  }

  if (changed.length > 0) await logAudit({ userId: user.id, action: "employee.updated", entity: "employee", entityId: existing.id, detail: { employeeCode: existing.employeeCode, changed } });
  if (provided.length > 0) await logAudit({ userId: user.id, action: "employee.sensitive_updated", entity: "employee", entityId: existing.id, detail: { employeeCode: existing.employeeCode, fields: provided } });
  if (clearSensitive && existing.sensitive) {
    await logAudit({ userId: user.id, action: "employee.sensitive_cleared", entity: "employee", entityId: existing.id, detail: { employeeCode: existing.employeeCode, fields: storedFields(existing.sensitive) } });
  }

  refresh(existing.id);
  redirect(`${PAGE}/${existing.id}?saved=1`);
}

// ------------------------------------------------------------------ status

export async function changeEmployeeStatusAction(employeeId: string, input: { status: string; dateOfLeaving?: string; deactivateLogin?: boolean }): Promise<EmployeeActionResult> {
  const user = await guard();
  const id = idSchema.safeParse(employeeId);
  const parsed = statusChangeSchema.safeParse(input);
  if (!id.success) return { error: "Unknown employee." };
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const employee = await db.employee.findUnique({
    where: { id: id.data },
    select: { id: true, employeeCode: true, firstName: true, lastName: true, status: true, dateOfJoining: true, userId: true, user: { select: { id: true, name: true, email: true, role: true, status: true } } },
  });
  if (!employee) return { error: "This employee no longer exists." };

  const directReportCount = await db.employee.count({ where: { reportingManagerId: employee.id, status: { not: "EXITED" } } });
  const check = checkStatusChange({
    from: employee.status,
    to: parsed.data.status,
    dateOfJoining: dbDateToIso(employee.dateOfJoining),
    dateOfLeaving: parsed.data.dateOfLeaving,
    today: istToday(),
    directReportCount,
  });
  if (!check.ok) return { error: check.error };

  const updated = await db.employee.updateMany({
    where: { id: employee.id, status: employee.status },
    data: { status: parsed.data.status, dateOfLeaving: check.dateOfLeaving ? isoToDbDate(check.dateOfLeaving) : null },
  });
  if (updated.count !== 1) return { error: "Someone else has just changed this employee. Reload the page and try again." };

  await logAudit({
    userId: user.id,
    action: "employee.status_changed",
    entity: "employee",
    entityId: employee.id,
    detail: { employeeCode: employee.employeeCode, from: employee.status, to: parsed.data.status, ...(check.dateOfLeaving ? { dateOfLeaving: check.dateOfLeaving } : {}) },
  });

  const name = fullName(employee);
  let message = `${name} is now ${parsed.data.status === "ON_NOTICE" ? "on notice" : parsed.data.status.toLowerCase()}.`;

  if (parsed.data.status === "EXITED" && employee.user && employee.user.status === "ACTIVE") {
    if (parsed.data.deactivateLogin) {
      const otherActiveAdmins = await db.user.count({ where: { role: "ADMIN", status: "ACTIVE", id: { not: employee.user.id } } });
      const problem = checkUserChange({ actorId: user.id, target: employee.user, change: { type: "status", status: "DEACTIVATED" }, otherActiveAdmins });
      if (problem) {
        message += ` Their portal login was NOT deactivated: ${problem}`;
      } else {
        await db.user.update({ where: { id: employee.user.id }, data: { status: "DEACTIVATED" } });
        await logAudit({ userId: user.id, action: "user.deactivated", entity: "user", entityId: employee.user.id, detail: { email: employee.user.email, from: "ACTIVE", to: "DEACTIVATED", reason: "employee_exited" } });
        message += " Their portal login was deactivated.";
      }
    } else {
      message += " Their portal login is still active: deactivate it in User & access management if they should not sign in any more.";
    }
  } else if (parsed.data.status === "ACTIVE" && employee.user && employee.user.status !== "ACTIVE") {
    message += " Their portal login is not active: reactivate it in User & access management if they need to sign in.";
  }

  refresh(employee.id);
  return { ok: true, message };
}

// ------------------------------------------------------------------ reporting manager

export async function setReportingManagerAction(employeeId: string, managerId: string | null): Promise<EmployeeActionResult> {
  const user = await guard();
  const id = idSchema.safeParse(employeeId);
  if (!id.success) return { error: "Unknown employee." };
  const wanted = managerId ? idSchema.safeParse(managerId) : null;
  if (wanted && !wanted.success) return { error: "Choose a valid reporting manager." };

  const employee = await db.employee.findUnique({
    where: { id: id.data },
    select: { id: true, employeeCode: true, firstName: true, lastName: true, userId: true, reportingManager: { select: { id: true, employeeCode: true } } },
  });
  if (!employee) return { error: "This employee no longer exists." };
  const newManagerId = wanted?.success ? wanted.data : null;
  if ((employee.reportingManager?.id ?? null) === newManagerId) return { error: newManagerId ? "This person is already the reporting manager." : "This employee has no reporting manager to remove." };

  let manager: { id: string; employeeCode: string; firstName: string; lastName: string; userId: string | null } | null = null;
  if (newManagerId) {
    const found = await db.employee.findUnique({ where: { id: newManagerId }, select: { id: true, employeeCode: true, firstName: true, lastName: true, userId: true, status: true } });
    const eligible = checkManagerEligible(found);
    if (eligible) return { error: eligible };
    manager = found;
    const problem = findManagerProblem({ employeeId: employee.id, managerId: newManagerId, managerOf: await loadManagerMap() });
    if (problem) return { error: problem };
  }

  await db.employee.update({ where: { id: employee.id }, data: { reportingManagerId: newManagerId } });
  await logAudit({
    userId: user.id,
    action: "employee.manager_changed",
    entity: "employee",
    entityId: employee.id,
    detail: { employeeCode: employee.employeeCode, from: employee.reportingManager?.employeeCode ?? null, to: manager?.employeeCode ?? null },
  });

  const name = fullName(employee);
  if (manager?.userId) {
    await notify({ userId: manager.userId, type: "employee.reports_to_you", title: `${name} now reports to you`, body: `${name} has been assigned to you as a direct report. Their leave and other requests will come to you for approval.` });
  }
  if (employee.userId) {
    await notify({
      userId: employee.userId,
      type: "employee.manager_changed",
      title: manager ? `Your reporting manager is now ${fullName(manager)}` : "You no longer have a reporting manager",
      body: manager ? `${fullName(manager)} will approve your leave and other requests, followed by HR.` : "Your requests will go to HR for approval.",
    });
  }

  refresh(employee.id);
  if (manager) refresh(manager.id);
  return { ok: true, message: manager ? `${name} now reports to ${fullName(manager)}.` : `${name} no longer has a reporting manager.` };
}

// ------------------------------------------------------------------ portal login

export async function linkPortalUserAction(employeeId: string, userId: string): Promise<EmployeeActionResult> {
  const actor = await guard();
  const id = idSchema.safeParse(employeeId);
  const uid = idSchema.safeParse(userId);
  if (!id.success) return { error: "Unknown employee." };
  if (!uid.success) return { error: "Choose a portal login to link." };

  const [employee, target] = await Promise.all([
    db.employee.findUnique({ where: { id: id.data }, select: { id: true, employeeCode: true, userId: true, firstName: true, lastName: true } }),
    db.user.findUnique({ where: { id: uid.data }, select: { id: true, name: true, email: true, status: true, employee: { select: { id: true } } } }),
  ]);
  if (!employee) return { error: "This employee no longer exists." };
  if (employee.userId) return { error: "This employee already has a portal login. Unlink it first to choose another." };
  if (!target) return { error: "This portal login no longer exists." };
  if (target.status !== "ACTIVE") return { error: "Only an active portal login can be linked." };
  if (target.employee) return { error: "This portal login already belongs to another employee." };

  try {
    await db.employee.update({ where: { id: employee.id }, data: { userId: target.id } });
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "This portal login already belongs to another employee." };
    throw error;
  }
  await logAudit({ userId: actor.id, action: "employee.user_linked", entity: "employee", entityId: employee.id, detail: { employeeCode: employee.employeeCode, linkedUserId: target.id } });
  refresh(employee.id);
  return { ok: true, message: `${fullName(employee)} is now linked to the login ${target.email}.` };
}

export async function unlinkPortalUserAction(employeeId: string): Promise<EmployeeActionResult> {
  const actor = await guard();
  const id = idSchema.safeParse(employeeId);
  if (!id.success) return { error: "Unknown employee." };
  const employee = await db.employee.findUnique({ where: { id: id.data }, select: { id: true, employeeCode: true, userId: true, firstName: true, lastName: true } });
  if (!employee) return { error: "This employee no longer exists." };
  if (!employee.userId) return { error: "This employee has no portal login linked." };

  await db.employee.update({ where: { id: employee.id }, data: { userId: null } });
  await logAudit({ userId: actor.id, action: "employee.user_unlinked", entity: "employee", entityId: employee.id, detail: { employeeCode: employee.employeeCode, unlinkedUserId: employee.userId } });
  refresh(employee.id);
  return { ok: true, message: `${fullName(employee)} is no longer linked to a portal login. The login itself still exists in User & access management.` };
}

/** Creates a portal login for the employee, with the same temporary-password flow as User & access management. */
export async function createPortalLoginAction(employeeId: string, roleInput: string): Promise<EmployeeActionResult> {
  const actor = await guard();
  const id = idSchema.safeParse(employeeId);
  if (!id.success) return { error: "Unknown employee." };

  const allowed = assignableLoginRoles(actor.role);
  const role = (ROLES as readonly string[]).includes(roleInput) ? (roleInput as Role) : null;
  if (!role) return { error: "Choose a role." };
  if (!allowed.includes(role)) return { error: `You can only create ${allowed.map((r) => ROLE_LABELS[r]).join(" or ")} logins.` };

  const employee = await db.employee.findUnique({ where: { id: id.data }, select: { id: true, employeeCode: true, firstName: true, lastName: true, workEmail: true, status: true, userId: true } });
  if (!employee) return { error: "This employee no longer exists." };
  if (employee.userId) return { error: "This employee already has a portal login." };
  if (employee.status === "EXITED") return { error: "A portal login cannot be created for an employee who has exited." };

  const name = fullName(employee);
  const { data, tempPassword } = await prepareNewUser({ name, email: employee.workEmail.toLowerCase(), role });
  try {
    const created = await db.$transaction(async (tx) => {
      const newUser = await tx.user.create({ data, select: { id: true, email: true, role: true } });
      const linked = await tx.employee.updateMany({ where: { id: employee.id, userId: null }, data: { userId: newUser.id } });
      if (linked.count !== 1) throw new Error("ALREADY_LINKED");
      return newUser;
    });
    await logAudit({ userId: actor.id, action: "user.created", entity: "user", entityId: created.id, detail: { email: created.email, role: created.role, via: "employee_master" } });
    await logAudit({ userId: actor.id, action: "employee.login_created", entity: "employee", entityId: employee.id, detail: { employeeCode: employee.employeeCode, createdUserId: created.id, role: created.role } });
    refresh(employee.id);
    return { ok: true, message: `A portal login was created for ${name}.`, tempPassword, userName: name, userEmail: created.email };
  } catch (error) {
    if (isUniqueViolation(error)) return { error: "A portal account with this email already exists. Use \"Link existing login\" to connect it to this employee." };
    if (error instanceof Error && error.message === "ALREADY_LINKED") return { error: "This employee already has a portal login." };
    throw error;
  }
}

// ------------------------------------------------------------------ sensitive details

/**
 * Shows ONE sensitive value. The audit row (who, which employee, which field - never the value) is written FIRST
 * and the value is only returned when that succeeded.
 */
export async function revealSensitiveFieldAction(employeeId: string, field: string): Promise<EmployeeActionResult> {
  const user = await guard();
  const id = idSchema.safeParse(employeeId);
  if (!id.success) return { error: "Unknown employee." };
  if (!isSensitiveField(field)) return { error: "Unknown field." };

  const employee = await db.employee.findUnique({ where: { id: id.data }, select: { id: true, employeeCode: true } });
  if (!employee) return { error: "This employee no longer exists." };
  const keyring = keyringOrMessage();
  if (!keyring.ok) return { error: keyring.error };

  try {
    await logAuditStrict({ userId: user.id, action: "employee.sensitive_viewed", entity: "employee", entityId: employee.id, detail: { employeeCode: employee.employeeCode, field } });
  } catch (error) {
    console.error("[employees] could not record the reveal, value not shown:", error instanceof Error ? error.message : "unknown");
    return { error: "The view could not be recorded in the audit trail, so the value was not shown. Please try again." };
  }

  let value: string | null;
  try {
    value = await readSensitiveValue(employee.id, field as SensitiveField);
  } catch (error) {
    return { error: error instanceof FieldEncryptionError ? error.message : "The value could not be read." };
  }
  if (value === null) return { error: `No ${SENSITIVE_LABELS[field as SensitiveField].toLowerCase()} is stored.` };
  return { ok: true, value };
}
