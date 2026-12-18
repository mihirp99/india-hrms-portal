import { z } from "zod";

/**
 * HR document library — pure validation (no database) so unit tests can import it.
 * HR uploads forms and files; download is limited by a simple visibility rule.
 */

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();

export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export const DOCUMENT_CATEGORIES = ["FORM", "HANDBOOK", "LETTER", "OTHER"] as const;
export type DocumentCategory = (typeof DOCUMENT_CATEGORIES)[number];

export const DOCUMENT_VISIBILITIES = ["EVERYONE", "ADMIN_HR", "ADMIN_HR_FINANCE"] as const;
export type DocumentVisibility = (typeof DOCUMENT_VISIBILITIES)[number];

export const CATEGORY_LABELS: Record<DocumentCategory, string> = {
  FORM: "Form",
  HANDBOOK: "Handbook",
  LETTER: "Letter",
  OTHER: "Other",
};

export const VISIBILITY_LABELS: Record<DocumentVisibility, string> = {
  EVERYONE: "Everyone",
  ADMIN_HR: "Admin and HR only",
  ADMIN_HR_FINANCE: "Admin, HR and Finance",
};

export const documentIdSchema = z.uuid("Unknown document.");

export const documentInputSchema = z.object({
  title: z
    .string()
    .transform(collapse)
    .pipe(z.string().min(2, "Enter a title of at least 2 characters.").max(160, "The title is too long (160 characters at most).")),
  description: z
    .string()
    .transform(collapse)
    .pipe(z.string().max(500, "The description is too long (500 characters at most)."))
    .transform((v) => (v === "" ? null : v)),
  category: z.enum(DOCUMENT_CATEGORIES, { message: "Choose a category." }),
  visibility: z.enum(DOCUMENT_VISIBILITIES, { message: "Choose who can download this file." }),
});
export type DocumentInput = z.infer<typeof documentInputSchema>;

const ALLOWED: Record<string, { contentType: string; magic: "pdf" | "ole" | "zip" }> = {
  ".pdf": { contentType: "application/pdf", magic: "pdf" },
  ".doc": { contentType: "application/msword", magic: "ole" },
  ".xls": { contentType: "application/vnd.ms-excel", magic: "ole" },
  ".docx": { contentType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", magic: "zip" },
  ".xlsx": { contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", magic: "zip" },
};

export const DOCUMENT_ACCEPT = Object.keys(ALLOWED).join(",");

export function extensionOf(fileName: string): string {
  const match = fileName.trim().toLowerCase().match(/\.[a-z0-9]+$/);
  return match?.[0] ?? "";
}

export function contentTypeForFileName(fileName: string): string | null {
  return ALLOWED[extensionOf(fileName)]?.contentType ?? null;
}

export function storedFileNameFor(id: string, originalFileName: string): string {
  const ext = extensionOf(originalFileName) || ".bin";
  return `${id}${ext}`;
}

function magicOk(kind: "pdf" | "ole" | "zip", bytes: Uint8Array): boolean {
  if (kind === "pdf") return bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  if (kind === "ole") return bytes.length >= 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  return bytes.length >= 2 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

export function validateDocumentUpload(meta: { fileName: string; byteSize: number; bytes?: Uint8Array }): string | null {
  if (!meta.fileName.trim()) return "Choose a file to upload.";
  const ext = extensionOf(meta.fileName);
  const allowed = ALLOWED[ext];
  if (!allowed) return "Use a PDF, Word (.doc/.docx) or Excel (.xls/.xlsx) file.";
  if (!Number.isFinite(meta.byteSize) || meta.byteSize <= 0) return "The file looks empty. Choose another file.";
  if (meta.byteSize > DOCUMENT_MAX_BYTES) return "The file is too large. Use a file of 10 MB or less.";
  if (meta.bytes && !magicOk(allowed.magic, meta.bytes)) return "That file does not look like the type its name says. Choose another file.";
  return null;
}

/** Friendly size for the UI, e.g. "1.2 MB". */
export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export type DocumentListFilter = "all" | "forms" | "manage";

export function parseListFilter(value: string | undefined | null): DocumentListFilter {
  if (value === "forms" || value === "manage") return value;
  return "all";
}

export function parseSearch(value: string | undefined | null): string {
  return (value ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
}
