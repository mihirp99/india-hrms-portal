import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DEFAULT_TEMPLATE_ITEMS } from "./defaults";
import { onboardingHref, parseOnboardingFilters, statusesFor } from "./filters";
import {
  PORTAL_LOGIN_TASK_TITLE,
  buildTasks,
  canActOnTask,
  checkCancel,
  checkCompletion,
  checkJoinerEligible,
  checkTaskAction,
  computeDueDate,
  countOverdue,
  daysBetween,
  dueLabel,
  groupByDueDate,
  isTaskForViewer,
  moveItem,
  nextSortOrder,
  offsetLabel,
  renumber,
  resolveRecipients,
  resolveTaskOwner,
  sortTemplateItems,
  statusAfterTaskChange,
  summarizeProgress,
  taskState,
  weekRange,
  type ManagerInfo,
  type OwnerRole,
  type TemplateItemInput,
} from "./rules";
import { cancelReasonSchema, joinerOptionsSchema, templateItemSchema, templateSchema } from "./schema";
import { WELCOME_TITLE, buildWelcomeBody, cleanWelcomeDraft, fillWelcomeTemplate } from "./welcome";

const goodManager: ManagerInfo = { userId: "mgr-user", userActive: true, employeeStatus: "ACTIVE" };

describe("due dates", () => {
  it("adds the offset to the joining date", () => {
    assert.equal(computeDueDate("2026-12-21", 0), "2026-12-21");
    assert.equal(computeDueDate("2026-12-21", 7), "2026-12-28");
    assert.equal(computeDueDate("2026-12-21", -3), "2026-12-18");
  });

  it("does NOT move weekends: a Sunday stays a Sunday", () => {
    // 2026-12-21 is a Monday. One day before is Sunday, six days after is Sunday, and neither is adjusted.
    assert.equal(new Date("2026-12-21T00:00:00Z").getUTCDay(), 1);
    assert.equal(computeDueDate("2026-12-21", -1), "2026-12-20");
    assert.equal(new Date("2026-12-20T00:00:00Z").getUTCDay(), 0);
    assert.equal(computeDueDate("2026-12-21", 5), "2026-12-26");
    assert.equal(new Date("2026-12-26T00:00:00Z").getUTCDay(), 6);
  });

  it("crosses month and year ends and leap days", () => {
    assert.equal(computeDueDate("2026-12-30", 3), "2027-01-02");
    assert.equal(computeDueDate("2027-01-01", -1), "2026-12-31");
    assert.equal(computeDueDate("2028-02-28", 1), "2028-02-29");
    assert.equal(computeDueDate("2027-02-28", 1), "2027-03-01");
  });

  it("rejects an invalid date or an offset out of range", () => {
    assert.throws(() => computeDueDate("2026-02-30", 0));
    assert.throws(() => computeDueDate("not-a-date", 0));
    assert.throws(() => computeDueDate("2026-12-21", 1.5));
    assert.throws(() => computeDueDate("2026-12-21", 1000));
    assert.throws(() => computeDueDate("2026-12-21", -1000));
  });

  it("counts days and words them", () => {
    assert.equal(daysBetween("2026-12-16", "2026-12-19"), 3);
    assert.equal(daysBetween("2026-12-19", "2026-12-16"), -3);
    assert.equal(offsetLabel(0), "Joining day");
    assert.equal(offsetLabel(-1), "1 day before joining");
    assert.equal(offsetLabel(7), "7 days after joining");
    assert.equal(dueLabel("2026-12-16", "2026-12-16"), "Due today");
    assert.equal(dueLabel("2026-12-14", "2026-12-16"), "2 days overdue");
    assert.equal(dueLabel("2026-12-17", "2026-12-16"), "Due in 1 day");
  });

  it("finds the Monday to Sunday week", () => {
    assert.deepEqual(weekRange("2026-12-16"), { from: "2026-12-14", to: "2026-12-20" }); // Wednesday
    assert.deepEqual(weekRange("2026-12-14"), { from: "2026-12-14", to: "2026-12-20" }); // Monday
    assert.deepEqual(weekRange("2026-12-20"), { from: "2026-12-14", to: "2026-12-20" }); // Sunday
  });
});

const items: TemplateItemInput[] = [
  { id: "c", sortOrder: 3, title: "Third", description: null, ownerRole: "HR", dueOffsetDays: 0, isRequired: true },
  { id: "a", sortOrder: 1, title: "First", description: "Do it", ownerRole: "ADMIN", dueOffsetDays: -3, isRequired: true },
  { id: "b", sortOrder: 2, title: "Second", description: null, ownerRole: "MANAGER", dueOffsetDays: 7, isRequired: false },
];

describe("template item ordering", () => {
  it("sorts by order, then title, without changing the input", () => {
    const copy = [...items];
    assert.deepEqual(sortTemplateItems(items).map((i) => i.id), ["a", "b", "c"]);
    assert.deepEqual(items, copy);
    const tie = [
      { id: "2", sortOrder: 1, title: "Beta" },
      { id: "1", sortOrder: 1, title: "Alpha" },
    ];
    assert.deepEqual(sortTemplateItems(tie).map((i) => i.title), ["Alpha", "Beta"]);
  });

  it("moves an item up or down and stops at the ends", () => {
    assert.deepEqual(moveItem(items, "b", "up"), ["b", "a", "c"]);
    assert.deepEqual(moveItem(items, "b", "down"), ["a", "c", "b"]);
    assert.deepEqual(moveItem(items, "a", "up"), ["a", "b", "c"]);
    assert.deepEqual(moveItem(items, "c", "down"), ["a", "b", "c"]);
    assert.deepEqual(moveItem(items, "missing", "up"), ["a", "b", "c"]);
  });

  it("renumbers from 1 and picks the next free order", () => {
    assert.deepEqual(renumber(["x", "y"]), [{ id: "x", sortOrder: 1 }, { id: "y", sortOrder: 2 }]);
    assert.equal(nextSortOrder(items), 4);
    assert.equal(nextSortOrder([]), 1);
  });

  it("keeps the standard template in a sensible order: before joining first, check-in last", () => {
    const offsets = DEFAULT_TEMPLATE_ITEMS.map((i) => i.dueOffsetDays);
    assert.ok(DEFAULT_TEMPLATE_ITEMS.length >= 9);
    assert.equal(DEFAULT_TEMPLATE_ITEMS.at(-1)?.dueOffsetDays, 7);
    assert.ok(Math.min(...offsets) < 0);
    assert.ok(DEFAULT_TEMPLATE_ITEMS.some((i) => i.title === PORTAL_LOGIN_TASK_TITLE));
    for (const role of ["ADMIN", "HR", "FINANCE", "MANAGER"] as OwnerRole[]) assert.ok(DEFAULT_TEMPLATE_ITEMS.some((i) => i.ownerRole === role), `no ${role} task`);
    assert.equal(new Set(DEFAULT_TEMPLATE_ITEMS.map((i) => i.title)).size, DEFAULT_TEMPLATE_ITEMS.length);
  });
});

describe("owner resolution", () => {
  it("keeps non-manager roles and gives no assignee", () => {
    for (const role of ["ADMIN", "HR", "FINANCE"] as const) {
      assert.deepEqual(resolveTaskOwner({ ownerRole: role, manager: goodManager }), { ownerRole: role, assigneeUserId: null, fellBack: false });
    }
  });

  it("sends MANAGER tasks to the reporting manager's login", () => {
    assert.deepEqual(resolveTaskOwner({ ownerRole: "MANAGER", manager: goodManager }), { ownerRole: "MANAGER", assigneeUserId: "mgr-user", fellBack: false });
  });

  it("falls back to HR without a usable manager", () => {
    const hr = { ownerRole: "HR", assigneeUserId: null, fellBack: true };
    assert.deepEqual(resolveTaskOwner({ ownerRole: "MANAGER", manager: null }), hr);
    assert.deepEqual(resolveTaskOwner({ ownerRole: "MANAGER", manager: { ...goodManager, userId: null } }), hr);
    assert.deepEqual(resolveTaskOwner({ ownerRole: "MANAGER", manager: { ...goodManager, userActive: false } }), hr);
    assert.deepEqual(resolveTaskOwner({ ownerRole: "MANAGER", manager: { ...goodManager, employeeStatus: "EXITED" } }), hr);
    assert.deepEqual(resolveTaskOwner({ ownerRole: "MANAGER", manager: goodManager, joinerUserId: "mgr-user" }), hr);
  });

  it("resolves who is told about which tasks", () => {
    const tasks = [
      { id: "t1", ownerRole: "HR" as const, assigneeUserId: null },
      { id: "t2", ownerRole: "ADMIN" as const, assigneeUserId: null },
      { id: "t3", ownerRole: "MANAGER" as const, assigneeUserId: "mgr" },
      { id: "t4", ownerRole: "HR" as const, assigneeUserId: null },
      { id: "t5", ownerRole: "MANAGER" as const, assigneeUserId: null },
    ];
    const map = resolveRecipients(tasks, { HR: ["hr1", "hr2", "hr1"], ADMIN: ["adm"] });
    assert.deepEqual(map.get("hr1"), ["t1", "t4"]);
    assert.deepEqual(map.get("hr2"), ["t1", "t4"]);
    assert.deepEqual(map.get("adm"), ["t2"]);
    assert.deepEqual(map.get("mgr"), ["t3"]);
    assert.equal(map.size, 4, "an unassigned MANAGER task reaches nobody");
    assert.equal(resolveRecipients(tasks, {}).size, 1);
  });
});

describe("generating tasks", () => {
  it("copies the template in order with due dates from the joining date", () => {
    const tasks = buildTasks({ items, joiningDate: "2026-12-21", manager: goodManager });
    assert.deepEqual(tasks.map((t) => [t.sortOrder, t.title, t.dueDate, t.ownerRole, t.assigneeUserId, t.isRequired]), [
      [1, "First", "2026-12-18", "ADMIN", null, true],
      [2, "Second", "2026-12-28", "MANAGER", "mgr-user", false],
      [3, "Third", "2026-12-21", "HR", null, true],
    ]);
    assert.ok(tasks.every((t) => t.status === "PENDING" && t.note === null && !t.managerFallback));
  });

  it("explains a manager fallback on the task", () => {
    const tasks = buildTasks({ items, joiningDate: "2026-12-21", manager: null });
    const second = tasks.find((t) => t.title === "Second");
    assert.equal(second?.ownerRole, "HR");
    assert.equal(second?.managerFallback, true);
    assert.match(second?.description ?? "", /HR owns this task/);
  });

  it("marks the portal login task done when the wizard created the login", () => {
    const withLogin = buildTasks({ items: DEFAULT_TEMPLATE_ITEMS.map((i, n) => ({ ...i, id: String(n), sortOrder: n + 1, description: i.description })), joiningDate: "2026-12-21", manager: goodManager, portalLoginCreated: true });
    const done = withLogin.filter((t) => t.status === "DONE");
    assert.deepEqual(done.map((t) => t.title), [PORTAL_LOGIN_TASK_TITLE]);
    const without = buildTasks({ items: DEFAULT_TEMPLATE_ITEMS.map((i, n) => ({ ...i, id: String(n), sortOrder: n + 1, description: i.description })), joiningDate: "2026-12-21", manager: goodManager });
    assert.ok(without.every((t) => t.status === "PENDING"));
  });

  it("renumbers gaps in the template order", () => {
    const gappy = [{ ...items[0], sortOrder: 40 }, { ...items[1], sortOrder: 5 }];
    assert.deepEqual(buildTasks({ items: gappy, joiningDate: "2026-12-21", manager: null }).map((t) => t.sortOrder), [1, 2]);
  });
});

describe("progress", () => {
  const t = (status: "PENDING" | "DONE" | "SKIPPED", isRequired: boolean, dueDate = "2026-12-20") => ({ status, isRequired, dueDate });

  it("counts done and skipped as progress", () => {
    const p = summarizeProgress([t("DONE", true), t("SKIPPED", false), t("PENDING", true), t("PENDING", false)]);
    assert.deepEqual(p, { total: 4, done: 1, skipped: 1, pending: 2, percent: 50, requiredTotal: 2, requiredDone: 1, requiredPending: 1 });
  });

  it("handles no tasks, all done and rounding", () => {
    assert.equal(summarizeProgress([]).percent, 0);
    assert.equal(summarizeProgress([t("DONE", true), t("DONE", true)]).percent, 100);
    assert.equal(summarizeProgress([t("DONE", true), t("PENDING", true), t("PENDING", true)]).percent, 33);
    assert.equal(summarizeProgress([t("DONE", true), t("DONE", true), t("PENDING", true)]).percent, 67);
  });

  it("tells overdue, due today and upcoming apart", () => {
    const today = "2026-12-16";
    assert.equal(taskState(t("PENDING", true, "2026-12-15"), today), "overdue");
    assert.equal(taskState(t("PENDING", true, "2026-12-16"), today), "due-today");
    assert.equal(taskState(t("PENDING", true, "2026-12-17"), today), "upcoming");
    assert.equal(taskState(t("DONE", true, "2026-12-01"), today), "done");
    assert.equal(taskState(t("SKIPPED", false, "2026-12-01"), today), "skipped");
    assert.equal(countOverdue([t("PENDING", true, "2026-12-01"), t("DONE", true, "2026-12-01"), t("PENDING", true, "2026-12-30")], today), 1);
  });

  it("groups tasks by due date, earliest first, keeping checklist order inside a day", () => {
    const groups = groupByDueDate([
      { dueDate: "2026-12-21", sortOrder: 3, id: "c" },
      { dueDate: "2026-12-18", sortOrder: 1, id: "a" },
      { dueDate: "2026-12-21", sortOrder: 2, id: "b" },
    ]);
    assert.deepEqual(groups.map((g) => [g.dueDate, g.tasks.map((x) => x.id)]), [["2026-12-18", ["a"]], ["2026-12-21", ["b", "c"]]]);
  });

  it("starts an onboarding when the first task is resolved", () => {
    assert.equal(statusAfterTaskChange("NOT_STARTED", true), "IN_PROGRESS");
    assert.equal(statusAfterTaskChange("NOT_STARTED", false), "NOT_STARTED");
    assert.equal(statusAfterTaskChange("COMPLETED", true), "COMPLETED");
  });
});

describe("who may act on a task", () => {
  const hrTask = { ownerRole: "HR" as const, assigneeUserId: null };
  const financeTask = { ownerRole: "FINANCE" as const, assigneeUserId: null };
  const managerTask = { ownerRole: "MANAGER" as const, assigneeUserId: "mgr-user" };

  it("lets Admin and HR act on everything", () => {
    for (const role of ["ADMIN", "HR"] as const) for (const task of [hrTask, financeTask, managerTask]) assert.equal(canActOnTask({ id: "x", role }, task), true);
  });

  it("lets Finance act on Finance tasks only", () => {
    assert.equal(canActOnTask({ id: "f", role: "FINANCE" }, financeTask), true);
    assert.equal(canActOnTask({ id: "f", role: "FINANCE" }, hrTask), false);
    assert.equal(canActOnTask({ id: "f", role: "FINANCE" }, managerTask), false);
  });

  it("lets only the assigned manager (any portal role) act on a manager task", () => {
    assert.equal(canActOnTask({ id: "mgr-user", role: "STAFF" }, managerTask), true);
    assert.equal(canActOnTask({ id: "other", role: "STAFF" }, managerTask), false);
    assert.equal(canActOnTask({ id: "mgr-user", role: "FINANCE" }, financeTask), true, "a Finance user is also allowed through their role");
    assert.equal(canActOnTask({ id: "s", role: "STAFF" }, hrTask), false);
    assert.equal(canActOnTask({ id: "s", role: "STAFF" }, financeTask), false);
  });

  it("lists in My tasks only what belongs to the viewer", () => {
    assert.equal(isTaskForViewer({ id: "mgr-user", role: "STAFF" }, managerTask), true);
    assert.equal(isTaskForViewer({ id: "x", role: "STAFF" }, managerTask), false);
    assert.equal(isTaskForViewer({ id: "x", role: "HR" }, managerTask), false, "HR can act on it but it is not in their own list");
    assert.equal(isTaskForViewer({ id: "x", role: "HR" }, hrTask), true);
    assert.equal(isTaskForViewer({ id: "x", role: "STAFF" }, hrTask), false);
  });

  const pending = { status: "PENDING" as const, isRequired: true, ...managerTask };

  it("checks a task action", () => {
    const base = { viewer: { id: "mgr-user", role: "STAFF" as const }, task: pending, onboardingStatus: "IN_PROGRESS" as const };
    assert.deepEqual(checkTaskAction({ ...base, action: "done" }), { ok: true });
    assert.equal(checkTaskAction({ ...base, viewer: { id: "other", role: "STAFF" }, action: "done" }).ok, false);
    const skipRequired = checkTaskAction({ ...base, action: "skip", note: "not needed" });
    assert.equal(skipRequired.ok, false);
    assert.match(skipRequired.ok ? "" : skipRequired.error, /required/);
    const optional = { ...base, task: { ...pending, isRequired: false } };
    assert.equal(checkTaskAction({ ...optional, action: "skip" }).ok, false, "a skip needs a reason");
    assert.equal(checkTaskAction({ ...optional, action: "skip", note: "  " }).ok, false);
    assert.deepEqual(checkTaskAction({ ...optional, action: "skip", note: "Remote joiner" }), { ok: true });
    assert.equal(checkTaskAction({ ...base, action: "done", note: "x".repeat(501) }).ok, false);
  });

  it("refuses changes on closed onboardings and on tasks that are already resolved", () => {
    const base = { viewer: { id: "adm", role: "ADMIN" as const }, task: pending };
    assert.equal(checkTaskAction({ ...base, onboardingStatus: "COMPLETED", action: "done" }).ok, false);
    assert.equal(checkTaskAction({ ...base, onboardingStatus: "CANCELLED", action: "done" }).ok, false);
    assert.equal(checkTaskAction({ ...base, onboardingStatus: "IN_PROGRESS", action: "done", task: { ...pending, status: "DONE" } }).ok, false);
  });

  it("lets only Admin and HR reopen, and only a resolved task", () => {
    const done = { ...pending, status: "DONE" as const };
    assert.equal(checkTaskAction({ viewer: { id: "mgr-user", role: "STAFF" }, task: done, onboardingStatus: "IN_PROGRESS", action: "reopen" }).ok, false);
    assert.deepEqual(checkTaskAction({ viewer: { id: "hr", role: "HR" }, task: done, onboardingStatus: "IN_PROGRESS", action: "reopen" }), { ok: true });
    assert.equal(checkTaskAction({ viewer: { id: "hr", role: "HR" }, task: pending, onboardingStatus: "IN_PROGRESS", action: "reopen" }).ok, false);
  });
});

describe("completing and cancelling", () => {
  const t = (status: "PENDING" | "DONE" | "SKIPPED", isRequired: boolean) => ({ status, isRequired, dueDate: "2026-12-20" });

  it("needs every required task DONE (skipped is not enough)", () => {
    assert.equal(checkCompletion("IN_PROGRESS", [t("DONE", true), t("PENDING", true)]).ok, false);
    assert.equal(checkCompletion("IN_PROGRESS", [t("DONE", true), t("PENDING", true)]).requiredPending, 1);
    assert.equal(checkCompletion("IN_PROGRESS", [t("DONE", true), t("SKIPPED", true)]).ok, false, "a required task cannot be skipped into completion");
    assert.equal(checkCompletion("IN_PROGRESS", [t("DONE", true), t("DONE", true)]).ok, true);
  });

  it("lets optional tasks stay open and reports them", () => {
    const result = checkCompletion("NOT_STARTED", [t("DONE", true), t("PENDING", false), t("SKIPPED", false)]);
    assert.equal(result.ok, true);
    assert.equal(result.optionalPending, 1);
  });

  it("refuses an empty, completed or cancelled onboarding", () => {
    assert.equal(checkCompletion("IN_PROGRESS", []).ok, false);
    assert.equal(checkCompletion("COMPLETED", [t("DONE", true)]).ok, false);
    assert.equal(checkCompletion("CANCELLED", [t("DONE", true)]).ok, false);
  });

  it("needs a reason to cancel and only open onboardings can be cancelled", () => {
    assert.deepEqual(checkCancel("IN_PROGRESS", "Offer withdrawn"), { ok: true });
    assert.equal(checkCancel("NOT_STARTED", "  ").ok, false);
    assert.equal(checkCancel("NOT_STARTED", "ab").ok, false);
    assert.equal(checkCancel("NOT_STARTED", "x".repeat(301)).ok, false);
    assert.equal(checkCancel("COMPLETED", "Offer withdrawn").ok, false);
    assert.equal(checkCancel("CANCELLED", "Offer withdrawn").ok, false);
  });

  it("accepts only active employees without an onboarding", () => {
    assert.deepEqual(checkJoinerEligible({ employeeStatus: "ACTIVE", hasOnboarding: false }), { ok: true });
    assert.equal(checkJoinerEligible({ employeeStatus: "ACTIVE", hasOnboarding: true }).ok, false);
    assert.equal(checkJoinerEligible({ employeeStatus: "EXITED", hasOnboarding: false }).ok, false);
    assert.equal(checkJoinerEligible({ employeeStatus: "ON_NOTICE", hasOnboarding: false }).ok, false);
  });
});

describe("input validation", () => {
  it("validates templates and items", () => {
    assert.equal(templateSchema.safeParse({ name: " Intern   Day-1 ", description: "" }).data?.name, "Intern Day-1");
    assert.equal(templateSchema.safeParse({ name: "x" }).success, false);
    const ok = templateItemSchema.safeParse({ title: "Hand over the laptop", ownerRole: "ADMIN", dueOffsetDays: "-2", isRequired: true });
    assert.equal(ok.success, true);
    assert.equal(ok.data?.dueOffsetDays, -2);
    assert.equal(templateItemSchema.safeParse({ title: "Hand over the laptop", ownerRole: "CEO", dueOffsetDays: "0", isRequired: true }).success, false);
    assert.equal(templateItemSchema.safeParse({ title: "Hand over the laptop", ownerRole: "HR", dueOffsetDays: "1.5", isRequired: true }).success, false);
    assert.equal(templateItemSchema.safeParse({ title: "Hand over the laptop", ownerRole: "HR", dueOffsetDays: "9999", isRequired: true }).success, false);
    assert.equal(templateItemSchema.safeParse({ title: "Hand over the laptop", ownerRole: "HR", dueOffsetDays: "", isRequired: true }).success, false, "an empty offset is not silently read as 0");
    assert.equal(templateItemSchema.safeParse({ title: "Hand over the laptop", ownerRole: "HR", dueOffsetDays: "abc", isRequired: true }).success, false);
  });

  it("validates the wizard options", () => {
    const id = "123e4567-e89b-42d3-a456-426614174000";
    assert.equal(joinerOptionsSchema.safeParse({ mode: "new", templateId: id, createLogin: true, loginRole: "STAFF", sendWelcome: true }).success, true);
    assert.equal(joinerOptionsSchema.safeParse({ mode: "other", templateId: id, createLogin: false, sendWelcome: false }).success, false);
    assert.equal(joinerOptionsSchema.safeParse({ mode: "existing", templateId: "nope", createLogin: false, sendWelcome: false }).success, false);
    assert.equal(cancelReasonSchema.safeParse("  ").success, false);
  });
});

describe("welcome message", () => {
  it("says the account exists and that HR shares the password separately, without containing one", () => {
    const body = buildWelcomeBody({ firstName: "Asha", joiningDateText: "21 Dec 2026", workEmail: "asha@example.test", managerName: "Meera Shah", portalUrl: "https://team.solidcam.in" });
    assert.match(body, /Asha/);
    assert.match(body, /asha@example\.test/);
    assert.match(body, /https:\/\/team\.solidcam\.in/);
    assert.match(body, /separately/);
    assert.match(body, /Meera Shah/);
    assert.equal(WELCOME_TITLE.includes("assword"), false);
    assert.doesNotMatch(body, /Temporary password:/i);
  });

  it("fills placeholders and refuses a password in the edited welcome email", () => {
    const filled = fillWelcomeTemplate("Hello {{firstName}}, joining {{joiningDate}}.", { firstName: "Asha", joiningDateText: "21 Dec 2026", workEmail: "asha@example.test", portalUrl: "https://team.solidcam.in" });
    assert.equal(filled, "Hello Asha, joining 21 Dec 2026.");
    assert.equal("error" in cleanWelcomeDraft("Welcome", "Hello Asha, we are glad you are joining. HR will share access separately."), false);
    assert.match(("error" in cleanWelcomeDraft("Welcome", "Your temporary password: Secret123") ? (cleanWelcomeDraft("Welcome", "Your temporary password: Secret123") as { error: string }).error : ""), /password/i);
  });
});

describe("dashboard filters", () => {
  it("falls back to safe defaults", () => {
    assert.deepEqual(parseOnboardingFilters({}), { status: "open", when: "any" });
    assert.deepEqual(parseOnboardingFilters({ status: "<script>", when: "tomorrow" }), { status: "open", when: "any" });
    assert.deepEqual(parseOnboardingFilters({ status: ["COMPLETED", "x"], when: "week" }), { status: "COMPLETED", when: "week" });
  });

  it("maps views to statuses and builds links", () => {
    assert.deepEqual(statusesFor("open"), ["NOT_STARTED", "IN_PROGRESS"]);
    assert.equal(statusesFor("all"), null);
    assert.deepEqual(statusesFor("CANCELLED"), ["CANCELLED"]);
    assert.equal(onboardingHref({ status: "open", when: "any" }), "/modules/onboarding");
    assert.equal(onboardingHref({ status: "COMPLETED", when: "30d" }), "/modules/onboarding?status=COMPLETED&when=30d");
  });
});
