import "server-only";
import { db } from "@/lib/db";
import { decryptField, encryptField, FieldEncryptionError, loadKeyring, type Keyring } from "@/lib/crypto/field-encryption";
import { SENSITIVE_COLUMNS, SENSITIVE_FIELDS, maskSensitive, sensitiveAad, type SensitiveField } from "./sensitive-fields";

/**
 * Reading and writing the encrypted details of an employee. Only this file ever sees the plain values,
 * and the keys come from FIELD_ENCRYPTION_KEY (see src/lib/crypto/field-encryption.ts).
 */

/** Loads the keyring from the environment. Throws FieldEncryptionError with a fix-it message when the key is missing or invalid. */
export function getKeyring(): Keyring {
  return loadKeyring(process.env);
}

/** True when sensitive details can be saved and shown (a valid key is configured). */
export function isEncryptionConfigured(): boolean {
  try {
    getKeyring();
    return true;
  } catch {
    return false;
  }
}

export type SensitiveView =
  | { state: "none" }
  | { state: "unavailable"; message: string }
  | { state: "ok"; masks: Partial<Record<SensitiveField, string>> };

type Row = Partial<Record<(typeof SENSITIVE_COLUMNS)[SensitiveField], string | null>> | null;

/** Which fields have a stored value (no decryption needed, works even without the key). */
export function storedFields(row: Row): SensitiveField[] {
  if (!row) return [];
  return SENSITIVE_FIELDS.filter((f) => Boolean(row[SENSITIVE_COLUMNS[f]]));
}

/** Masked values for the screen. Never returns a plain value. */
export async function readSensitiveView(employeeId: string): Promise<SensitiveView> {
  const row = await db.employeeSensitive.findUnique({ where: { employeeId } });
  const stored = storedFields(row);
  if (!row || stored.length === 0) return { state: "none" };

  try {
    const keyring = getKeyring();
    const masks: Partial<Record<SensitiveField, string>> = {};
    for (const field of stored) {
      masks[field] = maskSensitive(field, decryptField(row[SENSITIVE_COLUMNS[field]] as string, keyring, sensitiveAad(employeeId, field)));
    }
    return { state: "ok", masks };
  } catch (error) {
    const message = error instanceof FieldEncryptionError ? error.message : "The sensitive details could not be read.";
    return { state: "unavailable", message };
  }
}

/** The plain value of ONE field. Callers must have written the audit row first. */
export async function readSensitiveValue(employeeId: string, field: SensitiveField): Promise<string | null> {
  const row = await db.employeeSensitive.findUnique({ where: { employeeId }, select: { [SENSITIVE_COLUMNS[field]]: true } });
  const token = row ? ((row as Record<string, string | null>)[SENSITIVE_COLUMNS[field]] ?? null) : null;
  if (!token) return null;
  return decryptField(token, getKeyring(), sensitiveAad(employeeId, field));
}

/** Encrypts the provided plain values into column data for a create or update. Fields not provided are left out. */
export function encryptSensitive(employeeId: string, values: Partial<Record<SensitiveField, string | undefined>>, keyring: Keyring): Record<string, string> {
  const data: Record<string, string> = {};
  for (const field of SENSITIVE_FIELDS) {
    const value = values[field];
    if (value !== undefined) data[SENSITIVE_COLUMNS[field]] = encryptField(value, keyring, sensitiveAad(employeeId, field));
  }
  return data;
}
