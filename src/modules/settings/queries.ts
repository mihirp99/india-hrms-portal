import "server-only";
import { db } from "@/lib/db";
import { COMPANY_TIME_ZONE, SETTINGS_ROW_ID } from "./rules";

export interface CompanySettingsView {
  saved: boolean;
  companyName: string;
  legalName: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  phone: string;
  email: string;
  website: string;
  timeZone: string;
  hasLogo: boolean;
  logoVersion: string;
}

const EMPTY: CompanySettingsView = {
  saved: false,
  companyName: "SolidCAM India",
  legalName: "",
  address: "",
  city: "",
  state: "",
  pinCode: "",
  phone: "",
  email: "",
  website: "",
  timeZone: COMPANY_TIME_ZONE,
  hasLogo: false,
  logoVersion: "0",
};

export async function getCompanySettings(): Promise<CompanySettingsView> {
  const row = await db.companySettings.findUnique({ where: { id: SETTINGS_ROW_ID } });
  if (!row) return EMPTY;
  return {
    saved: true,
    companyName: row.companyName,
    legalName: row.legalName ?? "",
    address: row.address ?? "",
    city: row.city ?? "",
    state: row.state ?? "",
    pinCode: row.pinCode ?? "",
    phone: row.phone ?? "",
    email: row.email ?? "",
    website: row.website ?? "",
    timeZone: row.timeZone || COMPANY_TIME_ZONE,
    hasLogo: Boolean(row.logoStoredName && row.logoContentType),
    logoVersion: String(row.updatedAt.getTime()),
  };
}

export async function getCompanyLogoFile(): Promise<{ storedName: string; contentType: string } | null> {
  const row = await db.companySettings.findUnique({
    where: { id: SETTINGS_ROW_ID },
    select: { logoStoredName: true, logoContentType: true },
  });
  if (!row?.logoStoredName || !row.logoContentType) return null;
  return { storedName: row.logoStoredName, contentType: row.logoContentType };
}

/** Used by the header and the sign-in page. A missing table or row falls back to the built-in logo. */
export async function companyLogoSrc(): Promise<string> {
  try {
    const settings = await getCompanySettings();
    if (!settings.hasLogo) return "/solidcam-logo.svg";
    return `/api/settings/logo?v=${settings.logoVersion}`;
  } catch {
    return "/solidcam-logo.svg";
  }
}
