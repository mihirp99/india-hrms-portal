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

/** Finance reviews employment and statutory details only. */
const FINANCE_TABS: readonly EmployeeTab[] = ["overview", "employment", "sensitive", "reporting"];

export function employeeTabsFor(opts: { personal: boolean; sensitive: boolean }) {
  return EMPLOYEE_TABS.filter((tab) => (opts.sensitive || tab.value !== "sensitive") && (opts.personal || FINANCE_TABS.includes(tab.value)));
}
