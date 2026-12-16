import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * Integration test for Leave management (and the interim holiday table) against a REAL database.
 *   npm run test:leave
 * Needs the four test users (npm run db:seed). It refuses to run unless DATABASE_URL points at this computer, because it
 * creates and deletes rows. Everything it creates is tagged "[itest]" and removed at the end (the carry-forward job is
 * run inside a transaction that is rolled back, so it never touches other people's balances).
 *
 * Covered: apply -> pending approval -> manager then HR approve -> ledger debit -> cancel -> reversal; insufficient
 * balance and overlap refused; the balance re-check when approving; two approvers deciding at the same moment;
 * idempotent grants and carry-forward; pro-rata for a mid-year joiner; holidays are not counted; manual adjustments.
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

class Rollback extends Error {}

async function main() {
  assertLocalDatabase();
  const { db } = await import("../src/lib/db");
  await import("../src/modules/approvals/register");
  const approvals = await import("../src/modules/approvals/service");
  const leave = await import("../src/modules/leave/service");
  const ledger = await import("../src/modules/leave/ledger");
  const rules = await import("../src/modules/leave/rules");
  const { NO_EMPLOYEE_MESSAGE } = await import("../src/modules/leave/queries");

  const hrUser = await db.user.findUniqueOrThrow({ where: { email: "hr@hrms.test" } });
  const adminUser = await db.user.findUniqueOrThrow({ where: { email: "admin@hrms.test" } });
  const hr = { id: hrUser.id, name: hrUser.name, role: hrUser.role };
  const admin = { id: adminUser.id, name: adminUser.name, role: adminUser.role };

  const run = randomUUID().slice(0, 8);
  const created = { users: [] as string[], employees: [] as string[], types: [] as string[], holidays: [] as string[] };
  const today = rules.istToday();

  const dept = await db.department.create({ data: { name: `${TAG} Dept ${run}`, code: `T${run.slice(0, 5).toUpperCase()}` } });
  const desig = await db.designation.create({ data: { name: `${TAG} Desig ${run}`, code: `D${run.slice(0, 5).toUpperCase()}` } });
  const loc = await db.location.create({ data: { name: `${TAG} Loc ${run}` } });

  const makeUser = async (label: string) => {
    const u = await db.user.create({ data: { email: `itest-leave-${label}-${run}@hrms.test`, name: `${TAG} ${label}`, passwordHash: "x", role: "STAFF" } });
    created.users.push(u.id);
    return { id: u.id, name: u.name, role: u.role };
  };
  let seq = 0;
  const makeEmployee = async (label: string, userId: string | null, over: Record<string, unknown> = {}) => {
    seq++;
    const e = await db.employee.create({
      data: {
        employeeCode: `ITEST-L${run}-${seq}`,
        firstName: label,
        lastName: TAG,
        workEmail: `itest-leave-emp-${label.toLowerCase()}-${run}@example.test`,
        dateOfJoining: new Date("2024-04-01T00:00:00Z"),
        employmentType: "FULL_TIME",
        departmentId: dept.id,
        designationId: desig.id,
        locationId: loc.id,
        userId,
        ...over,
      },
    });
    created.employees.push(e.id);
    return e;
  };
  const makeType = async (name: string, over: Record<string, unknown> = {}) => {
    const t = await db.leaveType.create({ data: { name: `${TAG} ${name} ${run}`, code: `${name.slice(0, 3).toUpperCase()}${run.slice(0, 4).toUpperCase()}`, annualQuota: 10, ...over } });
    created.types.push(t.id);
    return t;
  };

  // A Monday-Tuesday pair at least ten days ahead with nothing on it, so notice, weekly offs and holidays never interfere.
  const existingHolidays = new Set((await db.holiday.findMany({ select: { date: true } })).map((h) => rules.dbDateToIso(h.date)));
  let monday = rules.addDays(today, 10);
  while (rules.weekday(monday) !== 1) monday = rules.addDays(monday, 1);
  const free = (date: string) => !existingHolidays.has(date) && !existingHolidays.has(rules.addDays(date, 1));
  const fits = (date: string) => rules.yearOf(rules.addDays(date, 7 * 10)) === rules.yearOf(date);
  while (!free(monday) || !fits(monday)) {
    monday = rules.addDays(monday, 7);
  }
  const week = (n: number) => rules.addDays(monday, 7 * n);
  const year = rules.yearOf(monday);
  const apply = (user: { id: string; name: string; role: never } | { id: string; name: string; role: string }, over: Record<string, unknown>) =>
    leave.applyForLeave(user as never, { startHalf: "FULL", endHalf: "FULL", reason: `${TAG} reason`, ...over });
  const entriesOf = (requestId: string) => db.leaveBalanceEntry.findMany({ where: { leaveRequestId: requestId }, orderBy: { createdAt: "asc" } });
  const balance = (employeeId: string, typeId: string, y = year) => ledger.balanceOf(db, employeeId, typeId, y);

  try {
    const mgrUser = await makeUser("manager");
    const empUser = await makeUser("employee");
    const manager = await makeEmployee("Manager", mgrUser.id);
    const employee = await makeEmployee("Employee", empUser.id, { reportingManagerId: manager.id });
    const casual = await makeType("Casual", { carryForwardLimit: 5 });

    await step("a login without an employee record cannot apply and is told how to fix it", async () => {
      const stranger = await makeUser("stranger");
      const result = await apply(stranger, { leaveTypeId: casual.id, startDate: monday, endDate: monday });
      assert.equal(result.ok, false);
      assert.equal(!result.ok && result.error, NO_EMPLOYEE_MESSAGE);
    });

    let first = "";
    await step("apply creates a PENDING request and a pending approval (manager, then HR); nothing is debited yet", async () => {
      const result = await apply(empUser, { leaveTypeId: casual.id, startDate: monday, endDate: rules.addDays(monday, 1) });
      assert.equal(result.ok, true, !result.ok ? result.error : "");
      first = result.ok ? (result.id as string) : "";
      const row = await db.leaveRequest.findUniqueOrThrow({ where: { id: first }, include: { approvalRequest: { include: { steps: { orderBy: { stepOrder: "asc" } } } } } });
      assert.equal(row.status, "PENDING");
      assert.equal(Number(row.days), 2);
      assert.equal(row.approvalRequest?.status, "PENDING");
      assert.equal(row.approvalRequest?.steps.length, 2);
      assert.equal(row.approvalRequest?.steps[0].approverUserId, mgrUser.id);
      assert.equal(row.approvalRequest?.steps[1].approverRole, "HR");
      assert.equal((await entriesOf(first)).length, 0);
      assert.equal(await balance(employee.id, casual.id), 10, "the yearly quota was granted up front");
      const note = await db.notification.findFirst({ where: { userId: mgrUser.id, linkPath: `/modules/approvals/${row.approvalRequestId}` } });
      assert.ok(note, "the manager must be notified");
    });

    await step("the same dates again are refused as an overlap, and more days than the balance are refused", async () => {
      const overlap = await apply(empUser, { leaveTypeId: casual.id, startDate: rules.addDays(monday, 1), endDate: rules.addDays(monday, 2) });
      assert.equal(overlap.ok, false);
      assert.match(!overlap.ok ? overlap.error : "", /already|overlap|leave/i);
      const tooMany = await apply(empUser, { leaveTypeId: casual.id, startDate: week(2), endDate: rules.addDays(week(2), 20) });
      assert.equal(tooMany.ok, false);
      assert.match(!tooMany.ok ? tooMany.error : "", /balance|available|left/i);
      assert.equal(await db.leaveRequest.count({ where: { employeeId: employee.id } }), 1, "refused requests leave no rows");
    });

    await step("the manager approves step one, HR approves step two, then the ledger is debited once", async () => {
      const row = await db.leaveRequest.findUniqueOrThrow({ where: { id: first } });
      const approvalId = row.approvalRequestId as string;
      const outsider = await approvals.decide({ requestId: approvalId, actorId: empUser.id, decision: "APPROVE" });
      assert.equal(outsider.ok, false, "the requester cannot approve their own leave");
      const one = await approvals.decide({ requestId: approvalId, actorId: mgrUser.id, decision: "APPROVE" });
      assert.equal(one.ok, true);
      assert.equal((await db.leaveRequest.findUniqueOrThrow({ where: { id: first } })).status, "PENDING");
      assert.equal((await entriesOf(first)).length, 0, "no debit until the last step");
      const two = await approvals.decide({ requestId: approvalId, actorId: hrUser.id, decision: "APPROVE" });
      assert.equal(two.ok, true);
      const done = await db.leaveRequest.findUniqueOrThrow({ where: { id: first } });
      assert.equal(done.status, "APPROVED");
      assert.ok(done.decidedAt);
      const entries = await entriesOf(first);
      assert.deepEqual(entries.map((e) => [e.kind, Number(e.days)]), [["DEBIT", -2]]);
      assert.equal(await balance(employee.id, casual.id), 8);
    });

    await step("cancelling approved leave before it starts writes a REVERSAL and returns the days; a second cancel is refused", async () => {
      const result = await leave.cancelLeave(empUser as never, { requestId: first, reason: "Plans changed" });
      assert.equal(result.ok, true, !result.ok ? result.error : "");
      assert.equal((await db.leaveRequest.findUniqueOrThrow({ where: { id: first } })).status, "CANCELLED");
      assert.deepEqual((await entriesOf(first)).map((e) => [e.kind, Number(e.days)]), [["DEBIT", -2], ["REVERSAL", 2]]);
      assert.equal(await balance(employee.id, casual.id), 10);
      assert.equal((await leave.cancelLeave(empUser as never, { requestId: first, reason: "again" })).ok, false);
      assert.equal(await balance(employee.id, casual.id), 10, "no double refund");
    });

    await step("a pending request can be cancelled by its owner (the approval is cancelled too) and reserves nothing afterwards", async () => {
      const made = await apply(empUser, { leaveTypeId: casual.id, startDate: week(1), endDate: week(1) });
      assert.equal(made.ok, true, !made.ok ? made.error : "");
      const id = made.ok ? (made.id as string) : "";
      const cancelled = await leave.cancelLeave(empUser as never, { requestId: id, reason: "" });
      assert.equal(cancelled.ok, true, !cancelled.ok ? cancelled.error : "");
      const row = await db.leaveRequest.findUniqueOrThrow({ where: { id }, include: { approvalRequest: true } });
      assert.equal(row.status, "CANCELLED");
      assert.equal(row.approvalRequest?.status, "CANCELLED");
      assert.equal((await entriesOf(id)).length, 0);
    });

    await step("a rejected request never touches the balance", async () => {
      const made = await apply(empUser, { leaveTypeId: casual.id, startDate: week(1), endDate: week(1) });
      const id = made.ok ? (made.id as string) : "";
      const row = await db.leaveRequest.findUniqueOrThrow({ where: { id } });
      const result = await approvals.decide({ requestId: row.approvalRequestId as string, actorId: mgrUser.id, decision: "REJECT", comment: "Team is short that day" });
      assert.equal(result.ok, true);
      assert.equal((await db.leaveRequest.findUniqueOrThrow({ where: { id } })).status, "REJECTED");
      assert.equal((await entriesOf(id)).length, 0);
      assert.equal(await balance(employee.id, casual.id), 10);
    });

    await step("approving re-checks the balance: when days vanished meanwhile the approval is refused and rolled back", async () => {
      const tight = await makeType("Tight", { annualQuota: 4 });
      const a = await apply(empUser, { leaveTypeId: tight.id, startDate: week(3), endDate: rules.addDays(week(3), 1) });
      const b = await apply(empUser, { leaveTypeId: tight.id, startDate: week(4), endDate: rules.addDays(week(4), 1) });
      assert.equal(a.ok && b.ok, true, "both fit while nothing else changed (4 = 2 + 2)");
      const adjust = await leave.adjustBalance(hr, { employeeId: employee.id, leaveTypeId: tight.id, year, days: -2, reason: `${TAG} correction` });
      assert.equal(adjust.ok, true, !adjust.ok ? adjust.error : "");
      const decide = async (id: string) => {
        const row = await db.leaveRequest.findUniqueOrThrow({ where: { id } });
        await approvals.decide({ requestId: row.approvalRequestId as string, actorId: mgrUser.id, decision: "APPROVE" });
        return approvals.decide({ requestId: row.approvalRequestId as string, actorId: hrUser.id, decision: "APPROVE" });
      };
      const okA = await decide(a.ok ? (a.id as string) : "");
      assert.equal(okA.ok, true);
      const noB = await decide(b.ok ? (b.id as string) : "");
      assert.equal(noB.ok, false);
      assert.match(!noB.ok ? noB.error : "", /Not enough/);
      const rowB = await db.leaveRequest.findUniqueOrThrow({ where: { id: b.ok ? (b.id as string) : "" } });
      assert.equal(rowB.status, "PENDING", "the refused approval rolled back");
      assert.equal((await entriesOf(rowB.id)).length, 0);
      assert.equal(await balance(employee.id, tight.id), 0);
    });

    await step("two approvers pressing Approve at the same moment debit the days only once", async () => {
      const type = await makeType("Race");
      const made = await apply(empUser, { leaveTypeId: type.id, startDate: week(6), endDate: rules.addDays(week(6), 1) });
      const id = made.ok ? (made.id as string) : "";
      const row = await db.leaveRequest.findUniqueOrThrow({ where: { id } });
      const approvalId = row.approvalRequestId as string;
      assert.equal((await approvals.decide({ requestId: approvalId, actorId: mgrUser.id, decision: "APPROVE" })).ok, true);
      const results = await Promise.all([
        approvals.decide({ requestId: approvalId, actorId: hrUser.id, decision: "APPROVE" }),
        approvals.decide({ requestId: approvalId, actorId: adminUser.id, decision: "APPROVE" }),
      ]);
      assert.equal(results.filter((r) => r.ok).length, 1, "exactly one decision wins");
      const entries = await entriesOf(id);
      assert.deepEqual(entries.map((e) => [e.kind, Number(e.days)]), [["DEBIT", -2]]);
      assert.equal(await balance(employee.id, type.id), 8);
    });

    await step("yearly grants are idempotent: running them again writes nothing", async () => {
      const type = await makeType("Grant", { annualQuota: 7 });
      const grantee = ledger.ensureYearlyGrant;
      const person = { id: employee.id, dateOfJoining: employee.dateOfJoining, dateOfLeaving: null, gender: null, status: employee.status } as const;
      assert.equal(await db.leaveBalanceEntry.count({ where: { employeeId: employee.id, leaveTypeId: type.id, kind: "GRANT", year } }), 0, "a type created later is granted only when the grant runs");
      const first = await grantee(db, person, year, today, hr.id);
      const second = await grantee(db, person, year, today, hr.id);
      assert.ok(first.created >= 1);
      assert.equal(second.created, 0);
      assert.equal(await db.leaveBalanceEntry.count({ where: { employeeId: employee.id, leaveTypeId: type.id, kind: "GRANT", year } }), 1);
      assert.equal(await balance(employee.id, type.id), 7);
    });

    await step("a mid-year joiner gets a pro-rated quota, and nothing for years before they joined", async () => {
      const joiner = await makeEmployee("Joiner", null, { dateOfJoining: new Date(`${year}-07-01T00:00:00Z`) });
      const type = await makeType("Prorata", { annualQuota: 12 });
      const person = { id: joiner.id, dateOfJoining: joiner.dateOfJoining, dateOfLeaving: null, gender: null, status: joiner.status } as const;
      await ledger.ensureYearlyGrant(db, person, year, today, null);
      const got = await balance(joiner.id, type.id);
      assert.equal(got, rules.proRataQuota(12, `${year}-07-01`, year));
      assert.ok(got > 0 && got < 12, `pro-rated, got ${got}`);
      const before = await ledger.ensureYearlyGrant(db, person, year - 1, today, null);
      assert.equal(before.created, 0);
      assert.equal(await balance(joiner.id, type.id, year - 1), 0);
    });

    await step("carry-forward moves unused days up to the limit once (rolled back afterwards)", async () => {
      await assert.rejects(
        db.$transaction(async (tx) => {
          const before = await ledger.carryForwardYear(tx, year, hr.id);
          assert.ok(before.created >= 1);
          const carried = await ledger.balancesForYear(tx, year + 1, { employeeIds: [employee.id], leaveTypeIds: [casual.id] });
          assert.equal(carried.get(`${employee.id}:${casual.id}`), 5, "10 unused, limit 5");
          const again = await ledger.carryForwardYear(tx, year, hr.id);
          assert.equal(again.created, 0, "idempotent");
          throw new Rollback();
        }),
        Rollback,
      );
      assert.equal(await db.leaveBalanceEntry.count({ where: { kind: "CARRY_FORWARD", leaveTypeId: casual.id } }), 0);
    });

    await step("holidays and weekly offs are not counted as leave days", async () => {
      const wed = rules.addDays(week(8), 2);
      if (!existingHolidays.has(wed)) {
        const h = await db.holiday.create({ data: { date: rules.isoToDbDate(wed), name: `${TAG} Holiday ${run}` } });
        created.holidays.push(h.id);
      }
      const type = await makeType("Span", { annualQuota: 20 });
      await ledger.ensureYearlyGrant(db, { id: employee.id, dateOfJoining: employee.dateOfJoining, dateOfLeaving: null, gender: null, status: employee.status }, rules.yearOf(wed), today, null);
      // Tuesday to the following Monday: 6 weekdays + 2 weekend days, minus the Wednesday holiday = 5 days.
      const result = await apply(empUser, { leaveTypeId: type.id, startDate: rules.addDays(week(8), 1), endDate: rules.addDays(week(8), 7) });
      assert.equal(result.ok, true, !result.ok ? result.error : "");
      const row = await db.leaveRequest.findUniqueOrThrow({ where: { id: result.ok ? (result.id as string) : "" } });
      assert.equal(Number(row.days), existingHolidays.has(wed) ? 5 : 4, "Tue, Thu, Fri, Mon (the Wednesday holiday and the weekend are free)");
    });

    await step("manual adjustments need a reason, must be half-day multiples and show in the ledger with the actor", async () => {
      const type = await makeType("Adjust", { annualQuota: 0 });
      const noReason = await leave.adjustBalance(hr, { employeeId: employee.id, leaveTypeId: type.id, year, days: 2, reason: "" });
      assert.equal(noReason.ok, false);
      const odd = await leave.adjustBalance(hr, { employeeId: employee.id, leaveTypeId: type.id, year, days: 0.3, reason: `${TAG} odd` });
      assert.equal(odd.ok, false);
      const denied = await leave.adjustBalance(empUser as never, { employeeId: employee.id, leaveTypeId: type.id, year, days: 5, reason: `${TAG} self-service` });
      assert.equal(denied.ok, false, "only HR or Admin may adjust");
      const ok = await leave.adjustBalance(admin, { employeeId: employee.id, leaveTypeId: type.id, year, days: 2.5, reason: `${TAG} comp-off for a weekend release` });
      assert.equal(ok.ok, true, !ok.ok ? ok.error : "");
      const rows = await db.leaveBalanceEntry.findMany({ where: { employeeId: employee.id, leaveTypeId: type.id } });
      assert.deepEqual(rows.map((r) => [r.kind, Number(r.days), r.createdById]), [["ADJUSTMENT", 2.5, adminUser.id]]);
      assert.equal(await balance(employee.id, type.id), 2.5);
    });

    await step("only Admin and HR can run the yearly grant and carry-forward jobs", async () => {
      assert.equal((await leave.runYearlyGrant(empUser as never, year)).ok, false);
      assert.equal((await leave.runCarryForward(empUser as never, year - 1)).ok, false);
    });
  } finally {
    const requests = await db.leaveRequest.findMany({ where: { OR: [{ employeeId: { in: created.employees } }, { leaveTypeId: { in: created.types } }] }, select: { id: true, approvalRequestId: true } });
    const requestIds = requests.map((r) => r.id);
    const approvalIds = requests.map((r) => r.approvalRequestId).filter((id): id is string => !!id);
    const entityIds = [...requestIds, ...approvalIds, ...created.employees, ...created.types, ...created.holidays, ...created.users];
    await db.auditLog.deleteMany({ where: { OR: [{ userId: { in: created.users } }, { entityId: { in: entityIds } }] } });
    await db.notification.deleteMany({
      where: { OR: [{ userId: { in: created.users } }, { title: { contains: TAG } }, ...approvalIds.map((id) => ({ linkPath: `/modules/approvals/${id}` })), ...requestIds.map((id) => ({ linkPath: `/modules/leave/${id}` }))] },
    });
    await db.emailOutbox.deleteMany({ where: { OR: [{ subject: { contains: TAG } }, { bodyText: { contains: TAG } }, { toUserId: { in: created.users } }] } });
    await db.leaveBalanceEntry.deleteMany({ where: { OR: [{ employeeId: { in: created.employees } }, { leaveTypeId: { in: created.types } }] } });
    await db.leaveRequest.deleteMany({ where: { id: { in: requestIds } } });
    await db.approvalRequest.deleteMany({ where: { id: { in: approvalIds } } });
    await db.leaveType.deleteMany({ where: { id: { in: created.types } } });
    await db.holiday.deleteMany({ where: { id: { in: created.holidays } } });
    await db.employee.deleteMany({ where: { id: { in: created.employees } } });
    await db.user.deleteMany({ where: { id: { in: created.users } } });
    await db.department.deleteMany({ where: { id: dept.id } });
    await db.designation.deleteMany({ where: { id: desig.id } });
    await db.location.deleteMany({ where: { id: loc.id } });
    await db.$disconnect();
  }
  console.log(`\nLeave integration test: ${passed} steps passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
