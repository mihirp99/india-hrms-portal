import "server-only";
import { registerApproverResolver, type ApproverResolver } from "@/modules/approvals/resolver";
import { canAccessModule } from "@/modules/registry";
import { findReportingManager } from "./reporting";
import { buildApprovalSteps } from "./rules";

/**
 * REPORTING-MANAGER APPROVALS. This is the extension point described in src/modules/approvals/resolver.ts:
 * for the request types listed below, `resolveApprovers(typeKey, requesterId)` returns
 *
 *   [ the requester's reporting manager (when they have an active portal login), then anyone with the HR role ]
 *
 * and falls back to HR only when the requester has no employee record, no manager, or a manager who cannot approve
 * (no login, locked, or already left). Every other type keeps the default (HR only).
 *
 * To make a new request type use it, add its key here. To opt a type out again in your own module, call
 * registerApproverResolver(typeKey, defaultResolver) after this file has loaded.
 */
export const REPORTING_MANAGER_APPROVAL_TYPES = ["sample", "leave", "wfh", "regularisation"] as const;

export const reportingManagerResolver: ApproverResolver = async ({ typeKey, requesterId }) => {
  const manager = await findReportingManager(requesterId);
  // A manager whose role cannot open this kind of request is skipped, so the request goes straight to HR.
  const canOpen = !manager?.userRole || typeKey === "sample" || canAccessModule(manager.userRole, typeKey);
  return buildApprovalSteps({
    requesterUserId: requesterId,
    manager: manager && canOpen ? { userId: manager.userId, userActive: manager.userActive, employeeStatus: manager.status } : null,
  });
};

for (const typeKey of REPORTING_MANAGER_APPROVAL_TYPES) registerApproverResolver(typeKey, reportingManagerResolver);
