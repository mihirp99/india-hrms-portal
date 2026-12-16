import { STATUS_LABELS, type EmployeeStatus } from "./schema";
import { SENSITIVE_LABELS, isSensitiveField } from "./sensitive-fields";

/**
 * Turns an audit row about an employee into one readable sentence for the Activity tab. Pure.
 * The audit detail only ever holds field NAMES and codes, so nothing sensitive can appear here.
 */

export const FIELD_LABELS: Record<string, string> = {
  firstName: "first name",
  lastName: "last name",
  workEmail: "work email",
  personalEmail: "personal email",
  phone: "phone",
  dateOfBirth: "date of birth",
  gender: "gender",
  dateOfJoining: "date of joining",
  employmentType: "employment type",
  workMode: "work mode",
  departmentId: "department",
  designationId: "designation",
  locationId: "location",
  reportingManagerId: "reporting manager",
  emergencyContactName: "emergency contact name",
  emergencyContactPhone: "emergency contact phone",
  address: "address",
};

function list(value: unknown, labels: Record<string, string>): string {
  if (!Array.isArray(value)) return "";
  return value.filter((v): v is string => typeof v === "string").map((v) => labels[v] ?? "a field").join(", ");
}

function statusLabel(value: unknown): string {
  return typeof value === "string" && value in STATUS_LABELS ? STATUS_LABELS[value as EmployeeStatus] : "unknown";
}

export function describeActivity(action: string, detail: unknown): string {
  const d = (detail && typeof detail === "object" ? detail : {}) as Record<string, unknown>;
  switch (action) {
    case "employee.created":
      return "Employee record created.";
    case "employee.updated": {
      const fields = list(d.changed, FIELD_LABELS);
      return fields ? `Details updated: ${fields}.` : "Details updated.";
    }
    case "employee.sensitive_updated":
      return `Sensitive details saved: ${list(d.fields, SENSITIVE_LABELS) || "fields"}.`;
    case "employee.sensitive_cleared":
      return "All sensitive details were removed.";
    case "employee.sensitive_viewed":
      return `Revealed ${typeof d.field === "string" && isSensitiveField(d.field) ? SENSITIVE_LABELS[d.field] : "a sensitive field"}.`;
    case "employee.status_changed":
      return `Status changed from ${statusLabel(d.from)} to ${statusLabel(d.to)}${typeof d.dateOfLeaving === "string" ? ` (last working day ${d.dateOfLeaving})` : ""}.`;
    case "employee.manager_changed": {
      const from = typeof d.from === "string" ? d.from : null;
      const to = typeof d.to === "string" ? d.to : null;
      return to ? `Reporting manager set to ${to}${from ? ` (was ${from})` : ""}.` : `Reporting manager removed${from ? ` (was ${from})` : ""}.`;
    }
    case "employee.user_linked":
      return "A portal login was linked.";
    case "employee.user_unlinked":
      return "The portal login was unlinked.";
    case "employee.login_created":
      return "A portal login was created.";
    default:
      return action;
  }
}
