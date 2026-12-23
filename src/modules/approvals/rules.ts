import { ROLES, isRole, type Role } from "@/lib/rbac/roles";

/**
 * The approval rules, kept free of database code so they are easy to test. The service (service.ts) loads the
 * data, asks these functions what is allowed, and then writes inside a transaction.
 */

export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
export type StepStatus = "PENDING" | "APPROVED" | "REJECTED" | "SKIPPED";
export type Decision = "APPROVE" | "REJECT";

export const MAX_STEPS = 6;
export const MAX_COMMENT_LENGTH = 1000;

/** One link of the chain: either a named person or everybody who holds a role. */
export type StepSpec = { approverUserId: string; approverRole?: undefined } | { approverRole: Role; approverUserId?: undefined };

export interface RuleActor {
  id: string;
  role: Role;
}

export interface RuleStep {
  stepOrder: number;
  status: StepStatus;
  approverUserId: string | null;
  approverRole: Role | null;
}

export interface RuleRequest {
  requesterId: string;
  status: ApprovalStatus;
  currentStep: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Checks the chain handed to createApproval. Returns a friendly error or null. */
export function validateSteps(steps: readonly unknown[], requesterId: string): string | null {
  if (steps.length === 0) return "An approval needs at least one step.";
  if (steps.length > MAX_STEPS) return `An approval can have at most ${MAX_STEPS} steps.`;
  for (const [index, raw] of steps.entries()) {
    const step = raw as { approverUserId?: unknown; approverRole?: unknown } | null;
    const label = `Step ${index + 1}`;
    const hasUser = step?.approverUserId !== undefined && step.approverUserId !== null;
    const hasRole = step?.approverRole !== undefined && step.approverRole !== null;
    if (hasUser === hasRole) return `${label} needs either one named approver or one role, not both and not neither.`;
    if (hasUser) {
      if (typeof step!.approverUserId !== "string" || !UUID.test(step!.approverUserId)) return `${label} has an invalid approver.`;
      if (step!.approverUserId === requesterId) return `${label}: people cannot approve their own request.`;
    } else if (!isRole(step!.approverRole)) {
      return `${label} has an unknown role (use one of ${ROLES.join(", ")}).`;
    }
  }
  return null;
}

/** Does this person match the step as the nominated approver (named, or holding the step's role)? */
export function isNominatedApprover(actor: RuleActor, step: Pick<RuleStep, "approverUserId" | "approverRole">): boolean {
  if (step.approverUserId) return step.approverUserId === actor.id;
  return step.approverRole !== null && step.approverRole === actor.role;
}

export type DecisionCheck = { ok: true; viaOverride: boolean } | { ok: false; reason: string };

/**
 * May `actor` decide the request's current step right now?
 *  - nobody decides their own request, not even an Admin;
 *  - only the nominated approver may decide, Admin may override any step (recorded as an override);
 *  - steps are sequential, so only the current step can be decided;
 *  - a decided request is immutable.
 */
export function canDecide(input: { actor: RuleActor; request: RuleRequest; steps: readonly RuleStep[] }): DecisionCheck {
  const { actor, request, steps } = input;
  if (request.status !== "PENDING") return { ok: false, reason: `This request is already ${request.status.toLowerCase()} and can no longer be changed.` };
  if (actor.id === request.requesterId) return { ok: false, reason: "You cannot approve or reject your own request." };
  const step = steps.find((s) => s.stepOrder === request.currentStep);
  if (!step) return { ok: false, reason: "This request has no step waiting for a decision." };
  if (step.status !== "PENDING") return { ok: false, reason: "This step was already decided." };
  if (isNominatedApprover(actor, step)) return { ok: true, viaOverride: false };
  if (actor.role === "ADMIN" || actor.role === "SUPER_ADMIN") return { ok: true, viaOverride: true };
  return { ok: false, reason: "This request is not waiting for your approval." };
}

/** Approving is free text optional; rejecting needs a reason the requester can read. */
export function checkComment(decision: Decision, comment: string | null | undefined): { ok: true; comment: string | null } | { ok: false; reason: string } {
  const text = (comment ?? "").trim();
  if (decision === "REJECT" && text.length === 0) return { ok: false, reason: "Please write a comment explaining why you are rejecting this request." };
  if (text.length > MAX_COMMENT_LENGTH) return { ok: false, reason: `Comments can be at most ${MAX_COMMENT_LENGTH} characters.` };
  return { ok: true, comment: text || null };
}

/** Only the requester or an Admin may withdraw a request, and only while it is pending. */
export function canCancel(input: { actor: RuleActor; request: Pick<RuleRequest, "requesterId" | "status">; allowRoles?: readonly Role[] }): { ok: true } | { ok: false; reason: string } {
  const { actor, request } = input;
  if (request.status !== "PENDING") return { ok: false, reason: `This request is already ${request.status.toLowerCase()} and can no longer be cancelled.` };
  if (actor.id !== request.requesterId && actor.role !== "ADMIN" && actor.role !== "SUPER_ADMIN" && !input.allowRoles?.includes(actor.role)) return { ok: false, reason: "Only the person who made the request, or an Admin, can cancel it." };
  return { ok: true };
}

export interface Transition {
  requestStatus: ApprovalStatus;
  currentStep: number;
  /** stepOrders that become SKIPPED. */
  skipSteps: number[];
  /** Business outcome that needs a handler call, if any. */
  final: "APPROVED" | "REJECTED" | null;
}

/** What happens to the request after the current step is decided. */
export function transitionAfterDecision(decision: Decision, request: Pick<RuleRequest, "currentStep">, steps: readonly Pick<RuleStep, "stepOrder">[]): Transition {
  const orders = steps.map((s) => s.stepOrder).sort((a, b) => a - b);
  const later = orders.filter((o) => o > request.currentStep);
  if (decision === "REJECT") return { requestStatus: "REJECTED", currentStep: request.currentStep, skipSteps: later, final: "REJECTED" };
  if (later.length === 0) return { requestStatus: "APPROVED", currentStep: request.currentStep, skipSteps: [], final: "APPROVED" };
  return { requestStatus: "PENDING", currentStep: later[0], skipSteps: [], final: null };
}

/** The pending step waiting right now, or null once the request is decided. */
export function currentStepOf<T extends Pick<RuleStep, "stepOrder" | "status">>(request: Pick<RuleRequest, "status" | "currentStep">, steps: readonly T[]): T | null {
  if (request.status !== "PENDING") return null;
  return steps.find((s) => s.stepOrder === request.currentStep && s.status === "PENDING") ?? null;
}

export interface ViewerCheckStep extends Pick<RuleStep, "approverUserId" | "approverRole"> {
  decidedById?: string | null;
}

/** Who may open a request: its requester, Admin and HR (who see every request), and anyone named or role-matched on a step. */
export function canView(input: { viewer: RuleActor; request: Pick<RuleRequest, "requesterId">; steps: readonly ViewerCheckStep[] }): boolean {
  const { viewer, request, steps } = input;
  if (viewer.id === request.requesterId) return true;
  if (viewer.role === "ADMIN" || viewer.role === "SUPER_ADMIN" || viewer.role === "HR") return true;
  return steps.some((s) => s.decidedById === viewer.id || isNominatedApprover(viewer, s));
}

export function canViewAll(role: Role): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "HR";
}

export const STATUS_LABELS: Record<ApprovalStatus, string> = { PENDING: "Pending", APPROVED: "Approved", REJECTED: "Rejected", CANCELLED: "Cancelled" };
export const STEP_STATUS_LABELS: Record<StepStatus, string> = { PENDING: "Waiting", APPROVED: "Approved", REJECTED: "Rejected", SKIPPED: "Skipped" };

export function describeApprover(step: { approverUserId: string | null; approverRole: Role | null; approverName?: string | null }, roleLabels: Record<Role, string>): string {
  if (step.approverUserId) return step.approverName || "Named approver";
  return step.approverRole ? `Anyone in ${roleLabels[step.approverRole]}` : "Approver";
}
