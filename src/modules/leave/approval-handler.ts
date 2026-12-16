import { HandlerRefusal, registerApprovalHandler } from "@/modules/approvals/handlers";
import { debitRequest } from "./ledger";
import { formatDateRange, formatDays, formatIsoDate, istToday, HALF_LABELS, RELATIONSHIPS, type LeaveHalf, type RelationshipKey } from "./rules";

/**
 * How the approvals engine finishes a leave request (see docs/ENGINES.md). The engine runs these callbacks INSIDE the
 * decision's transaction, so "approved" and "days deducted" can never disagree:
 *  - onApproved: re-checks the balance under a lock and writes the DEBIT rows, then marks the request APPROVED;
 *  - onRejected / onCancelled: nothing was deducted yet, so only the status changes.
 * The employee is notified by the engine ("Approved: ..." / "Rejected: ...", with the approver's comment).
 * This file imports only handlers.ts and ledger.ts (never the approvals service), so there is no import cycle.
 */

interface LeavePayload {
  leaveType?: string;
  from?: string;
  to?: string;
  days?: number;
  startHalf?: LeaveHalf;
  endHalf?: LeaveHalf;
  reason?: string;
  eventDate?: string;
  expectedDeliveryDate?: string;
  relationship?: string;
  proofDeclared?: boolean;
  exception?: string;
  appliedBy?: string;
}

registerApprovalHandler("leave", {
  label: "Leave",
  async onApproved({ request, tx, actorId }) {
    const leave = await tx.leaveRequest.findUnique({ where: { id: request.subjectId }, include: { leaveType: { select: { name: true, allowNegativeBalance: true, accrualMode: true, advanceDaysAllowed: true } } } });
    if (!leave) throw new HandlerRefusal("The leave request behind this approval no longer exists.");
    if (leave.status !== "PENDING") throw new HandlerRefusal(`This leave request is already ${leave.status.toLowerCase()}.`);
    await debitRequest(tx, leave, leave.leaveType, actorId, istToday());
    const updated = await tx.leaveRequest.updateMany({ where: { id: leave.id, status: "PENDING" }, data: { status: "APPROVED", decidedAt: new Date() } });
    if (updated.count !== 1) throw new HandlerRefusal("This leave request was changed a moment ago. Please refresh and try again.");
  },
  async onRejected({ request, tx }) {
    await tx.leaveRequest.updateMany({ where: { id: request.subjectId, status: "PENDING" }, data: { status: "REJECTED", decidedAt: new Date() } });
  },
  async onCancelled({ request, tx }) {
    await tx.leaveRequest.updateMany({ where: { id: request.subjectId, status: "PENDING" }, data: { status: "CANCELLED", cancelledAt: new Date() } });
  },
  describe(request) {
    const p = (request.payload ?? {}) as LeavePayload;
    const details: Array<{ label: string; value: string }> = [];
    if (p.leaveType) details.push({ label: "Leave type", value: p.leaveType });
    if (p.from && p.to) details.push({ label: "Dates", value: formatDateRange(p.from, p.to) });
    if (typeof p.days === "number") details.push({ label: "Leave days", value: formatDays(p.days) });
    if (p.from && p.to && p.from === p.to && p.startHalf && p.startHalf !== "FULL") details.push({ label: "Half day", value: HALF_LABELS[p.startHalf] });
    if (p.from && p.to && p.from !== p.to) {
      if (p.startHalf && p.startHalf !== "FULL") details.push({ label: "First day", value: HALF_LABELS[p.startHalf] });
      if (p.endHalf && p.endHalf !== "FULL") details.push({ label: "Last day", value: HALF_LABELS[p.endHalf] });
    }
    if (p.reason) details.push({ label: "Reason", value: p.reason });
    if (p.eventDate) details.push({ label: "Event date", value: formatIsoDate(p.eventDate) });
    if (p.expectedDeliveryDate) details.push({ label: "Expected delivery date", value: formatIsoDate(p.expectedDeliveryDate) });
    if (p.relationship) details.push({ label: "Relationship", value: RELATIONSHIPS[p.relationship as RelationshipKey] ?? p.relationship });
    if (p.proofDeclared) details.push({ label: "Proof", value: "The employee declares they hold it. HR verifies." });
    if (p.exception) details.push({ label: "HR exception", value: p.exception });
    if (p.appliedBy) details.push({ label: "Applied by", value: `${p.appliedBy} on behalf of the employee` });
    return { details, linkPath: `/modules/leave/${request.subjectId}` };
  },
});

