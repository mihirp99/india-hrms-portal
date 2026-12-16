import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/**
 * Integration test for the approvals and notifications engines against a REAL database.
 *   npm run test:engines
 * It needs the four test users (npm run db:seed) and refuses to run unless DATABASE_URL points at this computer:
 * it creates and deletes rows, so it must never touch a shared or production database.
 * Everything it creates is tagged "[itest]" and removed at the end.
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

async function main() {
  assertLocalDatabase();
  // These modules are "server-only" in the app; the `react-server` condition (see package.json) lets scripts import them.
  const { db } = await import("../src/lib/db");
  const approvals = await import("../src/modules/approvals/service");
  const { registerApprovalHandler } = await import("../src/modules/approvals/handlers");
  const notifications = await import("../src/modules/notifications/service");

  const users = await db.user.findMany({ where: { email: { in: ["admin@hrms.test", "hr@hrms.test", "finance@hrms.test", "staff@hrms.test"] } } });
  const byRole = Object.fromEntries(users.map((u) => [u.role, u])) as Record<"ADMIN" | "HR" | "FINANCE" | "STAFF", (typeof users)[number]>;
  for (const r of ["ADMIN", "HR", "FINANCE", "STAFF"] as const) assert.ok(byRole[r], `missing test user ${r}: run npm run db:seed`);
  const [admin, hr, finance, staff] = [byRole.ADMIN, byRole.HR, byRole.FINANCE, byRole.STAFF];

  const calls: string[] = [];
  registerApprovalHandler("itest-fail", {
    label: "Integration test (fails)",
    onApproved: () => {
      throw new Error("handler exploded");
    },
    onRejected: () => undefined,
    onCancelled: () => undefined,
    describe: () => ({ details: [{ label: "Kind", value: "itest" }], linkPath: "https://evil.example" }),
  });
  registerApprovalHandler("itest-ok", {
    label: "Integration test",
    onApproved: ({ request }) => void calls.push(`approved:${request.subjectId}`),
    onRejected: ({ request }) => void calls.push(`rejected:${request.subjectId}`),
    onCancelled: ({ request }) => void calls.push(`cancelled:${request.subjectId}`),
    describe: () => ({ linkPath: "/modules/approvals" }),
  });

  const make = (over: Partial<Parameters<typeof approvals.createApproval>[0]> = {}) =>
    approvals.createApproval({
      typeKey: "itest-ok",
      subjectType: "itest",
      subjectId: `itest-${randomUUID()}`,
      requesterId: staff.id,
      title: `${TAG} request`,
      summary: `${TAG} summary`,
      steps: [{ approverRole: "HR" }],
      ...over,
    });

  try {
    await step("createApproval validates its input and refuses self-approval, unknown types and empty chains", async () => {
      await assert.rejects(make({ steps: [] }), /at least one step/);
      await assert.rejects(make({ steps: [{ approverUserId: staff.id }] }), /own request/);
      await assert.rejects(make({ typeKey: "nope-unregistered" }), /No approval handler/);
      await assert.rejects(make({ steps: [{ approverUserId: randomUUID() }] }), /nobody who can approve/);
    });

    await step("a request notifies the approvers and shows under their To approve list, not anyone else's", async () => {
      const { id } = await make();
      const forHr = await approvals.listPendingFor(hr);
      assert.ok(forHr.some((r) => r.id === id), "HR should see it");
      assert.ok(!(await approvals.listPendingFor(staff)).some((r) => r.id === id), "requester must not see it as to-approve");
      assert.ok(!(await approvals.listPendingFor(finance)).some((r) => r.id === id), "Finance is not an approver");
      assert.ok(!(await approvals.listPendingFor(admin)).some((r) => r.id === id), "Admin is not nominated (override only)");
      const note = await db.notification.findFirst({ where: { userId: hr.id, linkPath: `/modules/approvals/${id}`, type: "approval.requested" } });
      assert.ok(note, "HR notification missing");
      assert.equal(await db.notification.count({ where: { userId: staff.id, linkPath: `/modules/approvals/${id}` } }), 0);
      await approvals.cancel({ requestId: id, actorId: staff.id });
    });

    await step("a duplicate pending request for the same subject is refused", async () => {
      const subjectId = `itest-${randomUUID()}`;
      const { id } = await make({ subjectId });
      await assert.rejects(make({ subjectId }), /already has a pending/);
      await approvals.cancel({ requestId: id, actorId: staff.id });
      const again = await make({ subjectId });
      await approvals.cancel({ requestId: again.id, actorId: staff.id });
    });

    await step("approve: only HR (not the requester, Staff or Finance), then the business handler runs and the requester is told", async () => {
      const subjectId = `itest-${randomUUID()}`;
      const { id } = await make({ subjectId });
      for (const who of [staff, finance]) {
        const refused = await approvals.decide({ requestId: id, actorId: who.id, decision: "APPROVE" });
        assert.equal(refused.ok, false, `${who.role} must be refused`);
      }
      const ok = await approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE", comment: "Looks fine" });
      assert.equal(ok.ok, true);
      assert.ok(calls.includes(`approved:${subjectId}`), "handler onApproved not called");
      const row = await db.approvalRequest.findUniqueOrThrow({ where: { id }, include: { steps: true } });
      assert.equal(row.status, "APPROVED");
      assert.ok(row.decidedAt);
      assert.equal(row.steps[0].status, "APPROVED");
      assert.equal(row.steps[0].decidedById, hr.id);
      assert.equal(row.steps[0].isOverride, false);
      assert.ok(await db.notification.findFirst({ where: { userId: staff.id, type: "approval.approved", linkPath: `/modules/approvals/${id}` } }), "requester notification missing");
      const audit = await db.auditLog.findFirst({ where: { entityId: id, action: "approval.approved" } });
      assert.ok(audit);
      assert.doesNotMatch(JSON.stringify(audit.detail), /Looks fine/, "comment text must not be in the audit detail");
    });

    await step("decided requests are immutable (no second decision, no cancel, even by Admin)", async () => {
      const { id } = await make();
      assert.equal((await approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" })).ok, true);
      assert.equal((await approvals.decide({ requestId: id, actorId: hr.id, decision: "REJECT", comment: "changed my mind" })).ok, false);
      assert.equal((await approvals.decide({ requestId: id, actorId: admin.id, decision: "REJECT", comment: "override" })).ok, false);
      assert.equal((await approvals.cancel({ requestId: id, actorId: staff.id })).ok, false);
      assert.equal((await approvals.cancel({ requestId: id, actorId: admin.id })).ok, false);
    });

    await step("reject needs a comment, skips later steps, and tells the requester why", async () => {
      const subjectId = `itest-${randomUUID()}`;
      const { id } = await make({ subjectId, steps: [{ approverRole: "HR" }, { approverRole: "FINANCE" }] });
      const missing = await approvals.decide({ requestId: id, actorId: hr.id, decision: "REJECT", comment: "  " });
      assert.equal(missing.ok, false);
      assert.equal((await db.approvalRequest.findUniqueOrThrow({ where: { id } })).status, "PENDING");
      assert.equal((await approvals.decide({ requestId: id, actorId: hr.id, decision: "REJECT", comment: "Not enough notice" })).ok, true);
      const row = await db.approvalRequest.findUniqueOrThrow({ where: { id }, include: { steps: { orderBy: { stepOrder: "asc" } } } });
      assert.equal(row.status, "REJECTED");
      assert.deepEqual(row.steps.map((s) => s.status), ["REJECTED", "SKIPPED"]);
      assert.ok(calls.includes(`rejected:${subjectId}`));
      const note = await db.notification.findFirst({ where: { userId: staff.id, type: "approval.rejected", linkPath: `/modules/approvals/${id}` } });
      assert.match(note?.body ?? "", /Not enough notice/);
    });

    await step("steps are sequential: step 2 approvers cannot act early and are notified when step 1 is approved", async () => {
      const { id } = await make({ steps: [{ approverRole: "HR" }, { approverRole: "FINANCE" }] });
      assert.equal((await approvals.decide({ requestId: id, actorId: finance.id, decision: "APPROVE" })).ok, false, "Finance cannot jump the queue");
      assert.ok(!(await approvals.listPendingFor(finance)).some((r) => r.id === id));
      const first = await approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" });
      assert.deepEqual(first.ok && first.status, "PENDING");
      assert.ok((await approvals.listPendingFor(finance)).some((r) => r.id === id));
      assert.ok(await db.notification.findFirst({ where: { userId: finance.id, type: "approval.requested", linkPath: `/modules/approvals/${id}` } }));
      assert.equal((await approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" })).ok, false, "HR cannot decide step 2");
      const last = await approvals.decide({ requestId: id, actorId: finance.id, decision: "APPROVE" });
      assert.equal(last.ok && last.status, "APPROVED");
    });

    await step("a requester holding the approver role still cannot approve their own request; Admin can override and it is recorded", async () => {
      const { id } = await make({ requesterId: hr.id });
      assert.equal((await approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" })).ok, false);
      assert.ok(!(await approvals.listPendingFor(hr)).some((r) => r.id === id));
      assert.equal((await approvals.decide({ requestId: staff.id, actorId: staff.id, decision: "APPROVE" })).ok, false);
      assert.equal((await approvals.decide({ requestId: id, actorId: admin.id, decision: "APPROVE", comment: "Covering for HR" })).ok, true);
      const row = await db.approvalRequest.findUniqueOrThrow({ where: { id }, include: { steps: true } });
      assert.equal(row.steps[0].isOverride, true);
      const detail = await approvals.get(id, admin);
      assert.equal(detail?.steps[0].isOverride, true);
      const audit = await db.auditLog.findFirst({ where: { entityId: id, action: "approval.approved" } });
      assert.match(JSON.stringify(audit?.detail), /"override":true/);
    });

    await step("a named approver step accepts only that person (and an Admin override)", async () => {
      const { id } = await make({ steps: [{ approverUserId: finance.id }] });
      assert.equal((await approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" })).ok, false);
      assert.equal((await approvals.decide({ requestId: id, actorId: finance.id, decision: "APPROVE" })).ok, true);
    });

    await step("concurrent decisions: exactly one wins, the other is told it was decided", async () => {
      const subjectId = `itest-${randomUUID()}`;
      const { id } = await make({ subjectId });
      const results = await Promise.all([
        approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" }),
        approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" }),
        approvals.decide({ requestId: id, actorId: admin.id, decision: "REJECT", comment: "race" }),
        approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" }),
      ]);
      assert.equal(results.filter((r) => r.ok).length, 1, JSON.stringify(results));
      const row = await db.approvalRequest.findUniqueOrThrow({ where: { id }, include: { steps: true } });
      assert.notEqual(row.status, "PENDING");
      assert.equal(row.steps.filter((s) => s.status !== "PENDING").length, 1);
      assert.equal(calls.filter((c) => c.endsWith(subjectId)).length, 1, "the business handler must run exactly once");
      assert.equal(await db.notification.count({ where: { userId: staff.id, linkPath: `/modules/approvals/${id}` } }), 1, "requester is notified once");
    });

    await step("a handler that throws rolls the whole decision back", async () => {
      const { id } = await make({ typeKey: "itest-fail" });
      const result = await approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" });
      assert.equal(result.ok, false);
      const row = await db.approvalRequest.findUniqueOrThrow({ where: { id }, include: { steps: true } });
      assert.equal(row.status, "PENDING");
      assert.equal(row.steps[0].status, "PENDING");
      assert.equal(row.steps[0].decidedById, null);
      const detail = await approvals.get(id, hr);
      assert.equal(detail?.description.linkPath, undefined, "an external link from describe() is dropped");
      await approvals.cancel({ requestId: id, actorId: staff.id });
    });

    await step("cancel: only the requester or an Admin, only while pending; approvers are told it was withdrawn", async () => {
      const { id } = await make();
      assert.equal((await approvals.cancel({ requestId: id, actorId: hr.id })).ok, false, "HR cannot cancel someone else's request");
      assert.equal((await approvals.cancel({ requestId: id, actorId: finance.id })).ok, false);
      assert.equal((await approvals.cancel({ requestId: id, actorId: staff.id })).ok, true);
      const row = await db.approvalRequest.findUniqueOrThrow({ where: { id }, include: { steps: true } });
      assert.equal(row.status, "CANCELLED");
      assert.equal(row.steps[0].status, "SKIPPED");
      assert.equal((await approvals.decide({ requestId: id, actorId: hr.id, decision: "APPROVE" })).ok, false);
      assert.ok(await db.notification.findFirst({ where: { userId: hr.id, type: "approval.cancelled", linkPath: `/modules/approvals/${id}` } }));

      const second = await make();
      assert.equal((await approvals.cancel({ requestId: second.id, actorId: admin.id })).ok, true, "Admin may cancel");
      assert.ok(await db.notification.findFirst({ where: { userId: staff.id, type: "approval.cancelled", linkPath: `/modules/approvals/${second.id}` } }), "requester is told when someone else cancels");
    });

    await step("get() only shows a request to people who may see it; lists are scoped to the viewer", async () => {
      const { id } = await make();
      assert.ok(await approvals.get(id, staff), "requester");
      assert.ok(await approvals.get(id, hr), "HR");
      assert.ok(await approvals.get(id, admin), "Admin");
      assert.equal(await approvals.get(id, finance), null, "unrelated Finance user");
      const other = await db.user.findFirst({ where: { role: "STAFF", id: { not: staff.id }, status: "ACTIVE" } });
      if (other) assert.equal(await approvals.get(id, other), null, "unrelated Staff user");
      assert.equal(await approvals.get("not-a-uuid", admin), null);
      assert.equal((await approvals.listAll(staff)).rows.length, 0, "Staff gets no all-requests list");
      assert.equal((await approvals.listAll(finance)).rows.length, 0);
      assert.ok((await approvals.listAll(hr)).rows.some((r) => r.id === id));
      assert.ok((await approvals.listMine(staff)).rows.some((r) => r.id === id));
      assert.ok(!(await approvals.listMine(hr)).rows.some((r) => r.id === id));
      assert.ok((await approvals.listAll(admin, { q: TAG })).rows.some((r) => r.id === id), "search by title");
      assert.ok(!(await approvals.listAll(admin, { q: "zzz-no-match-zzz" })).rows.some((r) => r.id === id));
      assert.equal(await approvals.countPendingFor(hr), (await approvals.listPendingFor(hr)).length);
      await approvals.cancel({ requestId: id, actorId: staff.id });
    });

    await step("notify: own notifications only, bad links are dropped, mark read is ownership-checked", async () => {
      const r = await notifications.notify({ userIds: [staff.id, staff.id, hr.id], type: "itest.note", title: `${TAG} hello`, body: "body", linkPath: "https://evil.example/x" });
      assert.equal(r.notified, 2, "duplicates are collapsed");
      const mine = await db.notification.findFirstOrThrow({ where: { userId: staff.id, title: `${TAG} hello` } });
      assert.equal(mine.linkPath, null, "external link dropped");
      const good = await notifications.notify({ userId: staff.id, type: "itest.note", title: `${TAG} good link`, body: "b", linkPath: "/modules/approvals" });
      assert.equal(good.notified, 1);
      assert.equal(await notifications.markRead(hr.id, mine.id), false, "someone else's notification cannot be marked read");
      assert.equal(await notifications.markRead(staff.id, mine.id), true);
      assert.equal(await notifications.markRead(staff.id, mine.id), false, "already read");
      assert.equal((await notifications.notify({ userId: randomUUID(), type: "itest.note", title: "x", body: "y" })).notified, 0, "unknown user");
      assert.equal((await notifications.notify({ userId: staff.id, type: "Bad Type", title: "x", body: "y" })).notified, 0, "invalid input never throws");
      const before = await notifications.countUnread(staff.id);
      const marked = await notifications.markAllRead(staff.id);
      assert.ok(marked >= 1 && marked <= before);
      assert.equal(await notifications.countUnread(staff.id), 0);
      const page = await notifications.listNotifications(staff.id, { view: "all", page: 1 });
      assert.ok(page.rows.length > 0 && page.rows.every((n) => n.id));
    });

    await step("email without SMTP is recorded as SKIPPED and never throws; links in the email are internal", async () => {
      const keep = { ...process.env };
      for (const k of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM", "SMTP_SECURE"]) delete process.env[k];
      const result = await notifications.sendEmail({ toEmail: staff.email, toUserId: staff.id, subject: `${TAG} plain`, text: "hello" });
      assert.equal(result.status, "SKIPPED");
      const bad = await notifications.sendEmail({ toEmail: "not an address", subject: `${TAG} bad`, text: "x" });
      assert.equal(bad.status, "SKIPPED");
      await notifications.notify({ userId: staff.id, type: "itest.mail", title: `${TAG} mail`, body: "Body text", linkPath: "/modules/approvals", email: true });
      let row = null;
      for (let i = 0; i < 20 && !row; i++) {
        row = await db.emailOutbox.findFirst({ where: { toUserId: staff.id, subject: { contains: `${TAG} mail` }, status: "SKIPPED" } });
        if (!row) await new Promise((r) => setTimeout(r, 100));
      }
      assert.ok(row, "notify(email:true) should queue and deliver (skip) an email");
      assert.match(row.bodyText, /\/modules\/approvals/);
      assert.ok(row.bodyHtml?.includes("SolidCAM"));
      Object.assign(process.env, keep);
    });

    await step("a failing mail server records FAILED with an error that contains no credentials", async () => {
      const secret = `pw-${randomUUID()}`;
      const keep = { ...process.env };
      Object.assign(process.env, { SMTP_HOST: "127.0.0.1", SMTP_PORT: "1", SMTP_USER: "itest-user", SMTP_PASSWORD: secret, SMTP_FROM: "HRMS <hrms@example.com>", SMTP_SECURE: "false" });
      try {
        const result = await notifications.sendEmail({ toEmail: staff.email, toUserId: staff.id, subject: `${TAG} will fail`, text: "x" });
        assert.equal(result.status, "FAILED");
        const row = await db.emailOutbox.findUniqueOrThrow({ where: { id: result.id! } });
        assert.equal(row.attempts, 1);
        assert.ok(row.lastError);
        assert.ok(!row.lastError.includes(secret) && !JSON.stringify(row).includes(secret));
        const retry = await notifications.deliverEmail(row.id);
        assert.equal(retry.status, "FAILED");
        assert.equal((await db.emailOutbox.findUniqueOrThrow({ where: { id: row.id } })).attempts, 2);
      } finally {
        for (const k of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "SMTP_FROM", "SMTP_SECURE"]) {
          if (keep[k] === undefined) delete process.env[k];
          else process.env[k] = keep[k];
        }
      }
    });
  } finally {
    const requests = await db.approvalRequest.findMany({ where: { subjectId: { startsWith: "itest-" } }, select: { id: true } });
    const ids = requests.map((r) => r.id);
    await db.auditLog.deleteMany({ where: { entity: "approval", entityId: { in: ids } } });
    await db.notification.deleteMany({ where: { OR: [{ type: { startsWith: "itest." } }, { title: { contains: TAG } }, ...ids.map((id) => ({ linkPath: `/modules/approvals/${id}` }))] } });
    await db.emailOutbox.deleteMany({ where: { subject: { contains: TAG } } });
    await db.approvalRequest.deleteMany({ where: { id: { in: ids } } });
    await db.$disconnect();
  }
  console.log(`\nEngines integration test: ${passed} steps passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
