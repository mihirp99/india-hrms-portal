import { z } from "zod";

/**
 * Policies & acknowledgment — pure validation (no database) so unit tests can import it.
 * HR publishes PDF versions; every ACTIVE portal user acknowledges the latest published one.
 */

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();

export const POLICY_PDF_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
export const POLICY_PDF_CONTENT_TYPE = "application/pdf";

export const policyIdSchema = z.uuid("Unknown policy.");
export const policyVersionIdSchema = z.uuid("Unknown policy version.");

export const policyInputSchema = z.object({
  title: z
    .string()
    .transform(collapse)
    .pipe(z.string().min(2, "Enter a title of at least 2 characters.").max(160, "The title is too long (160 characters at most).")),
  description: z
    .string()
    .transform(collapse)
    .pipe(z.string().max(500, "The description is too long (500 characters at most)."))
    .transform((v) => (v === "" ? null : v)),
});
export type PolicyInput = z.infer<typeof policyInputSchema>;

export function isPdfFileName(name: string): boolean {
  return /\.pdf$/i.test(name.trim());
}

/** Friendly size for the UI, e.g. "1.2 MB". */
export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function validatePdfUpload(meta: { fileName: string; contentType: string; byteSize: number }): string | null {
  if (!meta.fileName.trim()) return "Choose a PDF file.";
  if (!isPdfFileName(meta.fileName)) return "Only PDF files are accepted.";
  const type = meta.contentType.trim().toLowerCase();
  if (type && type !== POLICY_PDF_CONTENT_TYPE && type !== "application/x-pdf") {
    return "Only PDF files are accepted.";
  }
  if (!Number.isFinite(meta.byteSize) || meta.byteSize <= 0) return "The file looks empty. Choose another PDF.";
  if (meta.byteSize > POLICY_PDF_MAX_BYTES) return "The PDF is too large. Use a file of 10 MB or less.";
  return null;
}

export type PolicyListFilter = "needs" | "all" | "manage";

export function parseListFilter(value: string | undefined | null): PolicyListFilter {
  if (value === "needs" || value === "manage") return value;
  return "all";
}
