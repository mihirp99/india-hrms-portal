import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * Integration test for the Employee master against a REAL database.
 *   npm run test:employees
 * Needs the four test users (npm run db:seed). It refuses to run unless DATABASE_URL points at this computer, because it
 * creates and deletes rows. Everything it creates is tagged "[itest]" and removed at the end. It uses its own random
 * test encryption key, never the key from .env.
 *
 * It covers what unit tests cannot: the database constraints, encryption at rest, and the reporting-manager approver
 * resolver wired into a real approval. (Screens and server actions are covered by the browser walkthrough.)
 */
const TAG = "[itest]";

function assertLocalDatabase() {
  const raw = process.env.DATABASE_URL;
  if (!raw) throw new Error("DATABASE_URL is not set.");
  const host = new URL(raw).hostname;
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
    throw new Error("Refusing to run: DATABASE_URL is not a local database. This test creates and deletes rows.");
  }
}

let passed = 0;
async function step(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ok    ${name}`);
  } catch (error) {
    console.log(`  FAIL  ${name}`);
    throw error;
  }
}

const codeOf = (error: unknown) => (typeof error === "object" && error !== null ? (error as { code?: string }).code : undefined);

async function main() {
  assertLocalDatabase();
  const { generateFieldKey } = await import("../src/lib/crypto/field-encryption");
  process.env.FIELD_ENCRYPTION_KEY = generateFieldKey();
  delete process.env.FIELD_ENCRYPTION_KEY_PREVIOUS;

  const { db } = await import("../src/lib/db");
  const approvals = await import("../src/modules/approvals/service");
  const { resolveApprovers } = await import("../src/modules/approvals/resolver");
  const { findReportingManager } = await import("../src/modules/employees/reporting");
  const { encryptSensitive, getKeyring, readSensitiveValue, readSensitiveView, storedFields } = await import("../src/modules/employees/sensitive");
  const { listEmployees, buildEmployeeWhere, isDirectReportOf, reportingManagerIdFor } = await import("../src/modules/employees/queries");
  const { parseEmployeeFilters } = await import("../src/modules/employees/filters");

  const hr = await db.user.findUniqueOrThrow({ where: { email: "hr@hrms.test" } });
  const run = randomUUID().slice(0, 8);
  const created = { users: [] as string[], employees: [] as string[] };

  const dept = await db.department.create({ data: { name: `${TAG} Dept ${run}`, code: `T${run.slice(0, 5).toUpperCase()}` } });
  const desig = await db.designation.create({ data: { name: `${TAG} Desig ${run}`, code: `D${run.slice(0, 5).toUpperCase()}` } });
  const loc = await db.location.create({ data: { name: `${TAG} Loc ${run}` } });

  const makeUser = async (label: string) => {
    const u = await db.user.create({ data: { email: `itest-${label}-${run}@hrms.test`, name: `${TAG} ${label}`, passwordHash: "x", role: "STAFF" } });
    created.users.push(u.id);
    return u;
  };
  let seq = 0;
  const makeEmployee = async (label: string, over: Record<string, unknown> = {}) => {
    seq++;
    const e = await db.employee.create({
      data: {
        employeeCode: `ITEST-${run}-${seq}`,
        firstName: label,
        lastName: TAG,
        workEmail: `itest-emp-${label.toLowerCase()}-${run}@example.test`,
        dateOfJoining: new Date("2024-04-01T00:00:00Z"),
        employmentType: "FULL_TIME",
        departmentId: dept.id,
        designationId: desig.id,
        locationId: loc.id,
        ...over,
      },
    });
    created.employees.push(e.id);
    return e;
  };

  try {
    const mgrUser = await makeUser("manager");
    const reqUser = await makeUser("requester");
    const manager = await makeEmployee("Manager", { userId: mgrUser.id });
    const requester = await makeEmployee("Requester", { userId: reqUser.id, reportingManagerId: manager.id });

    await step("database constraints: unique work email, unique employee code, one employee per portal user", async () => {
      await assert.rejects(makeEmployee("Dup", { workEmail: manager.workEmail }), (e) => codeOf(e) === "P2002");
      await assert.rejects(makeEmployee("Dup2", { employeeCode: manager.employeeCode }), (e) => codeOf(e) === "P2002");
      await assert.rejects(makeEmployee("Dup3", { userId: mgrUser.id }), (e) => codeOf(e) === "P2002");
    });

    await step("org masters cannot be deleted while an employee uses them (foreign keys restrict)", async () => {
      for (const del of [() => db.department.delete({ where: { id: dept.id } }), () => db.designation.delete({ where: { id: desig.id } }), () => db.location.delete({ where: { id: loc.id } })]) {
        await assert.rejects(del(), (e) => codeOf(e) === "P2003");
      }
      await assert.rejects(db.department.create({ data: { name: dept.name, code: "OTHER1" } }), (e) => codeOf(e) === "P2002");
      await assert.rejects(db.department.create({ data: { name: "Another", code: dept.code } }), (e) => codeOf(e) === "P2002");
    });

    await step("sensitive details are encrypted at rest, masked in views, and revealed per field", async () => {
      const keyring = getKeyring();
      const values = { panNumber: "ABCDE1234F", aadhaarLast4: "4321", uanNumber: "100200300400" };
      await db.employeeSensitive.create({ data: { employeeId: manager.id, ...encryptSensitive(manager.id, values, keyring) } });
      const raw = await db.employeeSensitive.findUniqueOrThrow({ where: { employeeId: manager.id } });
      const dump = JSON.stringify(raw);
      for (const plain of Object.values(values)) assert.ok(!dump.includes(plain), `plaintext "${plain}" found in the database row`);
      assert.deepEqual(storedFields(raw).length, 3);

      const view = await readSensitiveView(manager.id);
      assert.equal(view.state, "ok");
      if (view.state === "ok") {
        assert.equal(view.masks.panNumber, "XXXXXX234F");
        assert.equal(view.masks.aadhaarLast4, "XXXX XXXX 4321");
        assert.ok(!JSON.stringify(view).includes("ABCDE1234F"));
      }
      assert.equal(await readSensitiveValue(manager.id, "panNumber"), "ABCDE1234F");
      assert.equal(await readSensitiveValue(manager.id, "uanNumber"), "100200300400");
      assert.equal((await readSensitiveView(requester.id)).state, "none");
    });

    await step("a value copied to another employee or field fails verification instead of being shown", async () => {
      const keyring = getKeyring();
      const stolen = encryptSensitive(manager.id, { panNumber: "ABCDE1234F" }, keyring).panNumberEnc;
      await db.employeeSensitive.create({ data: { employeeId: requester.id, panNumberEnc: stolen } });
      const view = await readSensitiveView(requester.id);
      assert.equal(view.state, "unavailable");
      await assert.rejects(readSensitiveValue(requester.id, "panNumber"), /could not be verified/);
      await db.employeeSensitive.delete({ where: { employeeId: requester.id } });
    });

    await step("without a key the screens report it clearly instead of crashing", async () => {
      const saved = process.env.FIELD_ENCRYPTION_KEY;
      delete process.env.FIELD_ENCRYPTION_KEY;
      try {
        const view = await readSensitiveView(manager.id);
        assert.equal(view.state, "unavailable");
        if (view.state === "unavailable") assert.match(view.message, /FIELD_ENCRYPTION_KEY is not set/);
        assert.equal((await readSensitiveView(requester.id)).state, "none", "nothing stored: nothing to decrypt, no error");
      } finally {
        process.env.FIELD_ENCRYPTION_KEY = saved;
      }
    });

    await step("list search finds people by name parts, code, email and filters by manager", async () => {
      const base = parseEmployeeFilters({});
      const byName = await listEmployees({ ...base, q: "requester [itest]" });
      assert.ok(byName.rows.some((r) => r.id === requester.id));
      const byCode = await listEmployees({ ...base, q: requester.employeeCode.toLowerCase() });
      assert.deepEqual(byCode.rows.map((r) => r.id), [requester.id]);
      const reports = await listEmployees({ ...base, managerId: manager.id });
      assert.deepEqual(reports.rows.map((r) => r.id), [requester.id]);
      const none = await listEmployees({ ...base, q: "zzz-no-such-person", departmentId: dept.id });
      assert.equal(none.total, 0);
      const hostile = await listEmployees({ ...base, q: "x'; DROP TABLE employees;--" });
      assert.equal(hostile.total, 0, "search text is passed as a parameter, never executed");
      assert.ok(buildEmployeeWhere({ ...base, q: "a b" }).AND, "each word becomes its own condition");
      assert.ok((await db.employee.count()) > 0, "the table is still there");
    });

    await step("resolver: reporting manager first, then HR, for types that opted in", async () => {
      const found = await findReportingManager(reqUser.id);
      assert.equal(found?.employeeId, manager.id);
      assert.equal(found?.userId, mgrUser.id);
      assert.deepEqual(await resolveApprovers("sample", reqUser.id), [{ approverUserId: mgrUser.id }, { approverRole: "HR" }]);
      for (const type of ["leave", "wfh", "regularisation"]) {
        assert.deepEqual(await resolveApprovers(type, reqUser.id), [{ approverUserId: mgrUser.id }, { approverRole: "HR" }], type);
      }
    });

    await step("resolver: types that did not opt in keep the default (HR only)", async () => {
      assert.deepEqual(await resolveApprovers("itest-other-type", reqUser.id), [{ approverRole: "HR" }]);
      assert.deepEqual(await resolveApprovers("expenses", reqUser.id), [{ approverRole: "HR" }]);
    });

    await step("resolver: falls back to HR when there is no employee record, no manager, or the manager cannot approve", async () => {
      const stranger = await makeUser("stranger");
      assert.deepEqual(await resolveApprovers("sample", stranger.id), [{ approverRole: "HR" }], "no employee record");
      assert.equal(await findReportingManager(stranger.id), null);
      assert.deepEqual(await resolveApprovers("sample", mgrUser.id), [{ approverRole: "HR" }], "the manager has no manager of their own");

      await db.user.update({ where: { id: mgrUser.id }, data: { status: "LOCKED" } });
      assert.deepEqual(await resolveApprovers("sample", reqUser.id), [{ approverRole: "HR" }], "manager login not active");
      await db.user.update({ where: { id: mgrUser.id }, data: { status: "ACTIVE" } });

      await db.employee.update({ where: { id: manager.id }, data: { userId: null } });
      assert.deepEqual(await resolveApprovers("sample", reqUser.id), [{ approverRole: "HR" }], "manager has no login");
      await db.employee.update({ where: { id: manager.id }, data: { userId: mgrUser.id } });

      await db.employee.update({ where: { id: manager.id }, data: { status: "EXITED", dateOfLeaving: new Date("2026-12-01T00:00:00Z") } });
      assert.deepEqual(await resolveApprovers("sample", reqUser.id), [{ approverRole: "HR" }], "manager has exited");
      await db.employee.update({ where: { id: manager.id }, data: { status: "ACTIVE", dateOfLeaving: null } });
      assert.deepEqual(await resolveApprovers("sample", reqUser.id), [{ approverUserId: mgrUser.id }, { approverRole: "HR" }]);
    });

    await step("resolved steps drive a real approval: manager decides first, HR second, nobody else can jump in", async () => {
      const steps = await resolveApprovers("sample", reqUser.id);
      const { id } = await approvals.createApproval({ typeKey: "sample", subjectType: "itest", subjectId: `itest-${randomUUID()}`, requesterId: reqUser.id, title: `${TAG} manager flow`, summary: `${TAG} summary`, steps });
      assert.ok((await approvals.listPendingFor({ id: mgrUser.id, role: "STAFF" })).some((r) => r.id === id), "manager sees it to approve");
      assert.ok(!(await approvals.listPendingFor({ id: hr.id, role: "HR" })).some((r) => r.id === id), "HR waits for step 2");
      assert.equal((await approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" })).ok, false, "HR cannot skip the manager");
      assert.equal((await approvals.decide({ requestId: id, actorId: reqUser.id, decision: "APPROVE" })).ok, false, "requester cannot approve own request");
      const first = await approvals.decide({ requestId: id, actorId: mgrUser.id, decision: "APPROVE" });
      assert.equal(first.ok && first.status, "PENDING");
      assert.ok((await approvals.listPendingFor({ id: hr.id, role: "HR" })).some((r) => r.id === id), "HR now has it");
      const last = await approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" });
      assert.equal(last.ok && last.status, "APPROVED");
    });

    await step("team views: Reporting Managers and Finance users with direct reports only, and only their own people", async () => {
      for (const role of ["REPORTING_MANAGER", "FINANCE"] as const) {
        assert.equal(await reportingManagerIdFor({ id: mgrUser.id, role }), manager.id, role);
        assert.equal(await isDirectReportOf({ id: mgrUser.id, role }, requester.id), true, role);
        assert.equal(await isDirectReportOf({ id: mgrUser.id, role }, manager.id), false, `${role}: not a direct report`);
        assert.equal(await isDirectReportOf({ id: reqUser.id, role }, manager.id), false, `${role}: someone else's team`);
      }
      assert.equal(await reportingManagerIdFor({ id: reqUser.id, role: "FINANCE" }), null, "Finance without direct reports has no team view");
      for (const role of ["STAFF", "ADMIN", "IT_ADMIN"] as const) assert.equal(await reportingManagerIdFor({ id: mgrUser.id, role }), null, role);

      await db.employee.update({ where: { id: requester.id }, data: { status: "EXITED", dateOfLeaving: new Date("2026-12-01T00:00:00Z") } });
      assert.equal(await reportingManagerIdFor({ id: mgrUser.id, role: "FINANCE" }), null, "a person who left is not a team");
      await db.employee.update({ where: { id: requester.id }, data: { status: "ACTIVE", dateOfLeaving: null } });
    });

    await step("deleting an employee removes their encrypted row; a deleted portal user just unlinks", async () => {
      assert.ok(await db.employeeSensitive.findUnique({ where: { employeeId: manager.id } }));
      await db.user.delete({ where: { id: reqUser.id } });
      assert.equal((await db.employee.findUniqueOrThrow({ where: { id: requester.id } })).userId, null);
      await db.employee.update({ where: { id: requester.id }, data: { reportingManagerId: null } });
      await db.employee.delete({ where: { id: manager.id } });
      assert.equal(await db.employeeSensitive.count({ where: { employeeId: manager.id } }), 0);
    });
  } finally {
    const approvalRows = await db.approvalRequest.findMany({ where: { subjectId: { startsWith: "itest-" } }, select: { id: true } });
    const ids = approvalRows.map((r) => r.id);
    await db.auditLog.deleteMany({ where: { entity: "approval", entityId: { in: ids } } });
    await db.notification.deleteMany({ where: { OR: [{ title: { contains: TAG } }, ...ids.map((id) => ({ linkPath: `/modules/approvals/${id}` }))] } });
    await db.emailOutbox.deleteMany({ where: { subject: { contains: TAG } } });
    await db.approvalRequest.deleteMany({ where: { id: { in: ids } } });
    await db.employee.deleteMany({ where: { id: { in: created.employees } } });
    await db.user.deleteMany({ where: { id: { in: created.users } } });
    await db.department.deleteMany({ where: { id: dept.id } });
    await db.designation.deleteMany({ where: { id: desig.id } });
    await db.location.deleteMany({ where: { id: loc.id } });
    await db.$disconnect();
  }
  console.log(`\nEmployees integration test: ${passed} steps passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
