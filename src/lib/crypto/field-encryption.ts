import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * FIELD ENCRYPTION - AES-256-GCM for sensitive values stored in the database (PAN, Aadhaar last 4, UAN).
 * Pure Node code (no database, no `server-only`) so it can be unit tested with `npm test`.
 *
 * Stored token format (all parts are base64url, so it is safe in a text column):
 *
 *   enc:v1:<key id>:<iv>:<auth tag>:<ciphertext>
 *
 * - `v1`      = the format version. A future algorithm becomes `v2`; old rows keep decrypting.
 * - `key id`  = the first 8 hex characters of SHA-256(key). It is NOT secret and tells decrypt() which key to use,
 *               which is what makes key rotation possible: set the new key as FIELD_ENCRYPTION_KEY, keep the old
 *               one in FIELD_ENCRYPTION_KEY_PREVIOUS, and old rows still open while new writes use the new key.
 * - `iv`      = a fresh random 96-bit nonce per encryption (the same value never encrypts to the same token twice).
 * - `aad`     = "additional authenticated data" such as "employee_sensitive:<id>:panNumber". It is not stored, but it is
 *               bound into the authentication tag, so a token copied into another row or field fails to decrypt.
 *
 * Any change to the token (flipped bit, truncation, wrong key, wrong context) makes decrypt() throw
 * FieldEncryptionError("...could not be verified"); a damaged value is never returned silently.
 * Never log plaintext or keys.
 */

export const FIELD_ENCRYPTION_ENV = "FIELD_ENCRYPTION_KEY";
export const FIELD_ENCRYPTION_PREVIOUS_ENV = "FIELD_ENCRYPTION_KEY_PREVIOUS";

const PREFIX = "enc";
const VERSION = "v1";
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;

export class FieldEncryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FieldEncryptionError";
  }
}

export interface FieldKey {
  id: string;
  key: Buffer;
}

export interface Keyring {
  /** The key used for every new encryption. */
  current: FieldKey;
  /** Every key a stored token may have been written with (current first), looked up by id. */
  byId: ReadonlyMap<string, FieldKey>;
}

export const KEY_HELP =
  `Generate one with "npm run secret:field" (32 random bytes, base64) and put it in ${FIELD_ENCRYPTION_ENV} in the server .env. ` +
  "Back it up somewhere safe: without it the encrypted employee details can never be read again.";

export function keyIdOf(key: Buffer): string {
  return createHash("sha256").update(key).digest("hex").slice(0, 8);
}

/** Turns a base64 string into a validated 32-byte key. Throws a message that says what is wrong and how to fix it. */
export function parseKey(value: string, name = FIELD_ENCRYPTION_ENV): FieldKey {
  const trimmed = value.trim();
  const key = Buffer.from(trimmed, "base64");
  // Buffer.from() silently ignores bad characters, so compare against the canonical encoding to reject typos.
  const canonical = key.toString("base64");
  const normalise = (s: string) => s.replace(/=+$/, "").replace(/-/g, "+").replace(/_/g, "/");
  if (key.length !== KEY_BYTES || normalise(canonical) !== normalise(trimmed)) {
    throw new FieldEncryptionError(`${name} must be a 32-byte key encoded as base64 (44 characters). ${KEY_HELP}`);
  }
  return { id: keyIdOf(key), key };
}

/** Builds the keyring from environment-style values. Throws a clear message when the key is missing or invalid. */
export function loadKeyring(env: Record<string, string | undefined> = process.env): Keyring {
  const raw = env[FIELD_ENCRYPTION_ENV];
  if (!raw || !raw.trim()) {
    throw new FieldEncryptionError(`Sensitive employee details are switched off because ${FIELD_ENCRYPTION_ENV} is not set. ${KEY_HELP}`);
  }
  const current = parseKey(raw);
  const byId = new Map<string, FieldKey>([[current.id, current]]);
  const previous = env[FIELD_ENCRYPTION_PREVIOUS_ENV];
  if (previous && previous.trim()) {
    for (const part of previous.split(",")) {
      if (!part.trim()) continue;
      const old = parseKey(part, FIELD_ENCRYPTION_PREVIOUS_ENV);
      if (!byId.has(old.id)) byId.set(old.id, old);
    }
  }
  return { current, byId };
}

const b64 = (buf: Buffer) => buf.toString("base64url");

export function encryptField(plaintext: string, keyring: Keyring, aad: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", keyring.current.key, iv, { authTagLength: TAG_BYTES });
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [PREFIX, VERSION, keyring.current.id, b64(iv), b64(cipher.getAuthTag()), b64(ciphertext)].join(":");
}

export function isEncryptedToken(value: string): boolean {
  return value.startsWith(`${PREFIX}:${VERSION}:`) && value.split(":").length === 6;
}

export function decryptField(token: string, keyring: Keyring, aad: string): string {
  const parts = token.split(":");
  if (parts.length !== 6 || parts[0] !== PREFIX) throw new FieldEncryptionError("The stored value is not in the expected encrypted format.");
  if (parts[1] !== VERSION) throw new FieldEncryptionError(`The stored value uses an unsupported encryption version (${parts[1].slice(0, 10)}).`);
  const [, , keyId, ivPart, tagPart, dataPart] = parts;

  const key = keyring.byId.get(keyId);
  if (!key) {
    throw new FieldEncryptionError(
      `The stored value was encrypted with a key (${keyId.slice(0, 16)}) that is not configured. Add the old key to ${FIELD_ENCRYPTION_PREVIOUS_ENV}.`,
    );
  }

  try {
    const iv = Buffer.from(ivPart, "base64url");
    const tag = Buffer.from(tagPart, "base64url");
    if (iv.length !== IV_BYTES || tag.length !== TAG_BYTES) throw new Error("bad lengths");
    const decipher = createDecipheriv("aes-256-gcm", key.key, iv, { authTagLength: TAG_BYTES });
    decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    // Deliberately vague: do not reveal whether the tag, the data or the context was wrong.
    throw new FieldEncryptionError("The stored value could not be verified (it was changed, copied from another record, or the key is wrong).");
  }
}

/** True when the token was written with a key other than the current one, so it can be re-encrypted. */
export function needsReencryption(token: string, keyring: Keyring): boolean {
  return token.split(":")[2] !== keyring.current.id;
}

export function generateFieldKey(): string {
  return randomBytes(KEY_BYTES).toString("base64");
}
