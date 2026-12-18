/** Pure rules for My profile. No database, so unit tests can import this file. */

export function canEditOwnContact(status: "ACTIVE" | "ON_NOTICE" | "EXITED"): boolean {
  return status !== "EXITED";
}

export const NO_EMPLOYEE_MESSAGE =
  "Your portal login is not linked to an employee record yet, so there is no profile to show. Ask HR to open Employee master, find or create your record, and link your login to it.";
