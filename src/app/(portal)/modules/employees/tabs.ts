export const EMPLOYEE_TABS = [
  { value: "overview", label: "Overview" },
  { value: "employment", label: "Employment" },
  { value: "contact", label: "Contact" },
  { value: "sensitive", label: "Sensitive" },
  { value: "access", label: "Portal access" },
  { value: "reporting", label: "Reporting line" },
  { value: "activity", label: "Activity" },
] as const;

export type EmployeeTab = (typeof EMPLOYEE_TABS)[number]["value"];
