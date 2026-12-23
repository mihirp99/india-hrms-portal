import "server-only";
import { z } from "zod";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import type { Prisma } from "@/generated/prisma/client";
import { ROLE_LABELS, type Role } from "@/lib/rbac/roles";
import { sanitizeLinkPath } from "@/modules/notifications/links";
import { notify } from "@/modules/notifications/service";
import { APPROVALS_PAGE_SIZE } from "./filters";
import { approvalTypeLabel, getApprovalHandler, isHandlerRefusal, type ApprovalDescription, type ApprovalRequestInfo } from "./handlers";
import "./register";
import {
  canCancel,
  canDecide,
  canView,
  canViewAll,
  checkComment,
  currentStepOf,
  describeApprover,
  transitionAfterDecision,
  validateSteps,
  type ApprovalStatus,
  type Decision,
  type StepSpec,
  type StepStatus,
} from "./rules";

/**
 * APPROVAL WORKFLOW ENGINE (server only). Business modules call:
 *
 *   const { id } = await createApproval({ typeKey: "leave", subjectType: "leave_request", subjectId, requesterId, title, summary, steps });
 *
 * and the engine does the rest: sequential steps, notifications and emails, audit log, and calling the module's
 * registered handler (see handlers.ts) when the outcome is known. decide() and cancel() return `{ ok: false, error }`
 * with a friendly message for anything a person did wrong; createApproval() throws ApprovalError because a bad
 * call there is a programming mistake. See docs/ENGINES.md.
 */

export class ApprovalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ApprovalError";
  }
}

const stepSchema = z.union([z.object({ approverUserId: z.uuid() }).strict(), z.object({ approverRole: z.enum(["SUPER_ADMIN", "ADMIN", "HR", "FINANCE", "STAFF", "IT_ADMIN"]) }).strict()]);

const createSchema = z.object({
  typeKey: z.string().regex(/^[a-z][a-z0-9_-]{0,49}$/, "typeKey must be a short lowercase key such as leave"),
  subjectType: z.string().trim().min(1).max(60),
  subjectId: z.string().trim().min(1).max(100),
  requesterId: z.uuid(),
  title: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(1000),
  payload: z.unknown().optional(),
  steps: z.array(stepSchema),
});

export interface CreateApprovalInput {
  typeKey: string;
  subjectType: string;
  subjectId: string;
  requesterId: string;
  title: string;
  summary: string;
  payload?: Prisma.InputJsonValue;
  steps: StepSpec[];
}

export interface ViewerInfo {
  id: string;
  role: Role;
}

export type ApprovalResult = { ok: true; status: ApprovalStatus; message: string } | { ok: false; error: string };

const stepsInclude = {
  steps: { orderBy: { stepOrder: "asc" as const }, include: { approverUser: { select: { name: true } }, decidedBy: { select: { name: true } } } },
};
const listInclude = { requester: { select: { id: true, name: true } }, ...stepsInclude };

type RequestRow = Prisma.ApprovalRequestGetPayload<{ include: typeof listInclude }>;

/** Staff cannot open the Approvals screen, so a request notification opens the leave, WFH or regularisation page. */
export function approvalSubjectPath(typeKey: string, subjectId: string, approvalId: string): string {
  if (typeKey === "leave") return `/modules/leave/${subjectId}`;
  if (typeKey === "wfh") return `/modules/wfh/${subjectId}`;
  if (typeKey === "regularisation") return `/modules/regularisation/${subjectId}`;
  return `/modules/approvals/${approvalId}`;
}

function link(request: { id: string; typeKey: string; subjectId: string }): string {
  return approvalSubjectPath(request.typeKey, request.subjectId, request.id);
}

function info(row: { id: string; typeKey: string; subjectType: string; subjectId: string; requesterId: string; title: string; summary: string; payload: unknown }): ApprovalRequestInfo {
  return { id: row.id, typeKey: row.typeKey, subjectType: row.subjectType, subjectId: row.subjectId, requesterId: row.requesterId, title: row.title, summary: row.summary, payload: row.payload };
}

// ------------------------------------------------------------------ create

async function activeApproversOf(step: { approverUserId: string | null; approverRole: Role | null }, requesterId: string): Promise<string[]> {
  if (step.approverUserId === requesterId) return [];
  const users = await db.user.findMany({
    where: step.approverUserId
      ? { status: "ACTIVE", id: step.approverUserId }
      : { status: "ACTIVE", id: { not: requesterId }, role: step.approverRole ?? undefined },
    select: { id: true },
  });
  return users.map((u) => u.id);
}

export async function createApproval(input: CreateApprovalInput): Promise<{ id: string }> {
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) throw new ApprovalError(`Invalid approval request: ${parsed.error.issues[0]?.message ?? "check the fields"}.`);
  const data = parsed.data;
  if (!getApprovalHandler(data.typeKey)) {
    throw new ApprovalError(`No approval handler is registered for "${data.typeKey}". Register one with registerApprovalHandler and import it in src/modules/approvals/register.ts.`);
  }
  const stepError = validateSteps(data.steps, data.requesterId);
  if (stepError) throw new ApprovalError(stepError);
  if (data.payload !== undefined && JSON.stringify(data.payload).length > 20_000) throw new ApprovalError("The payload is too large (limit 20 KB).");

  const requester = await db.user.findUnique({ where: { id: data.requesterId }, select: { id: true, name: true, status: true } });
  if (!requester || requester.status !== "ACTIVE") throw new ApprovalError("The requester is not an active user.");

  const duplicate = await db.approvalRequest.findFirst({ where: { typeKey: data.typeKey, subjectType: data.subjectType, subjectId: data.subjectId, status: "PENDING" }, select: { id: true } });
  if (duplicate) throw new ApprovalError("This item already has a pending approval request.");

  for (const [index, step] of data.steps.entries()) {
    const approvers = await activeApproversOf({ approverUserId: "approverUserId" in step ? step.approverUserId : null, approverRole: "approverRole" in step ? step.approverRole : null }, data.requesterId);
    // HR can decide a step nobody else holds, so a step is still decidable while an HR person besides the requester exists.
    const isNamedStep = "approverUserId" in step;
    if (approvers.length === 0 && (isNamedStep || (await activeApproversOf({ approverUserId: null, approverRole: "HR" }, data.requesterId)).length === 0)) {
      throw new ApprovalError(`Step ${index + 1} has nobody who can approve it right now.`);
    }
  }

  const created = await db.approvalRequest.create({
    data: {
      typeKey: data.typeKey,
      subjectType: data.subjectType,
      subjectId: data.subjectId,
      requesterId: data.requesterId,
      title: data.title,
      summary: data.summary,
      ...(data.payload !== undefined ? { payload: data.payload as Prisma.InputJsonValue } : {}),
      currentStep: 1,
      steps: {
        create: data.steps.map((step, index) => ({
          stepOrder: index + 1,
          approverUserId: "approverUserId" in step ? step.approverUserId : null,
          approverRole: "approverRole" in step ? step.approverRole : null,
        })),
      },
    },
    select: { id: true },
  });

  await logAudit({ userId: data.requesterId, action: "approval.created", entity: "approval", entityId: created.id, detail: { typeKey: data.typeKey, steps: data.steps.length } });
  await notifyStepApprovers({ id: created.id, typeKey: data.typeKey, subjectId: data.subjectId, title: data.title, summary: data.summary, requesterId: data.requesterId, requesterName: requester.name }, { approverUserId: "approverUserId" in data.steps[0] ? data.steps[0].approverUserId : null, approverRole: "approverRole" in data.steps[0] ? data.steps[0].approverRole : null });
  return { id: created.id };
}

async function notifyStepApprovers(
  request: { id: string; typeKey: string; subjectId: string; title: string; summary: string; requesterId: string; requesterName: string },
  step: { approverUserId: string | null; approverRole: Role | null },
): Promise<void> {
  let userIds = await activeApproversOf(step, request.requesterId);
  // Nobody holds this step: fall back to HR, who can still decide it.
  if (userIds.length === 0) userIds = await activeApproversOf({ approverUserId: null, approverRole: "HR" }, request.requesterId);
  if (userIds.length === 0) return;
  await notify({
    userIds,
    type: "approval.requested",
    title: `Approval needed: ${request.title}`,
    body: `${request.requesterName} sent a request that is waiting for your decision.\n\n${request.summary}`,
    linkPath: link(request),
    email: true,
  });
}

// ------------------------------------------------------------------ decide and cancel

class Refusal extends Error {}

function refuse(message: string): never {
  throw new Refusal(message);
}

export async function decide(input: { requestId: string; actorId: string; decision: Decision; comment?: string | null }): Promise<ApprovalResult> {
  const ids = z.object({ requestId: z.uuid(), actorId: z.uuid(), decision: z.enum(["APPROVE", "REJECT"]) }).safeParse(input);
  if (!ids.success) return { ok: false, error: "This request could not be found." };
  const { requestId, actorId, decision } = ids.data;
  const checkedComment = checkComment(decision, input.comment);
  if (!checkedComment.ok) return { ok: false, error: checkedComment.reason };

  try {
    const outcome = await db.$transaction(async (tx) => {
      const [actor, request] = await Promise.all([
        tx.user.findUnique({ where: { id: actorId }, select: { id: true, role: true, status: true, name: true } }),
        tx.approvalRequest.findUnique({ where: { id: requestId }, include: listInclude }),
      ]);
      if (!actor || actor.status !== "ACTIVE") refuse("Your account cannot make decisions.");
      if (!request) refuse("This request could not be found.");

      const check = canDecide({ actor, request, steps: request.steps });
      if (!check.ok) refuse(check.reason);
      const handler = getApprovalHandler(request.typeKey);
      if (!handler) refuse("This type of request cannot be processed right now. Please tell the portal administrator.");

      const step = request.steps.find((s) => s.stepOrder === request.currentStep)!;
      const transition = transitionAfterDecision(decision, request, request.steps);
      const now = new Date();

      // The status filters are the double-click / two-approvers guard: only one of two racing decisions can match.
      const stepUpdate = await tx.approvalStep.updateMany({
        where: { id: step.id, status: "PENDING" },
        data: { status: decision === "APPROVE" ? "APPROVED" : "REJECTED", decidedById: actor.id, decidedAt: now, comment: checkedComment.comment, isOverride: check.viaOverride },
      });
      if (stepUpdate.count !== 1) refuse("Someone else has just decided this request.");

      const requestUpdate = await tx.approvalRequest.updateMany({
        where: { id: request.id, status: "PENDING", currentStep: request.currentStep },
        data: { status: transition.requestStatus, currentStep: transition.currentStep, ...(transition.final ? { decidedAt: now } : {}) },
      });
      if (requestUpdate.count !== 1) refuse("Someone else has just decided this request.");

      if (transition.skipSteps.length > 0) {
        await tx.approvalStep.updateMany({ where: { requestId: request.id, stepOrder: { in: transition.skipSteps }, status: "PENDING" }, data: { status: "SKIPPED" } });
      }

      const handlerContext = { request: info(request), tx, actorId: actor.id };
      if (transition.final === "APPROVED") await handler.onApproved(handlerContext);
      if (transition.final === "REJECTED") await handler.onRejected(handlerContext);

      const nextStep = transition.final ? null : request.steps.find((s) => s.stepOrder === transition.currentStep)!;
      return { request, step, transition, override: check.viaOverride, nextStep, actorName: actor.name };
    });

    const { request, step, transition, override } = outcome;
    const action = transition.final === "APPROVED" ? "approval.approved" : transition.final === "REJECTED" ? "approval.rejected" : "approval.step_approved";
    await logAudit({
      userId: actorId,
      action,
      entity: "approval",
      entityId: request.id,
      detail: { typeKey: request.typeKey, step: step.stepOrder, override, commented: Boolean(checkedComment.comment) },
    });

    if (transition.final) {
      const approved = transition.final === "APPROVED";
      await notify({
        userId: request.requesterId,
        type: approved ? "approval.approved" : "approval.rejected",
        title: `${approved ? "Approved" : "Rejected"}: ${request.title}`,
        body: approved
          ? `Your request was approved by ${outcome.actorName}.${checkedComment.comment ? `\n\nComment: ${checkedComment.comment}` : ""}`
          : `Your request was rejected by ${outcome.actorName}.\n\nReason: ${checkedComment.comment}`,
        linkPath: link(request),
        email: true,
      });
    } else if (outcome.nextStep) {
      await notifyStepApprovers({ id: request.id, typeKey: request.typeKey, subjectId: request.subjectId, title: request.title, summary: request.summary, requesterId: request.requesterId, requesterName: request.requester.name }, outcome.nextStep);
    }

    return {
      ok: true,
      status: transition.requestStatus,
      message: transition.final === "APPROVED" ? "Request approved." : transition.final === "REJECTED" ? "Request rejected." : "Step approved. The request moves on to the next approver.",
    };
  } catch (error) {
    if (error instanceof Refusal || isHandlerRefusal(error)) return { ok: false, error: error.message };
    console.error("[approvals] decide failed:", error instanceof Error ? error.message : "unknown error");
    return { ok: false, error: "The decision could not be saved. Nothing was changed. Please try again." };
  }
}

/**
 * `allowRoles` lets a module let more roles than the requester and Admin withdraw a pending request (leave lets HR do it).
 * The roles are decided by the calling module, never by the browser.
 */
export async function cancel(input: { requestId: string; actorId: string; allowRoles?: readonly Role[] }): Promise<ApprovalResult> {
  const ids = z.object({ requestId: z.uuid(), actorId: z.uuid() }).safeParse(input);
  if (!ids.success) return { ok: false, error: "This request could not be found." };
  const { requestId, actorId } = ids.data;

  try {
    const outcome = await db.$transaction(async (tx) => {
      const [actor, request] = await Promise.all([
        tx.user.findUnique({ where: { id: actorId }, select: { id: true, role: true, status: true, name: true } }),
        tx.approvalRequest.findUnique({ where: { id: requestId }, include: listInclude }),
      ]);
      if (!actor || actor.status !== "ACTIVE") refuse("Your account cannot cancel requests.");
      if (!request) refuse("This request could not be found.");
      const check = canCancel({ actor, request, allowRoles: input.allowRoles });
      if (!check.ok) refuse(check.reason);
      const handler = getApprovalHandler(request.typeKey);
      if (!handler) refuse("This type of request cannot be processed right now. Please tell the portal administrator.");

      const updated = await tx.approvalRequest.updateMany({ where: { id: request.id, status: "PENDING" }, data: { status: "CANCELLED", decidedAt: new Date() } });
      if (updated.count !== 1) refuse("This request was just decided and can no longer be cancelled.");
      await tx.approvalStep.updateMany({ where: { requestId: request.id, status: "PENDING" }, data: { status: "SKIPPED" } });
      await handler.onCancelled({ request: info(request), tx, actorId: actor.id });
      return { request, actorName: actor.name, byRequester: actor.id === request.requesterId };
    });

    const { request, byRequester } = outcome;
    await logAudit({ userId: actorId, action: "approval.cancelled", entity: "approval", entityId: request.id, detail: { typeKey: request.typeKey, step: request.currentStep, byRequester } });

    if (!byRequester) {
      await notify({ userId: request.requesterId, type: "approval.cancelled", title: `Cancelled: ${request.title}`, body: `Your request was cancelled by ${outcome.actorName}.`, linkPath: link(request), email: true });
    }
    const waiting = currentStepOf(request, request.steps);
    if (waiting) {
      const userIds = (await activeApproversOf(waiting, request.requesterId)).filter((id) => id !== actorId);
      if (userIds.length) {
        await notify({ userIds, type: "approval.cancelled", title: `Withdrawn: ${request.title}`, body: `${request.requester.name} withdrew this request. Nothing more is needed from you.`, linkPath: link(request) });
      }
    }
    return { ok: true, status: "CANCELLED", message: "Request cancelled." };
  } catch (error) {
    if (error instanceof Refusal || isHandlerRefusal(error)) return { ok: false, error: error.message };
    console.error("[approvals] cancel failed:", error instanceof Error ? error.message : "unknown error");
    return { ok: false, error: "The request could not be cancelled. Nothing was changed. Please try again." };
  }
}

// ------------------------------------------------------------------ reading (every query is scoped to the viewer)

export interface StepView {
  stepOrder: number;
  status: StepStatus;
  approverLabel: string;
  decidedByName: string | null;
  decidedAt: Date | null;
  comment: string | null;
  isOverride: boolean;
}

export interface ApprovalListItem {
  id: string;
  typeKey: string;
  subjectId: string;
  typeLabel: string;
  title: string;
  summary: string;
  status: ApprovalStatus;
  currentStep: number;
  totalSteps: number;
  createdAt: Date;
  decidedAt: Date | null;
  requesterId: string;
  requesterName: string;
  steps: StepView[];
}

function toItem(row: RequestRow): ApprovalListItem {
  return {
    id: row.id,
    typeKey: row.typeKey,
    subjectId: row.subjectId,
    typeLabel: approvalTypeLabel(row.typeKey),
    title: row.title,
    summary: row.summary,
    status: row.status,
    currentStep: row.currentStep,
    totalSteps: row.steps.length,
    createdAt: row.createdAt,
    decidedAt: row.decidedAt,
    requesterId: row.requester.id,
    requesterName: row.requester.name,
    steps: row.steps.map((s) => ({
      stepOrder: s.stepOrder,
      status: s.status,
      approverLabel: describeApprover({ approverUserId: s.approverUserId, approverRole: s.approverRole, approverName: s.approverUser?.name }, ROLE_LABELS),
      decidedByName: s.decidedBy?.name ?? null,
      decidedAt: s.decidedAt,
      comment: s.comment,
      isOverride: s.isOverride,
    })),
  };
}

function pendingStepWhere(user: ViewerInfo): Prisma.ApprovalStepWhereInput {
  return {
    status: "PENDING",
    OR: [{ approverUserId: user.id }, { approverRole: user.role }],
    request: { status: "PENDING", requesterId: { not: user.id } },
  };
}

/** Requests whose CURRENT step is waiting for this person (named or by role). Oldest first. */
export async function listPendingFor(user: ViewerInfo): Promise<ApprovalListItem[]> {
  const steps = await db.approvalStep.findMany({
    where: pendingStepWhere(user),
    include: { request: { include: listInclude } },
    orderBy: { request: { createdAt: "asc" } },
    take: 300,
  });
  return steps.filter((s) => s.stepOrder === s.request.currentStep).map((s) => toItem(s.request));
}

export async function countPendingFor(user: ViewerInfo): Promise<number> {
  const steps = await db.approvalStep.findMany({ where: pendingStepWhere(user), select: { stepOrder: true, request: { select: { currentStep: true } } }, take: 1000 });
  return steps.filter((s) => s.stepOrder === s.request.currentStep).length;
}

export interface ListFilters {
  status?: ApprovalStatus | "";
  type?: string;
  q?: string;
  page?: number;
}

async function paged(where: Prisma.ApprovalRequestWhereInput, page: number) {
  const total = await db.approvalRequest.count({ where });
  const pages = Math.max(1, Math.ceil(total / APPROVALS_PAGE_SIZE));
  const current = Math.min(Math.max(page, 1), pages);
  const rows = await db.approvalRequest.findMany({ where, include: listInclude, orderBy: { createdAt: "desc" }, skip: (current - 1) * APPROVALS_PAGE_SIZE, take: APPROVALS_PAGE_SIZE });
  return { rows: rows.map(toItem), total, pages, page: current };
}

/** The viewer's own requests (never anyone else's). */
export async function listMine(user: ViewerInfo, filters: ListFilters = {}) {
  return paged({ requesterId: user.id, ...(filters.status ? { status: filters.status } : {}) }, filters.page ?? 1);
}

/** Every request. Admin and HR only; anybody else gets an empty list. */
export async function listAll(viewer: ViewerInfo, filters: ListFilters = {}) {
  if (!canViewAll(viewer.role)) return { rows: [] as ApprovalListItem[], total: 0, pages: 1, page: 1, types: [] as Array<{ typeKey: string; label: string }> };
  const q = filters.q?.trim();
  const where: Prisma.ApprovalRequestWhereInput = {
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.type ? { typeKey: filters.type } : {}),
    ...(q
      ? { OR: [{ title: { contains: q, mode: "insensitive" } }, { summary: { contains: q, mode: "insensitive" } }, { requester: { is: { name: { contains: q, mode: "insensitive" } } } }] }
      : {}),
  };
  const [result, types] = await Promise.all([paged(where, filters.page ?? 1), db.approvalRequest.groupBy({ by: ["typeKey"] })]);
  return { ...result, types: types.map((t) => ({ typeKey: t.typeKey, label: approvalTypeLabel(t.typeKey) })).sort((a, b) => a.label.localeCompare(b.label)) };
}

export interface ApprovalDetail extends ApprovalListItem {
  subjectType: string;
  subjectId: string;
  description: ApprovalDescription;
  viewerCanDecide: boolean;
  viewerIsOverride: boolean;
  viewerCanCancel: boolean;
  viewerIsRequester: boolean;
}

/** One request with everything the detail page shows, or null when it does not exist or this viewer may not see it. */
export async function get(requestId: string, viewer: ViewerInfo): Promise<ApprovalDetail | null> {
  if (!z.uuid().safeParse(requestId).success) return null;
  const row = await db.approvalRequest.findUnique({ where: { id: requestId }, include: listInclude });
  if (!row) return null;
  if (!canView({ viewer, request: row, steps: row.steps })) return null;

  const decision = canDecide({ actor: viewer, request: row, steps: row.steps });
  const cancellable = canCancel({ actor: viewer, request: row });

  let description: ApprovalDescription = {};
  try {
    const described = (await getApprovalHandler(row.typeKey)?.describe(info(row))) ?? {};
    description = { ...described, linkPath: sanitizeLinkPath(described.linkPath) ?? undefined };
  } catch (error) {
    console.error("[approvals] describe failed:", error instanceof Error ? error.message : "unknown error");
  }

  return {
    ...toItem(row),
    subjectType: row.subjectType,
    subjectId: row.subjectId,
    description,
    viewerCanDecide: decision.ok,
    viewerIsOverride: decision.ok && decision.viaOverride,
    viewerCanCancel: cancellable.ok,
    viewerIsRequester: viewer.id === row.requesterId,
  };
}
