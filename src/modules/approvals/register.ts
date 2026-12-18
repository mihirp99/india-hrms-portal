/**
 * Every approval handler is registered by importing its file here (the import runs the registerApprovalHandler call).
 * When you build a module that creates approvals, add ONE line below and keep this list sorted:
 *
 *   import "@/modules/wfh/approval-handler";
 */
import "./sample-handler";
import "@/modules/leave/approval-handler";
import "@/modules/regularisation/approval-handler";
import "@/modules/wfh/approval-handler";
// Reporting-manager approvers (manager first, then HR) for the request types that opt in; see employees/approver-resolver.ts.
import "@/modules/employees/approver-resolver";
