import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * Integration test for work-from-home requests against a local database.
 *   npm run test:wfh
 * Refuses a non-local DATABASE_URL. Creates tagged rows and deletes them at the end.
 */
const TAG = "[wfh-itest]";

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
  await fn();
  passed++;
  console.log(`  ok    ${name}`);
}

async function main() {
  assertLocalDatabase();
  const { db } = await import("../src/lib/db");
  await import("../src/modules/approvals/register");
  const approvals = await import("../src/modules/approvals/service");
  const wfh = await import("../src/modules/wfh/service");
  const rules = await import("../src/modules/wfh/rules");

  const hrUser = await db.user.findUniqueOrThrow({ where: { email: "hr@hrms.test" } });
  const hr = { id: hrUser.id, name: hrUser.name, role: hrUser.role };
  const run = randomUUID().slice(0, 8);
  const created = { users: [] as string[], employees: [] as string[] };

  const dept = await db.department.create({ data: { name: `${TAG} Dept ${run}`, code: `W${run.slice(0, 5).toUpperCase()}` } });
  const desig = await db.designation.create({ data: { name: `${TAG} Desig ${run}`, code: `V${run.slice(0, 5).toUpperCase()}` } });
  const loc = await db.location.create({ data: { name: `${TAG} Loc ${run}` } });

  const makeUser = async (label: string) => {
    const u = await db.user.create({ data: { email: `itest-wfh-${label}-${run}@hrms.test`, name: `${TAG} ${label}`, passwordHash: "x", role: "STAFF" } });
    created.users.push(u.id);
    return { id: u.id, name: u.name, role: u.role };
  };
  let seq = 0;
  const makeEmployee = async (label: string, userId: string, managerId?: string) => {
    seq++;
    const e = await db.employee.create({
      data: {
        employeeCode: `ITEST-W${run}-${seq}`,
        firstName: label,
        lastName: TAG,
        workEmail: `itest-wfh-${label.toLowerCase()}-${run}@example.test`,
        dateOfJoining: new Date("2024-04-01T00:00:00Z"),
        employmentType: "FULL_TIME",
        departmentId: dept.id,
        designationId: desig.id,
        locationId: loc.id,
        userId,
        reportingManagerId: managerId,
      },
    });
    created.employees.push(e.id);
    return e;
  };

  const today = rules.istToday();
  let day = rules.addDays(today, 10);
  while (rules.isWeeklyOff(day)) day = rules.addDays(day, 1);
  const next = (() => {
    let d = rules.addDays(day, 1);
    while (rules.isWeeklyOff(d)) d = rules.addDays(d, 1);
    return d;
  })();

  try {
    const mgrUser = await makeUser("manager");
    const empUser = await makeUser("employee");
    const manager = await makeEmployee("Manager", mgrUser.id);
    await makeEmployee("Worker", empUser.id, manager.id);

    let requestId = "";
    await step("employee can request a future working day", async () => {
      const result = await wfh.applyForWfh(empUser, { startDate: day, endDate: day, reason: `${TAG} home` });
      assert.equal(result.ok, true, result.ok ? "" : result.error);
      if (result.ok) requestId = result.id ?? "";
      const row = await db.wfhRequest.findUniqueOrThrow({ where: { id: requestId } });
      assert.equal(row.status, "PENDING");
      assert.equal(row.days, 1);
      assert.ok(row.approvalRequestId);
    });

    await step("overlapping request is refused", async () => {
      const result = await wfh.applyForWfh(empUser, { startDate: day, endDate: next, reason: `${TAG} overlap` });
      assert.equal(result.ok, false);
    });

    await step("past date is refused", async () => {
      const result = await wfh.applyForWfh(empUser, { startDate: rules.addDays(today, -1), endDate: rules.addDays(today, -1), reason: `${TAG} past` });
      assert.equal(result.ok, false);
    });

    await step("manager then HR approve the request", async () => {
      const row = await db.wfhRequest.findUniqueOrThrow({ where: { id: requestId } });
      const first = await approvals.decide({ requestId: row.approvalRequestId!, actorId: mgrUser.id, decision: "APPROVE" });
      assert.equal(first.ok, true, first.ok ? "" : first.error);
      const second = await approvals.decide({ requestId: row.approvalRequestId!, actorId: hr.id, decision: "APPROVE" });
      assert.equal(second.ok, true, second.ok ? "" : second.error);
      const updated = await db.wfhRequest.findUniqueOrThrow({ where: { id: requestId } });
      assert.equal(updated.status, "APPROVED");
    });

    await step("owner can cancel approved work from home before it starts", async () => {
      const result = await wfh.cancelWfh(empUser, { requestId, reason: "" });
      assert.equal(result.ok, true, result.ok ? "" : result.error);
      const updated = await db.wfhRequest.findUniqueOrThrow({ where: { id: requestId } });
      assert.equal(updated.status, "CANCELLED");
    });

    await step("staff cannot request for someone else", async () => {
      const result = await wfh.applyForWfh(empUser, { startDate: next, endDate: next, reason: `${TAG} other`, employeeId: manager.id });
      assert.equal(result.ok, false);
    });

    console.log(`\nWFH integration: ${passed} checks passed.`);
  } finally {
    const ids = created.employees;
    const requests = await db.wfhRequest.findMany({ where: { employeeId: { in: ids } }, select: { id: true, approvalRequestId: true } });
    const approvalIds = requests.map((r) => r.approvalRequestId).filter((id): id is string => !!id);
    await db.wfhRequest.deleteMany({ where: { employeeId: { in: ids } } });
    if (approvalIds.length) {
      await db.approvalStep.deleteMany({ where: { requestId: { in: approvalIds } } });
      await db.approvalRequest.deleteMany({ where: { id: { in: approvalIds } } });
    }
    await db.notification.deleteMany({ where: { userId: { in: created.users } } });
    await db.employee.deleteMany({ where: { id: { in: ids } } });
    await db.user.deleteMany({ where: { id: { in: created.users } } });
    await db.department.delete({ where: { id: dept.id } }).catch(() => undefined);
    await db.designation.delete({ where: { id: desig.id } }).catch(() => undefined);
    await db.location.delete({ where: { id: loc.id } }).catch(() => undefined);
    await db.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
