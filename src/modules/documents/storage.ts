import "server-only";

import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * HR documents live under <uploadsRoot>/documents/<storedFileName>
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

function documentsRoot(): string {
  return path.join(uploadsRoot(), "documents");
}

export function documentAbsolutePath(storedFileName: string): string {
  return path.join(documentsRoot(), storedFileName);
}

export async function saveDocumentFile(storedFileName: string, bytes: Buffer): Promise<void> {
  await mkdir(documentsRoot(), { recursive: true });
  await writeFile(documentAbsolutePath(storedFileName), bytes);
}

export async function deleteDocumentFile(storedFileName: string): Promise<void> {
  try {
    await unlink(documentAbsolutePath(storedFileName));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") throw error;
  }
}
