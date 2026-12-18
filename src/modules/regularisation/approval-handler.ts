import { registerApprovalHandler } from "@/modules/approvals/handlers";
import { applyApprovedRegularisation } from "./effects";

/**
 * How the approvals engine finishes an attendance regularisation (see docs/ENGINES.md).
 * onApproved inserts REGULARISATION punches and refreshes the attendance day in the same transaction.
 */
registerApprovalHandler("regularisation", {
  label: "Attendance regularisation",
  async onApproved({ request, tx, actorId }) {
    await applyApprovedRegularisation(tx, request.subjectId, actorId);
  },
  async onRejected({ request, tx }) {
    await tx.regularisationRequest.updateMany({
      where: { id: request.subjectId, status: "PENDING" },
      data: { status: "REJECTED", decidedAt: new Date() },
    });
  },
  async onCancelled({ request, tx }) {
    await tx.regularisationRequest.updateMany({
      where: { id: request.subjectId, status: "PENDING" },
      data: { status: "CANCELLED", cancelledAt: new Date() },
    });
  },
  describe(request) {
    const p = (request.payload ?? {}) as {
      date?: string;
      reason?: string;
      employeeName?: string;
      employeeCode?: string;
      appliedBy?: string;
      punches?: Array<{ label: string; at: string }>;
    };
    const details: Array<{ label: string; value: string }> = [];
    if (p.employeeName) details.push({ label: "Employee", value: p.employeeCode ? `${p.employeeName} (${p.employeeCode})` : p.employeeName });
    if (p.date) details.push({ label: "Day", value: p.date });
    if (p.punches?.length) details.push({ label: "Punches", value: p.punches.map((x) => `${x.label} ${x.at}`).join("; ") });
    if (p.reason) details.push({ label: "Reason", value: p.reason });
    if (p.appliedBy) details.push({ label: "Raised by", value: `${p.appliedBy} on behalf of the employee` });
    return { details, linkPath: `/modules/regularisation/${request.subjectId}` };
  },
});
