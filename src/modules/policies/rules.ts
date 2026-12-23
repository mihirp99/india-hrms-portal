/**
 * Pure business rules for policies. No server-only imports so unit tests can load this file.
 */

export type VersionStatus = "DRAFT" | "PUBLISHED";

export interface VersionLike {
  id: string;
  version: number;
  status: VersionStatus;
}

/** Highest published version number wins as "latest". Returns null when none are published. */
export function latestPublishedVersion<T extends VersionLike>(versions: readonly T[]): T | null {
  let best: T | null = null;
  for (const v of versions) {
    if (v.status !== "PUBLISHED") continue;
    if (!best || v.version > best.version) best = v;
  }
  return best;
}

/** Next version number for a policy (1 when empty). */
export function nextVersionNumber(versions: readonly { version: number }[]): number {
  let max = 0;
  for (const v of versions) if (v.version > max) max = v.version;
  return max + 1;
}

/**
 * An active policy with a latest published version needs acknowledgment when the user
 * has not yet acknowledged that specific version.
 */
export function needsAcknowledgment(input: {
  policyIsActive: boolean;
  latestPublishedVersionId: string | null;
  acknowledgedVersionId: string | null;
}): boolean {
  if (!input.policyIsActive) return false;
  if (!input.latestPublishedVersionId) return false;
  return input.acknowledgedVersionId !== input.latestPublishedVersionId;
}

export function acknowledgmentProgress(ackedCount: number, activeUserCount: number): {
  acked: number;
  total: number;
  percent: number;
  label: string;
} {
  const acked = Math.max(0, Math.floor(ackedCount));
  const total = Math.max(0, Math.floor(activeUserCount));
  const percent = total === 0 ? 0 : Math.min(100, Math.round((acked / total) * 100));
  return {
    acked,
    total,
    percent,
    label: total === 0 ? "No active users yet" : `${acked} of ${total} acknowledged`,
  };
}

/** Staff/Finance may only see published versions; Admin/HR may see drafts too. */
export function canViewVersion(role: string, status: VersionStatus): boolean {
  if (status === "PUBLISHED") return true;
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "HR";
}

export function canManagePolicies(role: string): boolean {
  return role === "ADMIN" || role === "SUPER_ADMIN" || role === "HR";
}
