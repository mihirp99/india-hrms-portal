import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * Integration test for onboarding against a REAL database.
 *   npm run test:onboarding
 * Needs the four test users (npm run db:seed). It refuses to run unless DATABASE_URL points at this computer, because it
 * creates and deletes rows. Everything it creates is named "Itest" / "[itest]" and removed at the end; a default template
 * that already existed is left alone. Screens and server actions are covered by the browser walkthrough.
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
  const startedAt = new Date();
  const { db } = await import("../src/lib/db");
  const { createEmployeeRecord, createLoginForEmployee } = await import("../src/modules/employees/service");
  const { addDays, istToday, dbDateToIso, isoToDbDate } = await import("../src/modules/employees/schema");
  const tpl = await import("../src/modules/onboarding/templates");
  const svc = await import("../src/modules/onboarding/service");
  const queries = await import("../src/modules/onboarding/queries");
  const { DEFAULT_TEMPLATE_ITEMS, DEFAULT_TEMPLATE_NAME } = await import("../src/modules/onboarding/defaults");
  const { computeDueDate } = await import("../src/modules/onboarding/rules");
  const { buildWelcomeBody } = await import("../src/modules/onboarding/welcome");
  const { notify } = await import("../src/modules/notifications/service");

  const [hr, admin, finance, staff] = await Promise.all(["hr", "admin", "finance", "staff"].map((n) => db.user.findUniqueOrThrow({ where: { email: `${n}@hrms.test` } })));
  const run = randomUUID().slice(0, 8);
  const created = { users: [] as string[], employees: [] as string[], templates: [] as string[], onboardings: [] as string[] };
  const today = istToday();

  const dept = await db.department.create({ data: { name: `${TAG} Dept ${run}`, code: `O${run.slice(0, 5).toUpperCase()}` } });
  const desig = await db.designation.create({ data: { name: `${TAG} Desig ${run}`, code: `P${run.slice(0, 5).toUpperCase()}` } });
  const loc = await db.location.create({ data: { name: `${TAG} Loc ${run}` } });

  const makeUser = async (label: string, role: "STAFF" | "FINANCE" = "STAFF") => {
    const u = await db.user.create({ data: { email: `itest-ob-${label}-${run}@hrms.test`, name: `${label} Itest`, passwordHash: "x", role } });
    created.users.push(u.id);
    return u;
  };
  const employeeValues = (label: string, joining: string, extra: Record<string, string> = {}) => ({
    firstName: label,
    lastName: "Itest",
    workEmail: `itest-ob-${label.toLowerCase()}-${run}@example.test`,
    dateOfJoining: joining,
    employmentType: "FULL_TIME",
    departmentId: dept.id,
    designationId: desig.id,
    locationId: loc.id,
    ...extra,
  });
  const makeEmployee = async (label: string, joining: string, extra: Record<string, string> = {}) => {
    const result = await createEmployeeRecord(hr, employeeValues(label, joining, extra));
    assert.ok(result.ok, result.ok ? "" : result.error);
    created.employees.push(result.id);
    return result.id;
  };
  const notificationsFor = (userId: string, type: string) => db.notification.count({ where: { userId, type, createdAt: { gte: startedAt }, OR: [{ title: { contains: "Itest" } }, { body: { contains: "Itest" } }] } });

  const standardIdHolder = { id: "" };
  const standardExisted = (await db.onboardingTemplate.findUnique({ where: { name: DEFAULT_TEMPLATE_NAME } })) !== null;

  try {
    const mgrUser = await makeUser("Manager");
    const otherUser = await makeUser("Other");
    const managerEmp = await makeEmployee("Manager", "2024-04-01");
    await db.employee.update({ where: { id: managerEmp }, data: { userId: mgrUser.id } });

    // ------------------------------------------------------------ templates
    await step("the standard Day-1 template is created once, even when asked three times at the same moment", async () => {
      const results = await Promise.all([tpl.ensureDefaultTemplate(hr.id), tpl.ensureDefaultTemplate(hr.id), tpl.ensureDefaultTemplate(hr.id)]);
      assert.equal(new Set(results.map((r) => r.id)).size, 1);
      assert.ok(results.filter((r) => r.created).length <= 1);
      const row = await db.onboardingTemplate.findUniqueOrThrow({ where: { id: results[0].id }, include: { items: { orderBy: { sortOrder: "asc" } } } });
      assert.equal(row.name, DEFAULT_TEMPLATE_NAME);
      assert.equal(row.items.length, DEFAULT_TEMPLATE_ITEMS.length);
      assert.deepEqual(row.items.map((i) => i.sortOrder), DEFAULT_TEMPLATE_ITEMS.map((_, n) => n + 1));
      assert.equal((await tpl.ensureDefaultTemplate(admin.id)).created, false, "idempotent");
      standardIdHolder.id = row.id;
      if (!standardExisted) created.templates.push(row.id);
    });

    const made = await tpl.createTemplate(admin.id, { name: `${TAG} Template ${run}`, description: "Integration test" });
    assert.ok(made.ok);
    const templateId = made.ok ? made.id : "";
    created.templates.push(templateId);

    await step("template names are unique; items are added, reordered, edited and removed with renumbering", async () => {
      const dup = await tpl.createTemplate(admin.id, { name: `${TAG} Template ${run}` });
      assert.equal(dup.ok, false);
      assert.equal((await tpl.setTemplateActive(admin.id, templateId, true)).ok, true, "already active");

      const spec = [
        ["A first", "ADMIN", "-2", "true"],
        ["B second", "HR", "0", "true"],
        ["C third", "FINANCE", "0", "true"],
        ["D manager", "MANAGER", "0", "true"],
        ["E optional", "HR", "3", "false"],
      ];
      for (const [title, ownerRole, dueOffsetDays, isRequired] of spec) {
        const r = await tpl.addTemplateItem(admin.id, templateId, { title: `${TAG} ${title}`, ownerRole, dueOffsetDays, isRequired });
        assert.ok(r.ok, r.ok ? "" : r.error);
      }
      const bad = await tpl.addTemplateItem(admin.id, templateId, { title: "x", ownerRole: "CEO", dueOffsetDays: "0", isRequired: "true" });
      assert.equal(bad.ok, false);

      let items = await db.onboardingTemplateItem.findMany({ where: { templateId }, orderBy: { sortOrder: "asc" } });
      assert.deepEqual(items.map((i) => i.sortOrder), [1, 2, 3, 4, 5]);
      await tpl.moveTemplateItem(admin.id, items[4].id, "up");
      await tpl.moveTemplateItem(admin.id, items[0].id, "up"); // already first: no change
      items = await db.onboardingTemplateItem.findMany({ where: { templateId }, orderBy: { sortOrder: "asc" } });
      assert.deepEqual(items.map((i) => i.title.slice(TAG.length + 1)), ["A first", "B second", "C third", "E optional", "D manager"]);
      await tpl.moveTemplateItem(admin.id, items[4].id, "up");
      await tpl.updateTemplateItem(admin.id, items[3].id, { title: `${TAG} E optional`, ownerRole: "HR", dueOffsetDays: "4", isRequired: "false" });
      items = await db.onboardingTemplateItem.findMany({ where: { templateId }, orderBy: { sortOrder: "asc" } });
      assert.deepEqual(items.map((i) => i.title.slice(TAG.length + 1)), ["A first", "B second", "C third", "D manager", "E optional"]);
      assert.equal(items[4].dueOffsetDays, 4);

      const extra = await tpl.addTemplateItem(admin.id, templateId, { title: `${TAG} F extra`, ownerRole: "HR", dueOffsetDays: "1", isRequired: "true" });
      assert.ok(extra.ok);
      if (extra.ok) await tpl.deleteTemplateItem(admin.id, extra.id);
      items = await db.onboardingTemplateItem.findMany({ where: { templateId }, orderBy: { sortOrder: "asc" } });
      assert.deepEqual(items.map((i) => i.sortOrder), [1, 2, 3, 4, 5]);
      await tpl.updateTemplateItem(admin.id, items[4].id, { title: `${TAG} E optional`, ownerRole: "HR", dueOffsetDays: "3", isRequired: "false" });
    });

    // ------------------------------------------------------------ create onboarding
    const joiningA = addDays(today, 5);
    const joinerA = await makeEmployee("Alpha", joiningA, { reportingManagerId: managerEmp });
    const before = {
      hr: await notificationsFor(hr.id, "onboarding.assigned"),
      admin: await notificationsFor(admin.id, "onboarding.assigned"),
      finance: await notificationsFor(finance.id, "onboarding.assigned"),
      manager: await notificationsFor(mgrUser.id, "onboarding.assigned"),
      staff: await notificationsFor(staff.id, "onboarding.assigned"),
    };
    let onboardingA = "";

    await step("registering a joiner copies the template: due dates from the joining date (weekends not adjusted), owners resolved", async () => {
      const r = await svc.createOnboarding(hr, { employeeId: joinerA, templateId });
      assert.ok(r.ok, r.ok ? "" : r.error);
      if (!r.ok) return;
      onboardingA = r.id;
      created.onboardings.push(r.id);
      assert.equal(r.taskCount, 5);
      assert.equal(r.managerFellBack, false);
      const row = await db.onboarding.findUniqueOrThrow({ where: { id: r.id }, include: { tasks: { orderBy: { sortOrder: "asc" } } } });
      assert.equal(row.status, "NOT_STARTED");
      assert.equal(row.createdById, hr.id);
      assert.deepEqual(row.tasks.map((t) => dbDateToIso(t.dueDate)), [-2, 0, 0, 0, 3].map((n) => computeDueDate(joiningA, n)));
      assert.deepEqual(row.tasks.map((t) => t.ownerRole), ["ADMIN", "HR", "FINANCE", "MANAGER", "HR"]);
      assert.equal(row.tasks[3].assigneeUserId, mgrUser.id);
      assert.ok(row.tasks.slice(0, 3).every((t) => t.assigneeUserId === null));
      assert.deepEqual(row.tasks.map((t) => t.isRequired), [true, true, true, true, false]);
      assert.ok(row.tasks.every((t) => t.status === "PENDING" && t.dueNotifiedAt === null), "due in the future, so no reminder was marked as sent");
    });

    await step("a second onboarding for the same employee is refused (service and database)", async () => {
      const again = await svc.createOnboarding(hr, { employeeId: joinerA, templateId });
      assert.equal(again.ok, false);
      await assert.rejects(db.onboarding.create({ data: { employeeId: joinerA, templateId } }), (e) => codeOf(e) === "P2002");
    });

    await step("owner roles and the manager are notified on creation; unrelated users are not", async () => {
      assert.equal((await notificationsFor(hr.id, "onboarding.assigned")) - before.hr, 1);
      assert.equal((await notificationsFor(admin.id, "onboarding.assigned")) - before.admin, 1);
      assert.equal((await notificationsFor(finance.id, "onboarding.assigned")) - before.finance, 1);
      assert.equal((await notificationsFor(mgrUser.id, "onboarding.assigned")) - before.manager, 1);
      assert.equal((await notificationsFor(staff.id, "onboarding.assigned")) - before.staff, 0);
      const hrNote = await db.notification.findFirstOrThrow({ where: { userId: hr.id, type: "onboarding.assigned", body: { contains: "Alpha" } } });
      assert.equal(hrNote.linkPath, `/modules/onboarding/${onboardingA}`);
      const mgrNote = await db.notification.findFirstOrThrow({ where: { userId: mgrUser.id, type: "onboarding.assigned", body: { contains: "Alpha" } } });
      assert.equal(mgrNote.linkPath, "/modules/onboarding/my-tasks");
    });

    const taskOf = async (title: string) => db.onboardingTask.findFirstOrThrow({ where: { onboardingId: onboardingA, title: { contains: title } } });

    await step("My tasks lists only what belongs to the viewer; the count matches", async () => {
      const mine = await queries.listMyTasks({ id: mgrUser.id, role: "STAFF" });
      assert.deepEqual(mine.pending.map((t) => t.title.slice(TAG.length + 1)), ["D manager"]);
      assert.equal(await queries.countMyOpenTasks({ id: mgrUser.id, role: "STAFF" }), 1);
      assert.equal((await queries.listMyTasks({ id: otherUser.id, role: "STAFF" })).pending.length, 0);
      assert.equal(await queries.countMyOpenTasks({ id: staff.id, role: "STAFF" }), 0);
      const fin = await queries.listMyTasks({ id: finance.id, role: "FINANCE" });
      assert.ok(fin.pending.some((t) => t.title.includes("C third")));
      assert.ok(!fin.pending.some((t) => t.title.includes("B second")), "Finance does not see HR tasks");
      const hrMine = await queries.listMyTasks({ id: hr.id, role: "HR" });
      assert.ok(hrMine.pending.some((t) => t.title.includes("B second")));
      assert.ok(!hrMine.pending.some((t) => t.title.includes("D manager")), "a manager task is not in HR's own list");
    });

    await step("only the task owner, HR or Admin can change a task", async () => {
      const managerTask = await taskOf("D manager");
      const financeTask = await taskOf("C third");
      const hrTask = await taskOf("B second");
      assert.equal((await svc.updateTask({ id: otherUser.id, role: "STAFF" }, managerTask.id, "done")).ok, false, "another staff member");
      assert.equal((await svc.updateTask({ id: staff.id, role: "STAFF" }, hrTask.id, "done")).ok, false);
      assert.equal((await svc.updateTask({ id: finance.id, role: "FINANCE" }, hrTask.id, "done")).ok, false, "Finance cannot do an HR task");
      assert.equal((await svc.updateTask({ id: finance.id, role: "FINANCE" }, managerTask.id, "done")).ok, false, "Finance cannot do a manager task");
      assert.equal((await db.onboardingTask.findUniqueOrThrow({ where: { id: managerTask.id } })).status, "PENDING");

      assert.equal((await svc.updateTask({ id: finance.id, role: "FINANCE" }, financeTask.id, "done", "Bank details received")).ok, true);
      const afterFirst = await db.onboarding.findUniqueOrThrow({ where: { id: onboardingA } });
      assert.equal(afterFirst.status, "IN_PROGRESS", "the first resolved task starts the onboarding");
      assert.ok(afterFirst.startedAt);
      const doneRow = await db.onboardingTask.findUniqueOrThrow({ where: { id: financeTask.id } });
      assert.equal(doneRow.completedById, finance.id);
      assert.equal(doneRow.note, "Bank details received");
      assert.equal((await svc.updateTask(finance, financeTask.id, "done")).ok, false, "already done");
    });

    await step("a manager with the Staff role completes their own task; required tasks cannot be skipped; optional need a reason", async () => {
      const managerTask = await taskOf("D manager");
      const optional = await taskOf("E optional");
      const hrTask = await taskOf("B second");
      assert.equal((await svc.updateTask(hr, hrTask.id, "skip", "not needed")).ok, false, "required");
      assert.equal((await svc.updateTask(hr, optional.id, "skip")).ok, false, "reason needed");
      assert.equal((await svc.updateTask(hr, optional.id, "skip", " ")).ok, false);
      assert.equal((await svc.updateTask({ id: mgrUser.id, role: "STAFF" }, managerTask.id, "done")).ok, true);
      assert.equal((await svc.updateTask({ id: mgrUser.id, role: "STAFF" }, managerTask.id, "reopen")).ok, false, "only HR or Admin reopen");
      assert.equal((await svc.updateTask(hr, managerTask.id, "reopen")).ok, true);
      assert.equal((await svc.updateTask({ id: mgrUser.id, role: "STAFF" }, managerTask.id, "done", "Welcomed on Day 1")).ok, true);
    });

    await step("completion is blocked until every required task is done, then HR is told", async () => {
      const blocked = await svc.completeOnboarding(hr, onboardingA);
      assert.equal(blocked.ok, false);
      assert.match(blocked.ok ? "" : blocked.error, /required/);
      const readyBefore = await notificationsFor(hr.id, "onboarding.ready");
      const completedBefore = await notificationsFor(hr.id, "onboarding.completed");
      assert.equal((await svc.updateTask(admin, (await taskOf("A first")).id, "done")).ok, true);
      const last = await svc.updateTask(hr, (await taskOf("B second")).id, "done");
      assert.ok(last.ok && last.readyToComplete, "the last required task marks it ready");
      assert.equal((await notificationsFor(hr.id, "onboarding.ready")) - readyBefore, 1);

      const done = await svc.completeOnboarding(hr, onboardingA);
      assert.ok(done.ok, done.ok ? "" : done.error);
      const row = await db.onboarding.findUniqueOrThrow({ where: { id: onboardingA }, include: { tasks: true } });
      assert.equal(row.status, "COMPLETED");
      assert.ok(row.completedAt);
      assert.equal(row.tasks.find((t) => t.title.includes("E optional"))?.status, "SKIPPED", "open optional tasks are closed");
      assert.equal((await notificationsFor(hr.id, "onboarding.completed")) - completedBefore, 1);
      assert.equal((await svc.completeOnboarding(hr, onboardingA)).ok, false, "only once");
      assert.equal((await svc.updateTask(admin, (await taskOf("A first")).id, "reopen")).ok, false, "completed onboardings are read-only");
      assert.equal((await svc.cancelOnboarding(hr, onboardingA, "Changed my mind")).ok, false, "a completed onboarding cannot be cancelled");
    });

    await step("with no usable reporting manager the manager tasks go to HR, with an explanation", async () => {
      const joinerB = await makeEmployee("Bravo", addDays(today, 10));
      const r = await svc.createOnboarding(hr, { employeeId: joinerB, templateId });
      assert.ok(r.ok);
      if (!r.ok) return;
      created.onboardings.push(r.id);
      assert.equal(r.managerFellBack, true);
      const task = await db.onboardingTask.findFirstOrThrow({ where: { onboardingId: r.id, title: { contains: "D manager" } } });
      assert.equal(task.ownerRole, "HR");
      assert.equal(task.assigneeUserId, null);
      assert.match(task.description ?? "", /HR owns this task/);
      // An exited manager is not usable either.
      const joinerC = await makeEmployee("Charlie", addDays(today, 10), { reportingManagerId: managerEmp });
      await db.employee.update({ where: { id: managerEmp }, data: { status: "EXITED", dateOfLeaving: new Date("2026-12-01T00:00:00Z") } });
      const c = await svc.createOnboarding(hr, { employeeId: joinerC, templateId });
      assert.ok(c.ok && c.managerFellBack);
      if (c.ok) created.onboardings.push(c.id);
      await db.employee.update({ where: { id: managerEmp }, data: { status: "ACTIVE", dateOfLeaving: null } });
    });

    await step("cancelling needs a reason, closes the tasks for everybody, and can be reversed", async () => {
      const b = await db.onboarding.findFirstOrThrow({ where: { employee: { workEmail: { contains: `bravo-${run}` } } }, include: { tasks: true } });
      assert.equal((await svc.cancelOnboarding(hr, b.id, "  ")).ok, false);
      assert.equal((await svc.cancelOnboarding(hr, b.id, "Offer withdrawn")).ok, true);
      assert.equal((await svc.updateTask(hr, b.tasks[0].id, "done")).ok, false, "cancelled onboardings are closed");
      const mine = await queries.listMyTasks({ id: hr.id, role: "HR" });
      assert.ok(!mine.pending.some((t) => t.onboardingId === b.id), "cancelled tasks disappear from My tasks");
      assert.equal((await svc.cancelOnboarding(hr, b.id, "Again")).ok, false);
      assert.equal((await svc.reopenOnboarding(hr, b.id)).ok, true);
      assert.equal((await db.onboarding.findUniqueOrThrow({ where: { id: b.id } })).status, "NOT_STARTED");
    });

    await step("tasks already due when the checklist is created are announced once; the daily reminder never repeats them", async () => {
      const joinerD = await makeEmployee("Delta", today);
      const r = await svc.createOnboarding(hr, { employeeId: joinerD, templateId });
      assert.ok(r.ok);
      if (!r.ok) return;
      created.onboardings.push(r.id);
      const tasks = await db.onboardingTask.findMany({ where: { onboardingId: r.id }, orderBy: { sortOrder: "asc" } });
      assert.deepEqual(tasks.map((t) => t.dueNotifiedAt !== null), [true, true, true, true, false], "due today or earlier -> announced; the +3 day task is not");
      const hrBefore = await notificationsFor(hr.id, "onboarding.due");
      await svc.sendDueReminders();
      assert.equal((await notificationsFor(hr.id, "onboarding.due")) - hrBefore, 0, "nothing new is due: the creation notice already covered the tasks due today");
      // Make the +3 day task due today: exactly one reminder, to HR (its owner role), and never twice.
      const later = tasks[4];
      await db.onboardingTask.update({ where: { id: later.id }, data: { dueDate: isoToDbDate(today), dueNotifiedAt: null } });
      const first = await svc.sendDueReminders();
      assert.ok(first.tasks >= 1);
      const hrDue = await db.notification.findFirstOrThrow({ where: { userId: hr.id, type: "onboarding.due", createdAt: { gte: startedAt }, body: { contains: "Delta" } }, orderBy: { createdAt: "desc" } });
      assert.match(hrDue.body, /E optional/);
      const second = await svc.sendDueReminders();
      assert.equal(second.tasks, 0, "idempotent");
      assert.equal((await db.onboardingTask.findUniqueOrThrow({ where: { id: later.id } })).dueNotifiedAt !== null, true);
      // Concurrent runs claim each task once.
      await db.onboardingTask.update({ where: { id: later.id }, data: { dueNotifiedAt: null } });
      const [x, y] = await Promise.all([svc.sendDueReminders(), svc.sendDueReminders()]);
      assert.equal(x.tasks + y.tasks, 1);
    });

    await step("an overdue task is flagged on the dashboard query, and closed onboardings are not", async () => {
      const dash = await queries.getDashboard({ status: "open", when: "any" }, today);
      assert.ok(dash.cards.open >= 2);
      const before = dash.cards.overdue;
      const open = await db.onboarding.findFirstOrThrow({ where: { employee: { workEmail: { contains: `delta-${run}` } } }, include: { tasks: true } });
      const target = open.tasks.find((t) => t.title.includes("B second"));
      assert.ok(target);
      const alreadyOverdue = open.tasks.filter((t) => t.status === "PENDING" && dbDateToIso(t.dueDate) < today).length;
      await db.onboardingTask.update({ where: { id: target.id }, data: { dueDate: isoToDbDate(addDays(today, -3)) } });
      const after = await queries.getDashboard({ status: "open", when: "any" }, today);
      assert.equal(after.cards.overdue, before + 1);
      assert.ok(after.overdueTasks.some((t) => t.id === target.id));
      const delta = after.joiners.find((j) => j.id === open.id);
      assert.equal(delta?.overdue, alreadyOverdue + 1);
      assert.ok(after.cards.thisWeek >= 1);
      const completed = await queries.getDashboard({ status: "COMPLETED", when: "any" }, today);
      assert.ok(completed.joiners.some((j) => j.id === onboardingA));
      assert.ok(completed.joiners.every((j) => j.overdue === 0));
    });

    await step("the welcome message never contains the temporary password", async () => {
      const joinerE = await makeEmployee("Echo", addDays(today, 2), { personalEmail: `itest-echo-${run}@example.test` });
      const login = await createLoginForEmployee(hr, joinerE, "STAFF");
      assert.ok(login.ok);
      if (!login.ok) return;
      created.users.push(login.userId);
      const body = buildWelcomeBody({ firstName: "Echo", joiningDateText: "soon", workEmail: login.userEmail, managerName: null, portalUrl: "https://team.solidcam.in" });
      await notify({ userId: login.userId, type: "onboarding.welcome", title: "Welcome to SolidCAM India", body, linkPath: "/", email: true });
      const mails = await db.emailOutbox.findMany({ where: { toUserId: login.userId } });
      assert.equal(mails.length, 1);
      assert.equal(mails[0].toEmail, login.userEmail);
      for (const text of [mails[0].bodyText, mails[0].bodyHtml ?? "", mails[0].subject]) assert.ok(!text.includes(login.tempPassword), "password leaked into the email");
      const notification = await db.notification.findFirstOrThrow({ where: { userId: login.userId, type: "onboarding.welcome" } });
      assert.ok(!notification.body.includes(login.tempPassword) && !notification.title.includes(login.tempPassword));
      const audits = JSON.stringify(await db.auditLog.findMany({ where: { entityId: { in: [joinerE, login.userId] } } }));
      assert.ok(!audits.includes(login.tempPassword), "password leaked into the audit trail");
      const user = await db.user.findUniqueOrThrow({ where: { id: login.userId } });
      assert.equal(user.mustChangePassword, true);
      assert.notEqual(user.passwordHash, login.tempPassword);
      // The login task is completed by the wizard when it created the login.
      const r = await svc.createOnboarding(hr, { employeeId: joinerE, templateId: standardIdHolder.id, portalLoginCreated: true });
      assert.ok(r.ok, r.ok ? "" : r.error);
      if (!r.ok) return;
      created.onboardings.push(r.id);
      const loginTask = await db.onboardingTask.findFirstOrThrow({ where: { onboardingId: r.id, title: { contains: "portal login" } } });
      assert.equal(loginTask.status, "DONE");
      assert.equal((await db.onboarding.findUniqueOrThrow({ where: { id: r.id } })).status, "IN_PROGRESS");
    });

    await step("templates: a used template cannot be deleted, only deactivated; an unused one can", async () => {
      assert.equal((await tpl.deleteTemplate(admin.id, templateId)).ok, false);
      assert.equal((await tpl.setTemplateActive(admin.id, templateId, false)).ok, true);
      const inactive = await svc.createOnboarding(hr, { employeeId: await makeEmployee("Foxtrot", addDays(today, 8)), templateId });
      assert.equal(inactive.ok, false, "an inactive template cannot start an onboarding");
      assert.equal((await tpl.setDefaultTemplate(admin.id, templateId)).ok, false, "an inactive template cannot be the default");
      assert.equal((await tpl.setTemplateActive(admin.id, templateId, true)).ok, true);
      const spare = await tpl.createTemplate(admin.id, { name: `${TAG} Spare ${run}` });
      assert.ok(spare.ok);
      if (!spare.ok) return;
      assert.equal((await tpl.setTemplateActive(admin.id, spare.id, false)).ok, true);
      assert.equal((await tpl.setTemplateActive(admin.id, spare.id, true)).ok, false, "a template with no tasks cannot be activated");
      assert.equal((await tpl.deleteTemplate(admin.id, spare.id)).ok, true);
      assert.equal(await db.onboardingTemplate.count({ where: { id: spare.id } }), 0);
    });

    await step("everything is audited and the audit trail holds no notes or passwords", async () => {
      const actions = (await db.auditLog.findMany({ where: { action: { startsWith: "onboarding." }, createdAt: { gte: startedAt } }, select: { action: true } })).map((a) => a.action);
      for (const wanted of ["onboarding.created", "onboarding.task_done", "onboarding.task_reopened", "onboarding.completed", "onboarding.cancelled", "onboarding.reopened", "onboarding.template_created", "onboarding.template_item_added", "onboarding.template_item_moved", "onboarding.template_deleted"]) {
        assert.ok(actions.includes(wanted), `missing audit action ${wanted}`);
      }
      const dump = JSON.stringify(await db.auditLog.findMany({ where: { action: { startsWith: "onboarding." }, createdAt: { gte: startedAt } }, select: { detail: true } }));
      assert.ok(!dump.includes("Bank details received") && !dump.includes("Welcomed on Day 1") && !dump.includes("Offer withdrawn"), "notes and reasons must not be copied into audit details");
    });

  } finally {
    const onboardingIds = (await db.onboarding.findMany({ where: { employeeId: { in: created.employees } }, select: { id: true } })).map((o) => o.id);
    const taskIds = (await db.onboardingTask.findMany({ where: { onboardingId: { in: onboardingIds } }, select: { id: true } })).map((t) => t.id);
    await db.auditLog.deleteMany({ where: { entityId: { in: [...onboardingIds, ...taskIds, ...created.templates, ...created.employees, ...created.users] } } });
    await db.notification.deleteMany({ where: { createdAt: { gte: startedAt }, type: { startsWith: "onboarding." }, OR: [{ title: { contains: "Itest" } }, { body: { contains: "Itest" } }] } });
    await db.emailOutbox.deleteMany({ where: { OR: [{ toUserId: { in: created.users } }, { toEmail: { contains: `itest-` } }] } });
    await db.employee.deleteMany({ where: { id: { in: created.employees } } });
    await db.user.deleteMany({ where: { id: { in: created.users } } });
    await db.onboardingTemplate.deleteMany({ where: { id: { in: created.templates } } });
    await db.department.deleteMany({ where: { id: dept.id } });
    await db.designation.deleteMany({ where: { id: desig.id } });
    await db.location.deleteMany({ where: { id: loc.id } });
    await db.$disconnect();
  }
  console.log(`\nOnboarding integration test: ${passed} steps passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
