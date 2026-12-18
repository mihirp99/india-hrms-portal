/** Fixed id of the single company settings row. */
export const SETTINGS_ROW_ID = "a0000000-0000-4000-8000-000000000001";

export const COMPANY_TIME_ZONE = "Asia/Kolkata";
export const COMPANY_TIME_ZONE_LABEL = "India Standard Time (Asia/Kolkata)";

/** Shown on the settings screen. Leave, WFH and attendance still use isWeeklyOff. */
export const WORKING_WEEK_SUMMARY =
  "Monday to Friday, and the 1st, 3rd and 5th Saturday. Weekly offs are every Sunday and the 2nd and 4th Saturday.";

export const BUSINESS_HOURS_SUMMARY = "10:00 to 18:00 India Standard Time.";

export const LOGO_MAX_BYTES = 1 * 1024 * 1024;
export const LOGO_ACCEPT = ".png,.jpg,.jpeg,.webp";

const LOGO_TYPES: Record<string, { contentType: string; storedName: string; magic: "png" | "jpeg" | "webp" }> = {
  ".png": { contentType: "image/png", storedName: "logo.png", magic: "png" },
  ".jpg": { contentType: "image/jpeg", storedName: "logo.jpg", magic: "jpeg" },
  ".jpeg": { contentType: "image/jpeg", storedName: "logo.jpg", magic: "jpeg" },
  ".webp": { contentType: "image/webp", storedName: "logo.webp", magic: "webp" },
};

export function logoExtension(fileName: string): string {
  const match = fileName.trim().toLowerCase().match(/\.[a-z0-9]+$/);
  return match?.[0] ?? "";
}

function magicOk(kind: "png" | "jpeg" | "webp", bytes: Uint8Array): boolean {
  if (kind === "png") return bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  if (kind === "jpeg") return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  );
}

export function validateLogoUpload(meta: { fileName: string; byteSize: number; bytes?: Uint8Array }): string | null {
  if (!meta.fileName.trim()) return "Choose a logo file.";
  const allowed = LOGO_TYPES[logoExtension(meta.fileName)];
  if (!allowed) return "Use a PNG, JPG or WebP image.";
  if (!Number.isFinite(meta.byteSize) || meta.byteSize <= 0) return "The file looks empty. Choose another image.";
  if (meta.byteSize > LOGO_MAX_BYTES) return "The logo is too large. Use an image of 1 MB or less.";
  if (meta.bytes && !magicOk(allowed.magic, meta.bytes)) return "That file does not look like the type its name says. Choose another image.";
  return null;
}

export function logoFileMeta(fileName: string): { contentType: string; storedName: string } | null {
  const allowed = LOGO_TYPES[logoExtension(fileName)];
  return allowed ? { contentType: allowed.contentType, storedName: allowed.storedName } : null;
}

export function isSafeLogoStoredName(name: string): boolean {
  return name === "logo.png" || name === "logo.jpg" || name === "logo.webp";
}
