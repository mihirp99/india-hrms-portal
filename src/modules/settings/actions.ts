"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { isTechnicalAdminRole } from "@/lib/rbac/roles";
import { companyProfileSchema } from "./schema";
import { COMPANY_TIME_ZONE, logoFileMeta, SETTINGS_ROW_ID, validateLogoUpload } from "./rules";
import { deleteLogoFile, saveLogoFile } from "./storage";

export interface SettingsActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
}

const PAGE = "/modules/settings";

async function requireAdmin() {
  const user = await requireModule("settings");
  if (!isTechnicalAdminRole(user.role)) return { user, error: "Only an Admin, Super Admin or Technical Admin (IT) can change company settings." };
  return { user, error: null };
}

function refresh() {
  revalidatePath(PAGE);
  revalidatePath("/", "layout");
  revalidatePath("/login");
}

export async function saveCompanyProfileAction(_prev: SettingsActionResult, formData: FormData): Promise<SettingsActionResult> {
  const gate = await requireAdmin();
  if (gate.error) return { error: gate.error };

  const parsed = companyProfileSchema.safeParse({
    companyName: String(formData.get("companyName") ?? ""),
    legalName: String(formData.get("legalName") ?? ""),
    address: String(formData.get("address") ?? ""),
    city: String(formData.get("city") ?? ""),
    state: String(formData.get("state") ?? ""),
    pinCode: String(formData.get("pinCode") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    email: String(formData.get("email") ?? ""),
    website: String(formData.get("website") ?? ""),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const data = parsed.data;
  await db.companySettings.upsert({
    where: { id: SETTINGS_ROW_ID },
    create: { id: SETTINGS_ROW_ID, ...data, timeZone: COMPANY_TIME_ZONE, updatedById: gate.user.id },
    update: { ...data, timeZone: COMPANY_TIME_ZONE, updatedById: gate.user.id },
  });
  await logAudit({
    userId: gate.user.id,
    action: "settings.profile.updated",
    entity: "company_settings",
    entityId: SETTINGS_ROW_ID,
    detail: { fields: ["companyName", "legalName", "address", "city", "state", "pinCode", "phone", "email", "website"] },
  });
  refresh();
  return { ok: true, message: "Company profile saved." };
}

export async function saveCompanyLogoAction(_prev: SettingsActionResult, formData: FormData): Promise<SettingsActionResult> {
  const gate = await requireAdmin();
  if (gate.error) return { error: gate.error };

  const file = formData.get("logo");
  if (!(file instanceof File)) return { error: "Choose a logo file." };
  const buffer = Buffer.from(await file.arrayBuffer());
  const uploadError = validateLogoUpload({ fileName: file.name, byteSize: buffer.length, bytes: buffer });
  if (uploadError) return { error: uploadError };
  const meta = logoFileMeta(file.name);
  if (!meta) return { error: "Use a PNG, JPG or WebP image." };

  const existing = await db.companySettings.findUnique({ where: { id: SETTINGS_ROW_ID }, select: { logoStoredName: true } });
  await saveLogoFile(meta.storedName, buffer);
  if (existing?.logoStoredName && existing.logoStoredName !== meta.storedName) await deleteLogoFile(existing.logoStoredName);

  await db.companySettings.upsert({
    where: { id: SETTINGS_ROW_ID },
    create: {
      id: SETTINGS_ROW_ID,
      companyName: "SolidCAM India",
      timeZone: COMPANY_TIME_ZONE,
      logoStoredName: meta.storedName,
      logoContentType: meta.contentType,
      updatedById: gate.user.id,
    },
    update: { logoStoredName: meta.storedName, logoContentType: meta.contentType, updatedById: gate.user.id },
  });
  await logAudit({
    userId: gate.user.id,
    action: "settings.logo.updated",
    entity: "company_settings",
    entityId: SETTINGS_ROW_ID,
    detail: { contentType: meta.contentType },
  });
  refresh();
  return { ok: true, message: "Company logo saved." };
}

export async function removeCompanyLogoAction(): Promise<SettingsActionResult> {
  const gate = await requireAdmin();
  if (gate.error) return { error: gate.error };
  const existing = await db.companySettings.findUnique({ where: { id: SETTINGS_ROW_ID }, select: { logoStoredName: true } });
  if (!existing?.logoStoredName) return { error: "There is no company logo to remove." };
  await db.companySettings.update({
    where: { id: SETTINGS_ROW_ID },
    data: { logoStoredName: null, logoContentType: null, updatedById: gate.user.id },
  });
  await deleteLogoFile(existing.logoStoredName);
  await logAudit({ userId: gate.user.id, action: "settings.logo.removed", entity: "company_settings", entityId: SETTINGS_ROW_ID });
  refresh();
  return { ok: true, message: "Company logo removed. The portal shows the SolidCAM logo again." };
}
