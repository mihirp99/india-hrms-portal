import type { Role } from "@/lib/rbac/roles";

/**
 * Pure business rules for the HR document library. No server-only imports.
 */

export type { Role };
export type DocumentVisibility = "EVERYONE" | "ADMIN_HR" | "ADMIN_HR_FINANCE";

export function canManageDocuments(role: string): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "HR";
}

/** Staff and Finance only see active files whose visibility includes their role. Admin and HR see every file. */
export function canViewDocument(role: string, visibility: DocumentVisibility, isActive: boolean): boolean {
  if (canManageDocuments(role)) return true;
  if (!isActive) return false;
  if (visibility === "EVERYONE") return true;
  if (visibility === "ADMIN_HR_FINANCE") return role === "FINANCE";
  return false;
}

export function rolesWhoCanDownload(visibility: DocumentVisibility): Role[] {
  if (visibility === "EVERYONE") return ["SUPER_ADMIN", "ADMIN", "HR", "FINANCE", "REPORTING_MANAGER", "STAFF"];
  if (visibility === "ADMIN_HR_FINANCE") return ["SUPER_ADMIN", "ADMIN", "HR", "FINANCE"];
  return ["SUPER_ADMIN", "ADMIN", "HR"];
}
