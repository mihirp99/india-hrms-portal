import "server-only";

import { mkdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { isSafeLogoStoredName } from "./rules";

/**
 * The company logo lives under <uploadsRoot>/settings/<storedName>
 * (gitignored). Never serve it from public/.
 */

function uploadsRoot(): string {
  const fromEnv = process.env.UPLOADS_DIR?.trim();
  if (fromEnv) return path.resolve(fromEnv);
  return path.join(process.cwd(), "uploads");
}

function settingsRoot(): string {
  return path.join(uploadsRoot(), "settings");
}

export function logoAbsolutePath(storedName: string): string | null {
  if (!isSafeLogoStoredName(storedName)) return null;
  return path.join(settingsRoot(), storedName);
}

export async function saveLogoFile(storedName: string, bytes: Buffer): Promise<void> {
  const filePath = logoAbsolutePath(storedName);
  if (!filePath) throw new Error("Refused an unsafe logo file name.");
  await mkdir(settingsRoot(), { recursive: true });
  await writeFile(filePath, bytes);
}

export async function deleteLogoFile(storedName: string): Promise<void> {
  const filePath = logoAbsolutePath(storedName);
  if (!filePath) return;
  try {
    await unlink(filePath);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "ENOENT") throw error;
  }
}
