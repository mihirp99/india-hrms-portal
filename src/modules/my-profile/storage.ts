import "server-only";

import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Statutory profile files live under <uploadsRoot>/profile-documents/<storedName>.
 * They are never served from public/. UPLOADS_DIR can point outside the app on the server.
 */

function uploadsRoot(): string {
  const fromEnv = process.env.UPLOADS_DIR?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.join(process.cwd(), "uploads");
}

function documentsRoot(): string {
  return path.join(uploadsRoot(), "profile-documents");
}

export function profileDocumentAbsolutePath(storedName: string): string {
  return path.join(documentsRoot(), storedName);
}

export async function saveProfileDocumentFile(storedName: string, bytes: Buffer): Promise<void> {
  await mkdir(documentsRoot(), { recursive: true });
  await writeFile(profileDocumentAbsolutePath(storedName), bytes);
}

export async function deleteProfileDocumentFile(storedName: string): Promise<void> {
  try {
    await unlink(profileDocumentAbsolutePath(storedName));
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") throw error;
  }
}
