import { randomInt } from "node:crypto";

/**
 * Password rules and temporary-password generation. Pure functions (no database),
 * so they are easy to unit test. Used by the Change-password page and by Admin user management.
 */

export const MIN_PASSWORD_LENGTH = 10;
export const MAX_PASSWORD_LENGTH = 128;

// No look-alike characters (0/O, 1/l/I) so a temporary password can be read out or typed without mistakes.
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const DIGITS = "23456789";
const TEMP_LENGTH = 12;

function pick(chars: string): string {
  return chars[randomInt(chars.length)];
}

/** A random 12-character password with at least one upper-case letter, lower-case letter and digit. */
export function generateTempPassword(): string {
  const all = UPPER + LOWER + DIGITS;
  const chars = [pick(UPPER), pick(LOWER), pick(DIGITS)];
  while (chars.length < TEMP_LENGTH) chars.push(pick(all));
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}

/** Returns a friendly error message, or null when the new password is acceptable. */
export function validateNewPassword(password: string, context: { email?: string; name?: string; currentPassword?: string } = {}): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (password.length > MAX_PASSWORD_LENGTH) return `Use at most ${MAX_PASSWORD_LENGTH} characters.`;
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password)) return "Use both upper-case and lower-case letters.";
  if (!/[0-9]/.test(password)) return "Include at least one number.";
  if (context.currentPassword !== undefined && password === context.currentPassword) return "Choose a password different from your current one.";

  const lower = password.toLowerCase();
  const emailName = context.email?.split("@")[0]?.toLowerCase();
  if (emailName && emailName.length >= 4 && lower.includes(emailName)) return "Do not use your email name in your password.";
  const firstName = context.name?.trim().split(/\s+/)[0]?.toLowerCase();
  if (firstName && firstName.length >= 4 && lower.includes(firstName)) return "Do not use your name in your password.";
  return null;
}
