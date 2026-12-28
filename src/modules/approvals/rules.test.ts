import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canCancel,
  canDecide,
  canView,
  checkComment,
  currentStepOf,
  describeApprover,
  transitionAfterDecision,
  validateSteps,
  type RuleRequest,
  type RuleStep,
} from "./rules";

const REQUESTER = "11111111-1111-4111-8111-111111111111";
const HR_USER = "22222222-2222-4222-8222-222222222222";
const BOSS = "33333333-3333-4333-8333-333333333333";
const OTHER = "44444444-4444-4444-8444-444444444444";

const request = (over: Partial<RuleRequest> = {}): RuleRequest => ({ requesterId: REQUESTER, status: "PENDING", currentStep: 1, ...over });
const hrStep = (over: Partial<RuleStep> = {}): RuleStep => ({ stepOrder: 1, status: "PENDING", approverUserId: null, approverRole: "HR", ...over });
const namedStep = (id: string, over: Partial<RuleStep> = {}): RuleStep => ({ stepOrder: 1, status: "PENDING", approverUserId: id, approverRole: null, ...over });

describe("validateSteps", () => {
  it("accepts a role step and a named step", () => {
    assert.equal(validateSteps([{ approverRole: "HR" }, { approverUserId: BOSS }], REQUESTER), null);
  });
  it("needs at least one step and at most six", () => {
    assert.match(validateSteps([], REQUESTER) ?? "", /at least one/);
    assert.match(validateSteps(Array.from({ length: 7 }, () => ({ approverRole: "HR" })), REQUESTER) ?? "", /at most/);
  });
  it("needs exactly one of user or role per step", () => {
    assert.match(validateSteps([{}], REQUESTER) ?? "", /either one named approver or one role/);
    assert.match(validateSteps([{ approverRole: "HR", approverUserId: BOSS }], REQUESTER) ?? "", /either one named approver or one role/);
  });
  it("refuses the requester as their own approver", () => {
    assert.match(validateSteps([{ approverUserId: REQUESTER }], REQUESTER) ?? "", /cannot approve their own/);
  });
  it("refuses malformed ids and unknown roles", () => {
    assert.match(validateSteps([{ approverUserId: "not-a-uuid" }], REQUESTER) ?? "", /invalid approver/);
    assert.match(validateSteps([{ approverRole: "BOSS" }], REQUESTER) ?? "", /unknown role/);
  });
});

describe("canDecide", () => {
  it("lets a role holder decide a role step", () => {
    assert.deepEqual(canDecide({ actor: { id: HR_USER, role: "HR" }, request: request(), steps: [hrStep()] }), { ok: true, viaOverride: false });
  });
  it("lets only the named person decide a named step", () => {
    const steps = [namedStep(BOSS)];
    assert.deepEqual(canDecide({ actor: { id: BOSS, role: "STAFF" }, request: request(), steps }), { ok: true, viaOverride: false });
    const other = canDecide({ actor: { id: OTHER, role: "STAFF" }, request: request(), steps });
    assert.equal(other.ok, false);
  });
  it("does not let an HR user decide a step that names someone else, even though HR holds the HR role", () => {
    assert.equal(canDecide({ actor: { id: HR_USER, role: "HR" }, request: request(), steps: [namedStep(BOSS)] }).ok, false);
  });
  it("never lets the requester decide their own request, whatever their role", () => {
    for (const role of ["ADMIN", "HR", "FINANCE", "STAFF"] as const) {
      const result = canDecide({ actor: { id: REQUESTER, role }, request: request(), steps: [hrStep(), namedStep(REQUESTER, { stepOrder: 2 })] });
      assert.equal(result.ok, false, `${role} requester must be refused`);
      assert.match(result.ok ? "" : result.reason, /your own request/);
    }
  });
  it("lets an Admin override any step and records it as an override", () => {
    assert.deepEqual(canDecide({ actor: { id: OTHER, role: "ADMIN" }, request: request(), steps: [hrStep()] }), { ok: true, viaOverride: true });
    assert.deepEqual(canDecide({ actor: { id: OTHER, role: "ADMIN" }, request: request(), steps: [namedStep(BOSS)] }), { ok: true, viaOverride: true });
  });
  it("is not an override when the Admin is the nominated approver", () => {
    assert.deepEqual(canDecide({ actor: { id: OTHER, role: "ADMIN" }, request: request(), steps: [{ ...hrStep(), approverRole: "ADMIN" }] }), { ok: true, viaOverride: false });
  });
  it("refuses Finance and Staff on an HR step", () => {
    for (const role of ["FINANCE", "STAFF"] as const) assert.equal(canDecide({ actor: { id: OTHER, role }, request: request(), steps: [hrStep()] }).ok, false);
  });
  it("keeps steps sequential: only the current step can be decided", () => {
    const steps = [hrStep({ status: "PENDING" }), { ...hrStep(), stepOrder: 2, approverRole: "FINANCE" as const }];
    assert.equal(canDecide({ actor: { id: OTHER, role: "FINANCE" }, request: request({ currentStep: 1 }), steps }).ok, false);
    assert.equal(canDecide({ actor: { id: OTHER, role: "FINANCE" }, request: request({ currentStep: 2 }), steps: [hrStep({ status: "APPROVED" }), steps[1]] }).ok, true);
  });
  it("treats decided requests as immutable, even for an Admin", () => {
    for (const status of ["APPROVED", "REJECTED", "CANCELLED"] as const) {
      const result = canDecide({ actor: { id: OTHER, role: "ADMIN" }, request: request({ status }), steps: [hrStep({ status: "APPROVED" })] });
      assert.equal(result.ok, false);
      assert.match(result.ok ? "" : result.reason, /already/);
    }
  });
  it("refuses a step that was already decided", () => {
    assert.equal(canDecide({ actor: { id: HR_USER, role: "HR" }, request: request(), steps: [hrStep({ status: "APPROVED" })] }).ok, false);
  });
  it("refuses when there is no current step", () => {
    assert.equal(canDecide({ actor: { id: HR_USER, role: "HR" }, request: request({ currentStep: 5 }), steps: [hrStep()] }).ok, false);
  });
});

describe("checkComment", () => {
  it("requires a comment to reject", () => {
    assert.equal(checkComment("REJECT", "").ok, false);
    assert.equal(checkComment("REJECT", "   ").ok, false);
    assert.equal(checkComment("REJECT", null).ok, false);
    assert.deepEqual(checkComment("REJECT", "  Not enough notice "), { ok: true, comment: "Not enough notice" });
  });
  it("keeps the comment optional to approve", () => {
    assert.deepEqual(checkComment("APPROVE", undefined), { ok: true, comment: null });
    assert.deepEqual(checkComment("APPROVE", "Enjoy"), { ok: true, comment: "Enjoy" });
  });
  it("limits the length", () => {
    assert.equal(checkComment("APPROVE", "x".repeat(1001)).ok, false);
    assert.equal(checkComment("APPROVE", "x".repeat(1000)).ok, true);
  });
});

describe("canCancel", () => {
  it("lets the requester and an Admin cancel a pending request", () => {
    assert.equal(canCancel({ actor: { id: REQUESTER, role: "STAFF" }, request: request() }).ok, true);
    assert.equal(canCancel({ actor: { id: OTHER, role: "ADMIN" }, request: request() }).ok, true);
  });
  it("refuses everybody else, including HR", () => {
    assert.equal(canCancel({ actor: { id: HR_USER, role: "HR" }, request: request() }).ok, false);
    assert.equal(canCancel({ actor: { id: OTHER, role: "FINANCE" }, request: request() }).ok, false);
  });
  it("lets a module name extra roles that may cancel on the requester's behalf (leave: HR)", () => {
    assert.equal(canCancel({ actor: { id: HR_USER, role: "HR" }, request: request(), allowRoles: ["HR"] }).ok, true);
    assert.equal(canCancel({ actor: { id: OTHER, role: "FINANCE" }, request: request(), allowRoles: ["HR"] }).ok, false);
    assert.equal(canCancel({ actor: { id: HR_USER, role: "HR" }, request: request({ status: "APPROVED" }), allowRoles: ["HR"] }).ok, false);
  });
  it("refuses once decided", () => {
    for (const status of ["APPROVED", "REJECTED", "CANCELLED"] as const) {
      assert.equal(canCancel({ actor: { id: REQUESTER, role: "STAFF" }, request: request({ status }) }).ok, false);
    }
  });
});

describe("transitionAfterDecision", () => {
  const two = [{ stepOrder: 1 }, { stepOrder: 2 }];
  it("advances to the next step after a non-final approval", () => {
    assert.deepEqual(transitionAfterDecision("APPROVE", { currentStep: 1 }, two), { requestStatus: "PENDING", currentStep: 2, skipSteps: [], final: null });
  });
  it("approves the request on the last step", () => {
    assert.deepEqual(transitionAfterDecision("APPROVE", { currentStep: 2 }, two), { requestStatus: "APPROVED", currentStep: 2, skipSteps: [], final: "APPROVED" });
    assert.equal(transitionAfterDecision("APPROVE", { currentStep: 1 }, [{ stepOrder: 1 }]).final, "APPROVED");
  });
  it("rejects the whole request at any step and skips the rest", () => {
    assert.deepEqual(transitionAfterDecision("REJECT", { currentStep: 1 }, [{ stepOrder: 1 }, { stepOrder: 2 }, { stepOrder: 3 }]), {
      requestStatus: "REJECTED",
      currentStep: 1,
      skipSteps: [2, 3],
      final: "REJECTED",
    });
  });
});

describe("currentStepOf", () => {
  it("returns the waiting step, and null once decided", () => {
    const steps = [hrStep({ status: "APPROVED" }), { ...hrStep(), stepOrder: 2 }];
    assert.equal(currentStepOf({ status: "PENDING", currentStep: 2 }, steps)?.stepOrder, 2);
    assert.equal(currentStepOf({ status: "APPROVED", currentStep: 2 }, steps), null);
  });
});

describe("canView", () => {
  const steps = [{ approverUserId: null, approverRole: "FINANCE" as const }, { approverUserId: BOSS, approverRole: null }];
  it("shows a request to its requester, Admin, HR, and its approvers", () => {
    assert.equal(canView({ viewer: { id: REQUESTER, role: "STAFF" }, request: { requesterId: REQUESTER }, steps }), true);
    assert.equal(canView({ viewer: { id: OTHER, role: "ADMIN" }, request: { requesterId: REQUESTER }, steps }), true);
    assert.equal(canView({ viewer: { id: OTHER, role: "HR" }, request: { requesterId: REQUESTER }, steps }), true);
    assert.equal(canView({ viewer: { id: OTHER, role: "FINANCE" }, request: { requesterId: REQUESTER }, steps }), true);
    assert.equal(canView({ viewer: { id: BOSS, role: "STAFF" }, request: { requesterId: REQUESTER }, steps }), true);
  });
  it("hides it from unrelated Staff and Finance users", () => {
    assert.equal(canView({ viewer: { id: OTHER, role: "STAFF" }, request: { requesterId: REQUESTER }, steps }), false);
    assert.equal(canView({ viewer: { id: OTHER, role: "FINANCE" }, request: { requesterId: REQUESTER }, steps: [{ approverUserId: null, approverRole: "HR" }] }), false);
  });
});

describe("describeApprover", () => {
  const labels = { SUPER_ADMIN: "Super Admin", ADMIN: "Admin", HR: "HR", FINANCE: "Finance", REPORTING_MANAGER: "Reporting Manager", STAFF: "Staff", IT_ADMIN: "IT Admin" } as const;
  it("names the person or the role", () => {
    assert.equal(describeApprover({ approverUserId: BOSS, approverRole: null, approverName: "Asha" }, labels), "Asha");
    assert.equal(describeApprover({ approverUserId: null, approverRole: "HR" }, labels), "Anyone in HR");
  });
});
