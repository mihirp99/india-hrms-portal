import "server-only";

import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Policy PDFs live under <uploadsRoot>/policies/<policyId>/<versionId>.pdf
 * (gitignored). Never serve these from public/.
 *
 * On the Hetzner host the app folder is replaced on every deploy, so set
 * UPLOADS_DIR to a path outside the app (for example /usr/home/solidin/hrms-portal/uploads).
 * Locally, files go under ./uploads in the project root.
 */

function uploadsRoot(): string {
  const fromEnv = process.env.UPLOADS_DIR?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.join(process.cwd(), "uploads");
}

function policiesRoot(): string {
  return path.join(uploadsRoot(), "policies");
}

export function policyPdfAbsolutePath(policyId: string, versionId: string): string {
  return path.join(policiesRoot(), policyId, `${versionId}.pdf`);
}

export function policyPdfStoredFileName(versionId: string): string {
  return `${versionId}.pdf`;
}

export async function savePolicyPdf(policyId: string, versionId: string, bytes: Buffer): Promise<string> {
  const dir = path.join(policiesRoot(), policyId);
  await mkdir(dir, { recursive: true });
  const filePath = policyPdfAbsolutePath(policyId, versionId);
  await writeFile(filePath, bytes);
  return policyPdfStoredFileName(versionId);
}

export async function deletePolicyPdf(policyId: string, versionId: string): Promise<void> {
  try {
    await unlink(policyPdfAbsolutePath(policyId, versionId));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") throw error;
  }
}
