import "server-only";
import { randomUUID } from "node:crypto";
import { logAudit } from "@/lib/audit";
import { FieldEncryptionError } from "@/lib/crypto/field-encryption";
import { db } from "@/lib/db";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/rbac/roles";
import { defaultModuleKeys } from "@/modules/users/modules";
import { prepareNewUser } from "@/modules/users/provision";
import { assignableLoginRoles, checkManagerEligible, fullName, nextEmployeeCode, EMPLOYEE_CODE_PREFIX } from "./rules";
import { buildEmployeeSchema, fieldErrorsOf, isoToDbDate, istToday, providedSensitiveFields, sensitiveSchema, type EmployeeInput, type FieldErrors } from "./schema";
import { encryptSensitive, getKeyring } from "./sensitive";

/**
 * Employee master logic that is shared with other modules (onboarding creates employees and logins through these
 * functions, so the rules are written once). They do NOT check who the caller is: the caller (a server action that has
 * already passed requireModule("employees") or requireModule("onboarding")) must do that. They never redirect or
 * revalidate pages, and they write the same audit rows the Employee master always wrote.
 */

export function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

export const ENCRYPTION_OFF = "Sensitive details cannot be saved or shown because the encryption key is not configured on the server. Ask the administrator to set FIELD_ENCRYPTION_KEY (see .env.example).";

export function keyringOrMessage(): { ok: true; keyring: ReturnType<typeof getKeyring> } | { ok: false; error: string } {
  try {
    return { ok: true, keyring: getKeyring() };
  } catch (error) {
    console.error("[employees] encryption key problem:", error instanceof FieldEncryptionError ? error.message : "unknown");
    return { ok: false, error: ENCRYPTION_OFF };
  }
}

export function scalarData(input: EmployeeInput) {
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
export async function checkOrgReferences(input: EmployeeInput, current?: { departmentId: string; designationId: string; locationId: string }): Promise<FieldErrors> {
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

export async function workEmailTaken(email: string, exceptId?: string): Promise<boolean> {
  const found = await db.employee.findFirst({ where: { workEmail: { equals: email, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { id: true } });
  return found !== null;
}

// ------------------------------------------------------------------ create employee

export type CreateEmployeeResult = { ok: true; id: string; employeeCode: string } | { ok: false; error: string; fieldErrors?: FieldErrors };

const FIX_FIELDS = "Some details need your attention. Check the highlighted fields.";

/** Validates the submitted employee form values and creates the employee (and encrypted sensitive details, if any). */
export async function createEmployeeRecord(actor: { id: string }, values: Record<string, string>): Promise<CreateEmployeeResult> {
  const parsed = buildEmployeeSchema(istToday()).safeParse(values);
  const sensitive = sensitiveSchema.safeParse(values);
  const fieldErrors: FieldErrors = {
    ...(parsed.success ? {} : fieldErrorsOf(parsed.error.issues)),
    ...(sensitive.success ? {} : fieldErrorsOf(sensitive.error.issues)),
  };
  if (Object.keys(fieldErrors).length > 0) return { ok: false, error: FIX_FIELDS, fieldErrors };
  if (!parsed.success || !sensitive.success) return { ok: false, error: "Check the details and try again." };

  const input = parsed.data;
  const provided = providedSensitiveFields(sensitive.data);
  const keyring = provided.length > 0 ? keyringOrMessage() : null;
  if (keyring && !keyring.ok) return { ok: false, error: keyring.error };

  const referenceErrors = await checkOrgReferences(input);
  if (input.reportingManagerId) {
    const manager = await db.employee.findUnique({ where: { id: input.reportingManagerId }, select: { status: true } });
    const problem = checkManagerEligible(manager);
    if (problem) referenceErrors.reportingManagerId = problem;
  }
  if (await workEmailTaken(input.workEmail)) referenceErrors.workEmail = "An employee with this work email already exists.";
  if (Object.keys(referenceErrors).length > 0) return { ok: false, error: FIX_FIELDS, fieldErrors: referenceErrors };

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
            createdById: actor.id,
            ...(keyring?.ok ? { sensitive: { create: { ...encryptSensitive(id, sensitive.data, keyring.keyring), updatedById: actor.id } } } : {}),
          },
          select: { id: true, employeeCode: true },
        });
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      if (await workEmailTaken(input.workEmail)) return { ok: false, error: "An employee with this work email already exists.", fieldErrors: { workEmail: "An employee with this work email already exists." } };
      // Otherwise two people were added at the same moment and picked the same code: try again with the next one.
    }
  }
  if (!created) return { ok: false, error: "The employee could not be saved because several people were adding employees at the same moment. Please try again." };

  await logAudit({
    userId: actor.id,
    action: "employee.created",
    entity: "employee",
    entityId: created.id,
    detail: { employeeCode: created.employeeCode, ...(provided.length ? { sensitiveFields: provided } : {}), ...(input.reportingManagerId ? { reportingManagerSet: true } : {}) },
  });
  return { ok: true, id: created.id, employeeCode: created.employeeCode };
}

// ------------------------------------------------------------------ portal login

export type CreateLoginResult = { ok: true; message: string; userId: string; tempPassword: string; userName: string; userEmail: string } | { ok: false; error: string };

/** Creates a portal login for the employee (work email as login), with the temporary-password flow of User & access management. */
export async function createLoginForEmployee(actor: { id: string; role: Role }, employeeId: string, roleInput: string): Promise<CreateLoginResult> {
  const allowed = assignableLoginRoles(actor.role);
  const role = (ROLES as readonly string[]).includes(roleInput) ? (roleInput as Role) : null;
  if (!role) return { ok: false, error: "Choose a role." };
  if (!allowed.includes(role)) return { ok: false, error: `You can only create ${allowed.map((r) => ROLE_LABELS[r]).join(" or ")} logins.` };

  const employee = await db.employee.findUnique({ where: { id: employeeId }, select: { id: true, employeeCode: true, firstName: true, lastName: true, workEmail: true, status: true, userId: true } });
  if (!employee) return { ok: false, error: "This employee no longer exists." };
  if (employee.userId) return { ok: false, error: "This employee already has a portal login." };
  if (employee.status === "EXITED") return { ok: false, error: "A portal login cannot be created for an employee who has exited." };

  const name = fullName(employee);
  const { data, tempPassword } = await prepareNewUser({ name, email: employee.workEmail.toLowerCase(), role });
  const modules = defaultModuleKeys(role);
  try {
    const created = await db.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: { ...data, moduleAccessRestricted: true, moduleAccess: { create: modules.map((moduleKey) => ({ moduleKey })) } },
        select: { id: true, email: true, role: true },
      });
      const linked = await tx.employee.updateMany({ where: { id: employee.id, userId: null }, data: { userId: newUser.id } });
      if (linked.count !== 1) throw new Error("ALREADY_LINKED");
      return newUser;
    });
    await logAudit({ userId: actor.id, action: "user.created", entity: "user", entityId: created.id, detail: { email: created.email, role: created.role, via: "employee_master" } });
    await logAudit({ userId: actor.id, action: "employee.login_created", entity: "employee", entityId: employee.id, detail: { employeeCode: employee.employeeCode, createdUserId: created.id, role: created.role } });
    return { ok: true, message: `A portal login was created for ${name}.`, userId: created.id, tempPassword, userName: name, userEmail: created.email };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: "A portal account with this email already exists. Use \"Link existing login\" to connect it to this employee." };
    if (error instanceof Error && error.message === "ALREADY_LINKED") return { ok: false, error: "This employee already has a portal login." };
    throw error;
  }
}
