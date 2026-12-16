/**
 * The sensitive employee fields: names, labels, masking and the encryption context. Pure (no database, no keys),
 * so it is shared by the server code and the unit tests. The VALUES are only ever handled in sensitive.ts.
 */

export const SENSITIVE_FIELDS = ["panNumber", "aadhaarLast4", "bankAccountNumber", "bankIfsc", "bankName", "uanNumber"] as const;
export type SensitiveField = (typeof SENSITIVE_FIELDS)[number];

export const SENSITIVE_LABELS: Record<SensitiveField, string> = {
  panNumber: "PAN",
  aadhaarLast4: "Aadhaar (last 4 digits)",
  bankAccountNumber: "Bank account number",
  bankIfsc: "Bank IFSC",
  bankName: "Bank name",
  uanNumber: "UAN (PF)",
};

export function isSensitiveField(value: unknown): value is SensitiveField {
  return typeof value === "string" && (SENSITIVE_FIELDS as readonly string[]).includes(value);
}

/**
 * What to show instead of the value: everything hidden except the last four characters, for example XXXXXX1234.
 * Aadhaar only ever holds 4 digits, so it is shown in the usual "XXXX XXXX 1234" form; the bank name is not a
 * number and is simply reported as "On file".
 */
export function maskSensitive(field: SensitiveField, value: string): string {
  if (field === "aadhaarLast4") return `XXXX XXXX ${value.slice(-4)}`;
  if (field === "bankName") return "On file";
  const visible = value.slice(-4);
  return `${"X".repeat(Math.max(value.length - visible.length, 4))}${visible}`;
}

/** Binds an encrypted value to its row and field so it cannot be copied elsewhere (see field-encryption.ts). */
export function sensitiveAad(employeeId: string, field: SensitiveField): string {
  return `employee_sensitive:${employeeId}:${field}`;
}

/** Column of EmployeeSensitive that holds the encrypted token of each field. */
export const SENSITIVE_COLUMNS = {
  panNumber: "panNumberEnc",
  aadhaarLast4: "aadhaarLast4Enc",
  bankAccountNumber: "bankAccountNumberEnc",
  bankIfsc: "bankIfscEnc",
  bankName: "bankNameEnc",
  uanNumber: "uanNumberEnc",
} as const satisfies Record<SensitiveField, string>;
