import { z } from "zod";

/**
 * Organisation masters: departments, designations and office locations.
 * Pure validation (no database) so it can be unit tested.
 */

export const MASTER_KINDS = ["department", "designation", "location"] as const;
export type MasterKind = (typeof MASTER_KINDS)[number];

export const MASTER_LABELS: Record<MasterKind, { singular: string; plural: string; hasCode: boolean }> = {
  department: { singular: "Department", plural: "Departments", hasCode: true },
  designation: { singular: "Designation", plural: "Designations", hasCode: true },
  location: { singular: "Location", plural: "Locations", hasCode: false },
};

export const masterKindSchema = z.enum(MASTER_KINDS);

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();

const name = z
  .string()
  .transform(collapse)
  .pipe(z.string().min(2, "Enter a name of at least 2 characters.").max(80, "The name is too long (80 characters at most)."));

const code = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9_-]{1,9}$/, "The code must be 2 to 10 characters: letters, digits, - or _ (for example ENG)."));

export const departmentSchema = z.object({ name, code });
export const designationSchema = z.object({ name, code });
export const locationSchema = z.object({
  name,
  address: z
    .string()
    .trim()
    .max(300, "The address is too long (300 characters at most).")
    .transform((v) => (v === "" ? null : v)),
});

export const masterIdSchema = z.uuid("Unknown record.");

export function schemaFor(kind: MasterKind) {
  return kind === "department" ? departmentSchema : kind === "designation" ? designationSchema : locationSchema;
}

/** Returns a friendly message when a master is still used and therefore cannot be deleted, otherwise null. */
export function deleteBlockedReason(kind: MasterKind, employeeCount: number): string | null {
  if (employeeCount <= 0) return null;
  const label = MASTER_LABELS[kind].singular.toLowerCase();
  return `This ${label} is used by ${employeeCount} employee${employeeCount === 1 ? "" : "s"}, so it cannot be deleted. Deactivate it instead and it will no longer be offered for new employees.`;
}
