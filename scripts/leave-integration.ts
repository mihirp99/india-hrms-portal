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
 * SolidCAM policy: the idempotent policy loader; monthly accrual (1.25, joining-month split, lazy catch-up, cap of 20,
 * carry-forward of 5); Annual Leave advance; Casual Leave limits and no clubbing; HR exceptions on behalf with an audited
 * reason; event leave (marriage, paternity, maternity, critical illness, bereavement); Special Leave; interns.
 * The policy leave types it loads are left in place (they are the local copy of the real ones).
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
      const person = { id: employee.id, dateOfJoining: employee.dateOfJoining, dateOfLeaving: null, gender: null, employmentType: "FULL_TIME", status: employee.status } as const;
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
      const person = { id: joiner.id, dateOfJoining: joiner.dateOfJoining, dateOfLeaving: null, gender: null, employmentType: "FULL_TIME", status: joiner.status } as const;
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
          const before = await ledger.carryForwardYear(tx, year, hr.id, today);
          assert.ok(before.created >= 1);
          const carried = await ledger.balancesForYear(tx, year + 1, { employeeIds: [employee.id], leaveTypeIds: [casual.id] });
          assert.equal(carried.get(`${employee.id}:${casual.id}`), 5, "10 unused, limit 5");
          const again = await ledger.carryForwardYear(tx, year, hr.id, today);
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
      await ledger.ensureYearlyGrant(db, { id: employee.id, dateOfJoining: employee.dateOfJoining, dateOfLeaving: null, gender: null, employmentType: "FULL_TIME", status: employee.status }, rules.yearOf(wed), today, null);
      const start = rules.addDays(week(8), 1);
      const end = rules.addDays(week(8), 7);
      const holidays = new Set([...existingHolidays, wed]);
      const expected = rules.eachDate(start, end).filter((d) => !rules.isWeeklyOff(d) && !holidays.has(d)).length;
      const result = await apply(empUser, { leaveTypeId: type.id, startDate: start, endDate: end });
      assert.equal(result.ok, true, !result.ok ? result.error : "");
      const row = await db.leaveRequest.findUniqueOrThrow({ where: { id: result.ok ? (result.id as string) : "" } });
      assert.equal(Number(row.days), expected, "Sundays, the 2nd and 4th Saturdays and the Wednesday holiday are free");
      assert.ok(expected >= 3 && expected <= 6);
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

    // ------------------------------------------------------------------ SolidCAM policy scenarios
    const yearNow = rules.yearOf(today);
    const monthsDone = rules.completedMonths(today, { year: yearNow, month: 1 }).length;
    const typeByCode = new Map<string, { id: string }>();
    const policyType = (code: string) => {
      const t = typeByCode.get(code);
      assert.ok(t, `policy type ${code} is loaded`);
      return t.id;
    };
    const approveFully = async (id: string) => {
      const row = await db.leaveRequest.findUniqueOrThrow({ where: { id } });
      const approvalId = row.approvalRequestId as string;
      const one = await approvals.decide({ requestId: approvalId, actorId: mgrUser.id, decision: "APPROVE" });
      assert.equal(one.ok, true, !one.ok ? one.error : "");
      const two = await approvals.decide({ requestId: approvalId, actorId: hrUser.id, decision: "APPROVE" });
      assert.equal(two.ok, true, !two.ok ? two.error : "");
      return db.leaveRequest.findUniqueOrThrow({ where: { id } });
    };
    const refusal = (r: { ok: boolean; error?: string }) => {
      assert.equal(r.ok, false, "expected a refusal");
      return r.error ?? "";
    };
    const policyCodes = ["AL", "CL", "MRG", "PAT", "MAT", "MAT-ADO", "MAT-MSC", "MAT-TUB", "MAT-CRI", "SPL", "BRV", "LOP", "INT"];

    await step("Load SolidCAM policy leave types: only Admin/HR, creates the 13 types, and is idempotent", async () => {
      assert.equal((await leave.loadPolicyLeaveTypes(empUser as never)).ok, false);
      const startedAt = new Date();
      const firstRun = await leave.loadPolicyLeaveTypes(admin);
      assert.equal(firstRun.ok, true, !firstRun.ok ? firstRun.error : "");
      const secondRun = await leave.loadPolicyLeaveTypes(hr);
      assert.equal(secondRun.ok, true);
      assert.equal(secondRun.ok && secondRun.counts?.created, 0, "a second click changes nothing");
      const rows = await db.leaveType.findMany({ where: { code: { in: policyCodes } } });
      assert.equal(rows.length, policyCodes.length);
      for (const r of rows) typeByCode.set(r.code, r);
      const al = rows.find((r) => r.code === "AL")!;
      assert.deepEqual([al.accrualMode, Number(al.accrualPerMonth), Number(al.annualQuota), Number(al.carryForwardLimit), Number(al.maxAccumulation), Number(al.advanceDaysAllowed)], ["MONTHLY", 1.25, 15, 5, 20, 5]);
      await db.auditLog.deleteMany({ where: { action: "leave.type.policy_loaded", createdAt: { gte: startedAt } } });
    });

    const staff = async (label: string, over: Record<string, unknown> = {}) => {
      const user = await makeUser(label);
      const emp = await makeEmployee(label, user.id, { reportingManagerId: manager.id, ...over });
      return { user, emp, grant: { id: emp.id, dateOfJoining: emp.dateOfJoining, dateOfLeaving: null, gender: emp.gender, employmentType: emp.employmentType, status: emp.status } as const };
    };

    await step("monthly accrual: 1.25 a month for completed months only, idempotent, caught up lazily, pro-rated for joiners", async () => {
      const full = await staff("Accruer", { dateOfJoining: new Date(`${yearNow}-01-01T00:00:00Z`) });
      const al = policyType("AL");
      const run1 = await ledger.ensureMonthlyAccruals(db, full.grant, today, hr.id);
      const rows = await db.leaveBalanceEntry.findMany({ where: { employeeId: full.emp.id, leaveTypeId: al, kind: "ACCRUAL" }, orderBy: { year: "asc" } });
      assert.equal(rows.length, monthsDone);
      assert.equal(run1.created >= monthsDone, true);
      assert.ok(rows.every((r) => Number(r.days) === 1.25));
      assert.ok(rows.every((r) => r.idempotencyKey?.startsWith(`accrual:${full.emp.id}:${al}:${yearNow}-`)));
      assert.equal(await balance(full.emp.id, al, yearNow), rules.roundDays(1.25 * monthsDone));
      const again = await ledger.ensureMonthlyAccruals(db, full.grant, today, hr.id);
      assert.equal(again.created, 0, "running it twice writes nothing");
      assert.equal(await db.leaveBalanceEntry.count({ where: { employeeId: full.emp.id, leaveTypeId: al, kind: "ACCRUAL" } }), monthsDone);
      assert.equal(await balance(full.emp.id, policyType("CL"), yearNow), 0, "upfront types are granted by the yearly grant, not by accrual");

      if (monthsDone >= 1) {
        const gone = rows[rows.length - 1];
        await db.leaveBalanceEntry.delete({ where: { id: gone.id } });
        const caught = await ledger.ensureMonthlyAccruals(db, full.grant, today, hr.id);
        assert.equal(caught.created, 1, "a missed month is caught up the next time balances are touched");
        assert.equal(await balance(full.emp.id, al, yearNow), rules.roundDays(1.25 * monthsDone));

        const late = await staff("LateJoiner", { dateOfJoining: new Date(`${yearNow}-01-16T00:00:00Z`) });
        await ledger.ensureMonthlyAccruals(db, late.grant, today, hr.id);
        assert.equal(await balance(late.emp.id, al, yearNow), rules.roundDays(0.625 + 1.25 * (monthsDone - 1)), "joined after the 15th: half of the joining month");
        const early = await staff("EarlyJoiner", { dateOfJoining: new Date(`${yearNow}-01-15T00:00:00Z`) });
        await ledger.ensureMonthlyAccruals(db, early.grant, today, hr.id);
        assert.equal(await balance(early.emp.id, al, yearNow), rules.roundDays(1.25 * monthsDone), "joined on the 15th: the full month");
      }
    });

    await step("the maximum accumulation of 20 stops accrual, and carry-forward gives at most 5 days", async () => {
      const full = await staff("Capped", { dateOfJoining: new Date(`${yearNow}-01-01T00:00:00Z`) });
      const al = policyType("AL");
      await db.leaveBalanceEntry.create({ data: { employeeId: full.emp.id, leaveTypeId: al, year: yearNow, kind: "ADJUSTMENT", days: 20, note: `${TAG} opening balance`, createdById: hrUser.id } });
      const r = await ledger.ensureMonthlyAccruals(db, full.grant, today, hr.id);
      assert.equal(await balance(full.emp.id, al, yearNow), 20, "never above 20");
      if (monthsDone > 0) assert.equal(r.capped, monthsDone, "every accrual was cut to zero");
      await assert.rejects(
        db.$transaction(async (tx) => {
          await ledger.carryForwardYear(tx, yearNow, hr.id, today);
          assert.equal(await ledger.balanceOf(tx, full.emp.id, al, yearNow + 1), 5, "20 unused, carry-forward limit 5");
          assert.equal(await ledger.balanceOf(tx, full.emp.id, policyType("CL"), yearNow + 1), 0, "Casual Leave lapses at the year end");
          throw new Rollback();
        }),
        Rollback,
      );
    });

    const policyUser = await makeUser("policy");
    const policyEmp = await makeEmployee("Policy", policyUser.id, { reportingManagerId: manager.id, gender: "MALE", dateOfJoining: new Date("2024-04-01T00:00:00Z") });
    const pw = (n: number, d = 0) => rules.addDays(week(n), d);

    await step("Annual Leave: advance beyond 5 days is refused, one day is approved and debited", async () => {
      const tooLong = await apply(policyUser, { leaveTypeId: policyType("AL"), startDate: pw(1), endDate: pw(1, 40) });
      assert.match(refusal(tooLong), /in advance|left/);
      const yesterday = await apply(policyUser, { leaveTypeId: policyType("AL"), startDate: rules.addDays(today, -1), endDate: rules.addDays(today, -1) });
      refusal(yesterday);
      const ok = await apply(policyUser, { leaveTypeId: policyType("AL"), startDate: pw(1), endDate: pw(1) });
      assert.equal(ok.ok, true, !ok.ok ? ok.error : "");
      const row = await approveFully(ok.ok ? (ok.id as string) : "");
      assert.equal(row.status, "APPROVED");
      assert.deepEqual((await entriesOf(row.id)).map((e) => [e.kind, Number(e.days)]), [["DEBIT", -1]]);
    });

    let clId = "";
    await step("Casual Leave: 4 days refused, 3 days need the medical declaration, and it cannot be clubbed", async () => {
      const cl = policyType("CL");
      assert.match(refusal(await apply(policyUser, { leaveTypeId: cl, startDate: pw(2), endDate: pw(2, 3), proofDeclared: true })), /at most 3 days/);
      assert.match(refusal(await apply(policyUser, { leaveTypeId: cl, startDate: pw(2), endDate: pw(2, 2) })), /declaration/);
      const ok = await apply(policyUser, { leaveTypeId: cl, startDate: pw(2), endDate: pw(2, 2), proofDeclared: true });
      assert.equal(ok.ok, true, !ok.ok ? ok.error : "");
      clId = ok.ok ? (ok.id as string) : "";
      assert.equal((await db.leaveRequest.findUniqueOrThrow({ where: { id: clId } })).proofDeclared, true);
      const club = await apply(policyUser, { leaveTypeId: policyType("AL"), startDate: pw(2, 3), endDate: pw(2, 3) });
      assert.match(refusal(club), /cannot be clubbed with any other leave/);
    });

    await step("HR can apply on behalf with an exception, but only with a reason; staff cannot; the exception is recorded", async () => {
      const al = policyType("AL");
      const onBehalf = { leaveTypeId: al, employeeId: policyEmp.id, startDate: pw(2, 3), endDate: pw(2, 3) };
      assert.match(refusal(await apply(hr, onBehalf)), /cannot be clubbed|exception/);
      assert.match(refusal(await apply(hr, { ...onBehalf, overrideReason: "ok" })), /reason/);
      assert.match(refusal(await apply(empUser, { ...onBehalf, overrideReason: "Approved by Head-HR on the phone" })), /Only HR or an Admin/);
      const ok = await apply(hr, { ...onBehalf, overrideReason: "Approved by Head-HR on 1 Dec, handover done" });
      assert.equal(ok.ok, true, !ok.ok ? ok.error : "");
      const row = await db.leaveRequest.findUniqueOrThrow({ where: { id: ok.ok ? (ok.id as string) : "" } });
      assert.equal(row.appliedById, hrUser.id);
      assert.match(row.overrideReason ?? "", /Head-HR/);
      assert.equal(row.status, "PENDING");
      const audit = await db.auditLog.findFirst({ where: { entityId: row.id } });
      assert.ok(audit, "the exception is audited");
    });

    await step("Marriage Leave: invitation declaration, 3 days, once in a career, no yearly balance", async () => {
      const mrg = policyType("MRG");
      assert.match(refusal(await apply(policyUser, { leaveTypeId: mrg, startDate: pw(3), endDate: pw(3, 2) })), /invitation card/);
      const ok = await apply(policyUser, { leaveTypeId: mrg, startDate: pw(3), endDate: pw(3, 2), proofDeclared: true });
      assert.equal(ok.ok, true, !ok.ok ? ok.error : "");
      assert.match(refusal(await apply(policyUser, { leaveTypeId: mrg, startDate: pw(5), endDate: pw(5), proofDeclared: true })), /only once/);
      const row = await approveFully(ok.ok ? (ok.id as string) : "");
      assert.equal(row.status, "APPROVED");
      assert.equal((await entriesOf(row.id)).length, 0, "event leave never touches the ledger");
      assert.equal(Number(row.days), 3);
    });

    await step("Paternity Leave: needs the event date, within 60 days, men only", async () => {
      const pat = policyType("PAT");
      assert.match(refusal(await apply(policyUser, { leaveTypeId: pat, startDate: pw(4), endDate: pw(4) })), /date of the event/);
      assert.match(refusal(await apply(policyUser, { leaveTypeId: pat, startDate: pw(4), endDate: pw(4), eventDate: rules.addDays(today, -200) })), /within 60 days/);
      const ok = await apply(policyUser, { leaveTypeId: pat, startDate: pw(4), endDate: pw(4, 2), eventDate: today });
      assert.equal(ok.ok, true, !ok.ok ? ok.error : "");
      const row = await db.leaveRequest.findUniqueOrThrow({ where: { id: ok.ok ? (ok.id as string) : "" } });
      assert.equal(rules.dbDateToIso(row.eventDate as Date), today);
      const woman = await staff("Mother", { gender: "FEMALE" });
      assert.match(refusal(await apply(woman.user, { leaveTypeId: pat, startDate: pw(4), endDate: pw(4), eventDate: today })), /not available/);
    });

    await step("Maternity: 182 days including weekly offs, from 8 weeks before the delivery date, then 30 days of critical-illness leave", async () => {
      const woman = await staff("Expecting", { gender: "FEMALE" });
      const mat = policyType("MAT");
      const start = pw(1);
      const edd = rules.addDays(start, 30);
      const last = rules.addDays(start, 181);
      assert.match(refusal(await apply(woman.user, { leaveTypeId: mat, startDate: start, endDate: last })), /expected delivery date/);
      assert.match(refusal(await apply(woman.user, { leaveTypeId: mat, startDate: start, endDate: rules.addDays(last, 1), expectedDeliveryDate: edd })), /gives 182 days/);
      assert.match(refusal(await apply(woman.user, { leaveTypeId: mat, startDate: rules.addDays(edd, -57), endDate: rules.addDays(edd, -57 + 20), expectedDeliveryDate: edd })), /8 weeks/);
      const cri = policyType("MAT-CRI");
      const criStart = rules.addDays(last, 1);
      const criEnd = rules.addDays(criStart, 29);
      assert.match(refusal(await apply(woman.user, { leaveTypeId: cri, startDate: criStart, endDate: criEnd, expectedDeliveryDate: edd })), /only be taken after/);
      const ok = await apply(woman.user, { leaveTypeId: mat, startDate: start, endDate: last, expectedDeliveryDate: edd });
      assert.equal(ok.ok, true, !ok.ok ? ok.error : "");
      const matRow = await db.leaveRequest.findUniqueOrThrow({ where: { id: ok.ok ? (ok.id as string) : "" } });
      assert.equal(Number(matRow.days), 182, "weekly offs and holidays inside are counted");
      assert.match(refusal(await apply(woman.user, { leaveTypeId: cri, startDate: criStart, endDate: criEnd, expectedDeliveryDate: edd })), /only be taken after/, "still pending, not approved");
      await approveFully(matRow.id);
      const crOk = await apply(woman.user, { leaveTypeId: cri, startDate: criStart, endDate: criEnd, expectedDeliveryDate: edd });
      assert.equal(crOk.ok, true, !crOk.ok ? crOk.error : "");
      assert.equal(Number((await db.leaveRequest.findUniqueOrThrow({ where: { id: crOk.ok ? (crOk.id as string) : "" } })).days), 30);
    });

    await step("Bereavement: relationship required, 3 days per event; Leave Without Pay has no balance check", async () => {
      const brv = policyType("BRV");
      assert.match(refusal(await apply(policyUser, { leaveTypeId: brv, startDate: pw(6), endDate: pw(6, 2), eventDate: today })), /relationship/);
      assert.match(refusal(await apply(policyUser, { leaveTypeId: brv, startDate: pw(6), endDate: pw(6, 3), eventDate: today, relationship: "SPOUSE" })), /gives 3 days/);
      const ok = await apply(policyUser, { leaveTypeId: brv, startDate: pw(6), endDate: pw(6, 2), eventDate: today, relationship: "FATHER_IN_LAW" });
      assert.equal(ok.ok, true, !ok.ok ? ok.error : "");
      assert.equal((await db.leaveRequest.findUniqueOrThrow({ where: { id: ok.ok ? (ok.id as string) : "" } })).relationship, "FATHER_IN_LAW");
      const lop = await apply(policyUser, { leaveTypeId: policyType("LOP"), startDate: pw(7), endDate: pw(7, 4) });
      assert.equal(lop.ok, true, !lop.ok ? lop.error : "");
    });

    await step("Special Leave is one full day a year; interns get Intern Leave only", async () => {
      const spl = policyType("SPL");
      const ok = await apply(policyUser, { leaveTypeId: spl, startDate: pw(8), endDate: pw(8) });
      assert.equal(ok.ok, true, !ok.ok ? ok.error : "");
      assert.match(refusal(await apply(policyUser, { leaveTypeId: spl, startDate: pw(9), endDate: pw(9) })), /no Special Leave left|only .* left/);
      assert.match(refusal(await apply(policyUser, { leaveTypeId: spl, startDate: pw(9), endDate: pw(9), startHalf: "FIRST_HALF", endHalf: "FIRST_HALF" })), /half days|left/);

      const intern = await staff("Intern", { employmentType: "INTERN", dateOfJoining: new Date(`${yearNow}-01-01T00:00:00Z`) });
      assert.match(refusal(await apply(intern.user, { leaveTypeId: policyType("AL"), startDate: pw(1), endDate: pw(1) })), /employment type/);
      assert.match(refusal(await apply(intern.user, { leaveTypeId: policyType("CL"), startDate: pw(1), endDate: pw(1) })), /employment type/);
      assert.match(refusal(await apply(policyUser, { leaveTypeId: policyType("INT"), startDate: pw(1, 1), endDate: pw(1, 1) })), /employment type/);
      if (monthsDone >= 1 && rules.yearOf(rules.addDays(today, -7)) === yearNow) {
        const accrued = await db.leaveBalanceEntry.findMany({ where: { employeeId: intern.emp.id, kind: "ACCRUAL" } });
        assert.equal(accrued.length, 0, "nothing accrued before the first leave action");
        let past = rules.addDays(today, -1);
        while (rules.isWeeklyOff(past) || existingHolidays.has(past)) past = rules.addDays(past, -1);
        assert.equal(rules.yearOf(past), yearNow, "this check needs a working day earlier this year");
        const ok2 = await apply(intern.user, { leaveTypeId: policyType("INT"), startDate: past, endDate: past, startHalf: "FIRST_HALF", endHalf: "FIRST_HALF" });
        assert.equal(ok2.ok, true, !ok2.ok ? ok2.error : "");
        const accrual = await db.leaveBalanceEntry.findMany({ where: { employeeId: intern.emp.id, kind: "ACCRUAL" } });
        assert.equal(accrual.length, monthsDone, "caught up when leave was applied for");
        assert.ok(accrual.every((a) => Number(a.days) === 1 && a.leaveTypeId === policyType("INT")), "interns accrue 1.0 a month of Intern Leave and nothing else");
        assert.equal(await db.leaveBalanceEntry.count({ where: { employeeId: intern.emp.id, leaveTypeId: { in: [policyType("AL"), policyType("CL"), policyType("SPL")] } } }), 0);
      }
    });

    await step("only Admin and HR can run the monthly accrual", async () => {
      assert.equal((await leave.runMonthlyAccrual(empUser as never)).ok, false);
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
