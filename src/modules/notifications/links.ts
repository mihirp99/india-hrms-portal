/**
 * Notification links must stay inside the portal. Only a path such as "/modules/approvals/abc" is accepted:
 * anything with a scheme, host, protocol-relative prefix ("//evil.example"), backslash, whitespace or control
 * character is refused, because browsers treat several of those as an external address.
 * No server code here, so it is safe to import from the browser and from unit tests.
 */

const MAX_LINK_LENGTH = 500;

export function isSafeInternalPath(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (value.length === 0 || value.length > MAX_LINK_LENGTH) return false;
  if (!value.startsWith("/") || value.startsWith("//")) return false;
  // Control characters, spaces and backslashes: browsers strip or rewrite them, which can turn "/\t/evil" into "//evil".
  if (/[\u0000-\u0020\u007f\\]/.test(value)) return false;
  try {
    const parsed = new URL(value, "http://portal.invalid");
    if (parsed.origin !== "http://portal.invalid") return false;
    return `${parsed.pathname}${parsed.search}${parsed.hash}` === value;
  } catch {
    return false;
  }
}

/** Returns the path when it is a safe internal path, otherwise null. */
export function sanitizeLinkPath(value: string | null | undefined): string | null {
  return isSafeInternalPath(value) ? value : null;
}
