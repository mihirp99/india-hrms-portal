import { HandlerRefusal, registerApprovalHandler } from "@/modules/approvals/handlers";
import { dbDateToIso, evaluateWfhRequest, formatDateRange, formatWfhDays, istToday } from "./rules";

/**
 * How the approvals engine finishes a work-from-home request. Callbacks run inside the decision transaction.
 * This file imports only handlers.ts and pure rules (never the approvals service), so there is no import cycle.
 */

interface WfhPayload {
  from?: string;
  to?: string;
  days?: number;
  reason?: string;
  appliedBy?: string;
}

registerApprovalHandler("wfh", {
  label: "Work from home",
  async onApproved({ request, tx }) {
    const row = await tx.wfhRequest.findUnique({
      where: { id: request.subjectId },
      include: { employee: { select: { id: true, dateOfJoining: true, dateOfLeaving: true, status: true } } },
    });
    if (!row) throw new HandlerRefusal("The work-from-home request behind this approval no longer exists.");
    if (row.status !== "PENDING") throw new HandlerRefusal(`This work-from-home request is already ${row.status.toLowerCase()}.`);

    const today = istToday();
    const startDate = dbDateToIso(row.startDate);
    const endDate = dbDateToIso(row.endDate);
    if (endDate < today) throw new HandlerRefusal("This work-from-home request is entirely in the past and can no longer be approved.");

    const [otherWfh, leave, holidays] = await Promise.all([
      tx.wfhRequest.findMany({
        where: { employeeId: row.employeeId, status: "APPROVED", id: { not: row.id } },
        select: { startDate: true, endDate: true },
      }),
      tx.leaveRequest.findMany({
        where: { employeeId: row.employeeId, status: { in: ["PENDING", "APPROVED"] } },
        select: { startDate: true, endDate: true, status: true, leaveType: { select: { name: true } } },
      }),
      tx.holiday.findMany({
        where: { isOptional: false, date: { gte: row.startDate, lte: row.endDate } },
        select: { date: true },
      }),
    ]);

    const evaluation = evaluateWfhRequest({
      // Approval may happen after the start date if the request was made for today. Allow a start in the past only when
      // the range has not fully ended; evaluateWfhRequest itself refuses a past start, so pass today as the earlier of the two.
      today: startDate < today ? startDate : today,
      employee: {
        dateOfJoining: dbDateToIso(row.employee.dateOfJoining),
        dateOfLeaving: row.employee.dateOfLeaving ? dbDateToIso(row.employee.dateOfLeaving) : null,
        status: row.employee.status,
      },
      startDate,
      endDate,
      reason: row.reason,
      holidays: new Set(holidays.map((h) => dbDateToIso(h.date))),
      existing: [
        ...otherWfh.map((r) => ({
          startDate: dbDateToIso(r.startDate),
          endDate: dbDateToIso(r.endDate),
          status: "APPROVED" as const,
          label: "another approved work-from-home request",
        })),
        ...leave.map((r) => ({
          startDate: dbDateToIso(r.startDate),
          endDate: dbDateToIso(r.endDate),
          status: r.status as "PENDING" | "APPROVED",
          label: r.leaveType.name,
        })),
      ],
    });
    if (!evaluation.ok) throw new HandlerRefusal(evaluation.errors[0] ?? "This work-from-home request can no longer be approved.");
    if (evaluation.days !== row.days) throw new HandlerRefusal("The working days on this request no longer match the holiday calendar. Ask the employee to request again.");

    const updated = await tx.wfhRequest.updateMany({ where: { id: row.id, status: "PENDING" }, data: { status: "APPROVED", decidedAt: new Date() } });
    if (updated.count !== 1) throw new HandlerRefusal("This work-from-home request was changed a moment ago. Please refresh and try again.");
  },
  async onRejected({ request, tx }) {
    await tx.wfhRequest.updateMany({ where: { id: request.subjectId, status: "PENDING" }, data: { status: "REJECTED", decidedAt: new Date() } });
  },
  async onCancelled({ request, tx }) {
    await tx.wfhRequest.updateMany({ where: { id: request.subjectId, status: "PENDING" }, data: { status: "CANCELLED", cancelledAt: new Date() } });
  },
  describe(request) {
    const p = (request.payload ?? {}) as WfhPayload;
    const details: Array<{ label: string; value: string }> = [];
    if (p.from && p.to) details.push({ label: "Dates", value: formatDateRange(p.from, p.to) });
    if (typeof p.days === "number") details.push({ label: "Working days", value: formatWfhDays(p.days) });
    if (p.reason) details.push({ label: "Reason", value: p.reason });
    if (p.appliedBy) details.push({ label: "Requested by", value: `${p.appliedBy} on behalf of the employee` });
    return { details, linkPath: `/modules/wfh/${request.subjectId}` };
  },
});
