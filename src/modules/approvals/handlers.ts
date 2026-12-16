import type { Prisma } from "@/generated/prisma/client";

/**
 * APPROVAL HANDLERS - how a business module plugs into the approvals engine.
 *
 * The engine only knows "request approved / rejected / cancelled". What that MEANS (deduct leave balance,
 * mark attendance corrected, confirm a work-from-home day) belongs to the module that owns the request type.
 * That module registers one handler for its `typeKey`:
 *
 *   registerApprovalHandler("leave", {
 *     label: "Leave",
 *     async onApproved({ request, tx }) {
 *       await tx.leaveRequest.update({ where: { id: request.subjectId }, data: { status: "APPROVED" } });
 *     },
 *     async onRejected({ request, tx }) { ... },
 *     async onCancelled({ request, tx }) { ... },
 *     describe: (request) => ({ details: [{ label: "Dates", value: String((request.payload as LeavePayload).dates) }] }),
 *   });
 *
 * The three `on...` callbacks run INSIDE the same database transaction as the decision, using `tx`. If a callback
 * throws, the whole decision is rolled back and the approver sees an error - so the approval and the business
 * outcome can never get out of step. Keep them fast and use `tx` (not the global `db`) for writes. Do not send
 * emails from them; the engine already notifies the people involved.
 *
 * Register your handler in a file of your own module and add one import line to src/modules/approvals/register.ts.
 * See docs/ENGINES.md for a full example. No server-only imports here, so this file is easy to unit test.
 */

/** What a handler (and the detail screen) can see of a request. */
export interface ApprovalRequestInfo {
  id: string;
  typeKey: string;
  subjectType: string;
  subjectId: string;
  requesterId: string;
  title: string;
  summary: string;
  payload: unknown;
}

export interface ApprovalHandlerContext {
  request: ApprovalRequestInfo;
  /** The transaction the decision runs in. Use it for every write you make. */
  tx: Prisma.TransactionClient;
  /** Who made the decision. */
  actorId: string;
}

export interface ApprovalDescription {
  /** Extra label/value rows shown on the request detail page. Plain text only. */
  details?: Array<{ label: string; value: string }>;
  /** Internal portal path to the underlying record (for example the leave application). */
  linkPath?: string;
}

export interface ApprovalHandler {
  /** Human name of the request type, for example "Leave". Falls back to the typeKey. */
  label?: string;
  onApproved(context: ApprovalHandlerContext): Promise<void> | void;
  onRejected(context: ApprovalHandlerContext): Promise<void> | void;
  onCancelled(context: ApprovalHandlerContext): Promise<void> | void;
  describe(request: ApprovalRequestInfo): Promise<ApprovalDescription> | ApprovalDescription;
}

/**
 * Throw this from onApproved / onRejected / onCancelled when the business rule says "not possible" (for example
 * "not enough leave balance"). The decision is rolled back exactly as for any other error, but the approver is
 * shown YOUR message instead of the generic "could not be saved" text. Keep the message plain English, no secrets.
 */
export class HandlerRefusal extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HandlerRefusal";
  }
}

/** True for a HandlerRefusal even when the class was loaded twice by the bundler (compares the name, not the identity). */
export function isHandlerRefusal(error: unknown): error is HandlerRefusal {
  return error instanceof Error && error.name === "HandlerRefusal";
}

const TYPE_KEY = /^[a-z][a-z0-9_-]{0,49}$/;

// Next.js can load a module more than once (one copy per route bundle), so the registry lives on globalThis.
const globalForHandlers = globalThis as unknown as { __hrmsApprovalHandlers?: Map<string, ApprovalHandler> };
const handlers: Map<string, ApprovalHandler> = (globalForHandlers.__hrmsApprovalHandlers ??= new Map());

/** Registers (or replaces) the handler for a request type. Call it once, at module load. */
export function registerApprovalHandler(typeKey: string, handler: ApprovalHandler): void {
  if (!TYPE_KEY.test(typeKey)) throw new Error(`Invalid approval type key "${typeKey}". Use lowercase letters, digits, "_" or "-".`);
  for (const fn of ["onApproved", "onRejected", "onCancelled", "describe"] as const) {
    if (typeof handler[fn] !== "function") throw new Error(`Approval handler "${typeKey}" must provide ${fn}().`);
  }
  handlers.set(typeKey, handler);
}

export function getApprovalHandler(typeKey: string): ApprovalHandler | undefined {
  return handlers.get(typeKey);
}

export function listApprovalTypes(): Array<{ typeKey: string; label: string }> {
  return [...handlers.entries()].map(([typeKey, h]) => ({ typeKey, label: h.label ?? typeKey })).sort((a, b) => a.label.localeCompare(b.label));
}

export function approvalTypeLabel(typeKey: string): string {
  return handlers.get(typeKey)?.label ?? typeKey;
}

/** For tests only. */
export function clearApprovalHandlersForTests(): void {
  handlers.clear();
}
