import type { Role } from "@/lib/rbac/roles";
/** Pure rules for My profile. No database, so unit tests can import this file. */

export function canEditOwnContact(status: "ACTIVE" | "ON_NOTICE" | "EXITED"): boolean {
  return status !== "EXITED";
}

export const NO_EMPLOYEE_MESSAGE =
  "Your portal login is not linked to an employee record yet, so there is no profile to show. Ask HR to open Employee master, find or create your record, and link your login to it.";

export const PROFILE_DOCUMENT_KINDS = ["PAN", "AADHAAR", "UAN"] as const;
export type ProfileDocumentKind = (typeof PROFILE_DOCUMENT_KINDS)[number];

export const DOCUMENT_KIND_LABELS: Record<ProfileDocumentKind, string> = {
  PAN: "PAN",
  AADHAAR: "Aadhaar",
  UAN: "UAN",
};

export function isProfileDocumentKind(value: unknown): value is ProfileDocumentKind {
  return typeof value === "string" && (PROFILE_DOCUMENT_KINDS as readonly string[]).includes(value);
}

/** Super Admin must not see statutory files, including their own. */
export function canViewOwnStatutory(role: Role): boolean {
  return role !== "SUPER_ADMIN";
}

/** Who may open another employee's statutory file. The employee may open only their own. Super Admin may open none. */
export function canReviewProfileDocuments(role: Role): boolean {
  return role === "ADMIN" || role === "HR" || role === "FINANCE";
}

export function canOpenProfileDocument(opts: {
  role: Role;
  viewerEmployeeId: string | null;
  documentEmployeeId: string;
}): boolean {
  if (!canViewOwnStatutory(opts.role)) return false;
  if (canReviewProfileDocuments(opts.role)) return true;
  return opts.viewerEmployeeId === opts.documentEmployeeId;
}

export const PROFILE_FILE_MAX_BYTES = 10 * 1024 * 1024;

const ALLOWED: Record<string, { contentType: string; magic: "pdf" | "jpeg" | "png" }> = {
  ".pdf": { contentType: "application/pdf", magic: "pdf" },
  ".jpg": { contentType: "image/jpeg", magic: "jpeg" },
  ".jpeg": { contentType: "image/jpeg", magic: "jpeg" },
  ".png": { contentType: "image/png", magic: "png" },
};

export const PROFILE_FILE_ACCEPT = ".pdf,.jpg,.jpeg,.png";

export function extensionOf(fileName: string): string {
  const match = fileName.trim().toLowerCase().match(/\.[a-z0-9]+$/);
  return match?.[0] ?? "";
}

export function contentTypeForProfileFile(fileName: string): string | null {
  return ALLOWED[extensionOf(fileName)]?.contentType ?? null;
}

export function storedProfileFileName(id: string, originalFileName: string): string {
  return `${id}${extensionOf(originalFileName) || ".bin"}`;
}

function magicOk(kind: "pdf" | "jpeg" | "png", bytes: Uint8Array): boolean {
  if (kind === "pdf") return bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  if (kind === "jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
}

export function validateProfileUpload(meta: { fileName: string; contentType?: string; byteSize: number; bytes?: Uint8Array }): string | null {
  if (!meta.fileName.trim()) return "Choose a file to upload.";
  const ext = extensionOf(meta.fileName);
  const allowed = ALLOWED[ext];
  if (!allowed) return "Use a PDF, JPG, JPEG or PNG file.";
  if (meta.contentType && meta.contentType !== "application/octet-stream" && meta.contentType !== allowed.contentType) {
    return "That file type does not match its name. Choose another file.";
  }
  if (!Number.isFinite(meta.byteSize) || meta.byteSize <= 0) return "The file looks empty. Choose another file.";
  if (meta.byteSize > PROFILE_FILE_MAX_BYTES) return "The file is too large. Use a file of 10 MB or less.";
  if (meta.bytes && !magicOk(allowed.magic, meta.bytes)) return "That file does not look like the type its name says. Choose another file.";
  return null;
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Full Aadhaar is accepted, but only the last 4 digits are kept. */
export function aadhaarLast4FromInput(value: string): string | null {
  const digits = value.replace(/\s/g, "");
  if (/^\d{4}$/.test(digits) || /^\d{12}$/.test(digits)) return digits.slice(-4);
  return null;
}

export function addressesMatch(
  permanent: { line1: string | null; line2: string | null; country: string | null; state: string | null; city: string | null; pin: string | null },
  current: { line1: string | null; line2: string | null; country: string | null; state: string | null; city: string | null; pin: string | null },
): boolean {
  return (
    (permanent.line1 ?? "") === (current.line1 ?? "") &&
    (permanent.line2 ?? "") === (current.line2 ?? "") &&
    (permanent.country ?? "") === (current.country ?? "") &&
    (permanent.state ?? "") === (current.state ?? "") &&
    (permanent.city ?? "") === (current.city ?? "") &&
    (permanent.pin ?? "") === (current.pin ?? "")
  );
}

export function formatAddress(parts: { line1: string | null; line2: string | null; city: string | null; state: string | null; pin: string | null; country: string | null }): string | null {
  const line = [parts.line1, parts.line2, parts.city, parts.state, parts.pin, parts.country].map((part) => part?.trim()).filter(Boolean);
  return line.length ? line.join(", ") : null;
}
