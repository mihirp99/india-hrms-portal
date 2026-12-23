import "dotenv/config";
import { randomUUID } from "node:crypto";
import { hashPassword } from "../src/lib/auth/password";
import { generateTempPassword } from "../src/lib/auth/password-policy";
import { createPrismaClient } from "../src/lib/db-client";
import { ROLES, type Role } from "../src/lib/rbac/roles";
import { EMPLOYEE_CODE_PREFIX, nextEmployeeCode } from "../src/modules/employees/rules";
import { defaultModuleKeys } from "../src/modules/users/modules";

/**
 * Creates a real portal login that is already linked to an employee record, so Attendance
 * and Leave work without the "not linked to an employee" warning.
 *
 *   npm run user:create-linked -- --email jane@solidcam.com --name "Jane Doe" --role HR
 *   npm run user:create-linked -- --email john@solidcam.com --name "John Doe" --role STAFF --manager-email jane@solidcam.com
 *
 * Prints a one-time temporary password; the person must choose their own at first sign-in.
 * Idempotent for org masters (department / designation / location). Refuses if the email
 * already exists unless --reset is passed (new temp password + re-link / refresh employee).
 */
function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function ensureOrgMasters(db: ReturnType<typeof createPrismaClient>) {
  const department =
    (await db.department.findFirst({ where: { isActive: true }, orderBy: { name: "asc" } })) ??
    (await db.department.create({ data: { name: "Human Resources", code: "HR" } }));

  const designationHr =
    (await db.designation.findFirst({ where: { code: "HRM", isActive: true } })) ??
    (await db.designation.findFirst({ where: { isActive: true }, orderBy: { name: "asc" } })) ??
    (await db.designation.create({ data: { name: "HR Manager", code: "HRM" } }));

  const designationStaff =
    (await db.designation.findFirst({ where: { code: "STF", isActive: true } })) ??
    (await db.designation.create({ data: { name: "Staff", code: "STF" } }));

  const location =
    (await db.location.findFirst({ where: { isActive: true }, orderBy: { name: "asc" } })) ??
    (await db.location.create({ data: { name: "India Office", address: "India" } }));

  return { department, designationHr, designationStaff, location };
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  const name = arg("name")?.trim();
  const roleRaw = (arg("role") ?? "STAFF").trim().toUpperCase();
  const managerEmail = arg("manager-email")?.trim().toLowerCase();
  const reset = process.argv.includes("--reset");

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Give a valid work email: --email jane@solidcam.com');
  }
  if (email.endsWith("@hrms.test")) {
    throw new Error("Use a real work email, not an @hrms.test test account.");
  }
  if (!name || name.split(/\s+/).length < 2) {
    throw new Error('Give a full name with first and last: --name "Jane Doe"');
  }
  if (!(ROLES as readonly string[]).includes(roleRaw)) {
    throw new Error(`Role must be one of: ${ROLES.join(", ")}`);
  }
  const role = roleRaw as Role;
  if (role === "ADMIN" || role === "FINANCE") {
    // Admin/Finance can exist without punching; this script is for people who need an employee link.
    // Still allowed if requested, but warn via message after create.
  }

  const [firstName, ...rest] = name.split(/\s+/);
  const lastName = rest.join(" ");

  const db = createPrismaClient();
  try {
    const existing = await db.user.findUnique({ where: { email }, select: { id: true, role: true } });
    if (existing && !reset) {
      throw new Error(`${email} already exists. Pass --reset to set a new temporary password and ensure the employee link.`);
    }

    const { department, designationHr, designationStaff, location } = await ensureOrgMasters(db);
    const designation = role === "HR" ? designationHr : designationStaff;

    let reportingManagerId: string | null = null;
    if (managerEmail) {
      const managerEmp = await db.employee.findFirst({
        where: { workEmail: { equals: managerEmail, mode: "insensitive" }, status: { in: ["ACTIVE", "ON_NOTICE"] } },
        select: { id: true },
      });
      if (!managerEmp) throw new Error(`No active employee found for manager email ${managerEmail}. Create that person first.`);
      reportingManagerId = managerEmp.id;
    }

    const actor =
      (await db.user.findFirst({ where: { role: "ADMIN", status: "ACTIVE" }, orderBy: { createdAt: "asc" }, select: { id: true } })) ??
      null;

    const tempPassword = generateTempPassword();
    const passwordHash = await hashPassword(tempPassword);
    const joinDate = new Date();
    joinDate.setUTCHours(0, 0, 0, 0);

    const result = await db.$transaction(async (tx) => {
      const user = existing
        ? await tx.user.update({
            where: { email },
            data: {
              name,
              role,
              passwordHash,
              mustChangePassword: true,
              status: "ACTIVE",
              failedLoginCount: 0,
              lockedUntil: null,
            },
            select: { id: true, email: true, name: true, role: true },
          })
        : await tx.user.create({
            data: {
              email,
              name,
              role,
              passwordHash,
              mustChangePassword: true,
              moduleAccessRestricted: true,
              moduleAccess: { create: defaultModuleKeys(role).map((moduleKey) => ({ moduleKey })) },
            },
            select: { id: true, email: true, name: true, role: true },
          });
      if (existing) {
        const modules = defaultModuleKeys(role);
        await tx.user.update({ where: { id: user.id }, data: { moduleAccessRestricted: true } });
        await tx.userModuleAccess.deleteMany({ where: { userId: user.id } });
        await tx.userModuleAccess.createMany({ data: modules.map((moduleKey) => ({ userId: user.id, moduleKey })) });
      }

      const linked = await tx.employee.findFirst({ where: { userId: user.id }, select: { id: true, employeeCode: true } });
      const byEmail = await tx.employee.findFirst({
        where: { workEmail: { equals: email, mode: "insensitive" } },
        select: { id: true, employeeCode: true, userId: true },
      });

      let employee = linked;
      if (!employee && byEmail) {
        if (byEmail.userId && byEmail.userId !== user.id) {
          throw new Error(`Employee ${byEmail.employeeCode} is already linked to another login.`);
        }
        employee = await tx.employee.update({
          where: { id: byEmail.id },
          data: {
            userId: user.id,
            firstName,
            lastName,
            status: "ACTIVE",
            departmentId: department.id,
            designationId: designation.id,
            locationId: location.id,
            ...(reportingManagerId ? { reportingManagerId } : {}),
          },
          select: { id: true, employeeCode: true },
        });
      }

      if (!employee) {
        const codes = await tx.employee.findMany({
          where: { employeeCode: { startsWith: EMPLOYEE_CODE_PREFIX } },
          select: { employeeCode: true },
        });
        employee = await tx.employee.create({
          data: {
            id: randomUUID(),
            employeeCode: nextEmployeeCode(codes.map((c) => c.employeeCode)),
            userId: user.id,
            firstName,
            lastName,
            workEmail: email,
            dateOfJoining: joinDate,
            employmentType: "FULL_TIME",
            status: "ACTIVE",
            workMode: "OFFICE",
            departmentId: department.id,
            designationId: designation.id,
            locationId: location.id,
            reportingManagerId,
            createdById: actor?.id ?? user.id,
          },
          select: { id: true, employeeCode: true },
        });
      } else if (linked) {
        employee = await tx.employee.update({
          where: { id: linked.id },
          data: {
            firstName,
            lastName,
            status: "ACTIVE",
            departmentId: department.id,
            designationId: designation.id,
            locationId: location.id,
            ...(reportingManagerId ? { reportingManagerId } : {}),
          },
          select: { id: true, employeeCode: true },
        });
      }

      await tx.employeeAttendanceProfile.upsert({
        where: { employeeId: employee.id },
        create: { employeeId: employee.id, scheduleKind: "STANDARD" },
        update: {},
      });

      await tx.auditLog.create({
        data: {
          userId: actor?.id ?? user.id,
          action: existing ? "user.linked_employee_reset" : "user.linked_employee_bootstrapped",
          entity: "user",
          entityId: user.id,
          detail: { email, role, employeeCode: employee.employeeCode, via: "create-linked-employee-user" },
        },
      });

      return { user, employee };
    });

    console.log(`\n${existing ? "Updated" : "Created"}: ${result.user.name} <${result.user.email}> (${result.user.role})`);
    console.log(`Employee: ${result.employee.employeeCode} (linked for attendance / leave)`);
    console.log(`Temporary password (shown once, share it privately): ${tempPassword}`);
    console.log("They must choose their own password at first sign-in.\n");
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
