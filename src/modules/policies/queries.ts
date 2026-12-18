import "server-only";

import { db } from "@/lib/db";
import { acknowledgmentProgress, canManagePolicies, latestPublishedVersion, needsAcknowledgment } from "./rules";
import { formatByteSize } from "./schema";

export interface PolicyListItem {
  id: string;
  title: string;
  description: string | null;
  isActive: boolean;
  latestVersion: number | null;
  latestVersionId: string | null;
  latestFileName: string | null;
  latestByteSizeLabel: string | null;
  needsAck: boolean;
  acknowledgedAt: string | null;
  progressLabel: string | null;
  progressPercent: number | null;
  hasDraft: boolean;
}

export interface PolicyDetail {
  id: string;
  title: string;
  description: string | null;
  isActive: boolean;
  createdAt: string;
  versions: Array<{
    id: string;
    version: number;
    status: "DRAFT" | "PUBLISHED";
    originalFileName: string;
    byteSizeLabel: string;
    publishedAt: string | null;
    createdAt: string;
  }>;
  latestPublished: {
    id: string;
    version: number;
    originalFileName: string;
    byteSizeLabel: string;
    publishedAt: string | null;
  } | null;
  needsAck: boolean;
  acknowledgedAt: string | null;
  progress: { acked: number; total: number; percent: number; label: string } | null;
}

async function countActiveUsers(): Promise<number> {
  return db.user.count({ where: { status: "ACTIVE" } });
}

async function listActiveUserIds(): Promise<string[]> {
  const rows = await db.user.findMany({ where: { status: "ACTIVE" }, select: { id: true } });
  return rows.map((r) => r.id);
}

export { listActiveUserIds };

export async function listPoliciesForUser(user: { id: string; role: string }, filter: "needs" | "all" | "manage"): Promise<PolicyListItem[]> {
  const canManage = canManagePolicies(user.role);
  const activeUserCount = canManage ? await countActiveUsers() : 0;

  const policies = await db.policy.findMany({
    where: canManage ? undefined : { isActive: true, versions: { some: { status: "PUBLISHED" } } },
    orderBy: [{ isActive: "desc" }, { title: "asc" }],
    select: {
      id: true,
      title: true,
      description: true,
      isActive: true,
      versions: {
        select: {
          id: true,
          version: true,
          status: true,
          originalFileName: true,
          byteSize: true,
          acknowledgments: { where: { userId: user.id }, select: { acknowledgedAt: true }, take: 1 },
          _count: { select: { acknowledgments: true } },
        },
      },
    },
  });

  const items: PolicyListItem[] = [];
  for (const p of policies) {
    const latest = latestPublishedVersion(p.versions);
    const ack = latest?.acknowledgments[0] ?? null;
    const needsAck = needsAcknowledgment({
      policyIsActive: p.isActive,
      latestPublishedVersionId: latest?.id ?? null,
      acknowledgedVersionId: ack ? latest!.id : null,
    });
    const hasDraft = p.versions.some((v) => v.status === "DRAFT");
    const progress =
      canManage && latest
        ? acknowledgmentProgress(latest._count.acknowledgments, activeUserCount)
        : null;

    const item: PolicyListItem = {
      id: p.id,
      title: p.title,
      description: p.description,
      isActive: p.isActive,
      latestVersion: latest?.version ?? null,
      latestVersionId: latest?.id ?? null,
      latestFileName: latest?.originalFileName ?? null,
      latestByteSizeLabel: latest ? formatByteSize(latest.byteSize) : null,
      needsAck,
      acknowledgedAt: ack?.acknowledgedAt.toISOString() ?? null,
      progressLabel: progress?.label ?? null,
      progressPercent: progress?.percent ?? null,
      hasDraft,
    };

    if (filter === "needs" && !needsAck) continue;
    if (filter === "manage" && !canManage) continue;
    items.push(item);
  }

  if (filter === "needs") {
    items.sort((a, b) => a.title.localeCompare(b.title));
  }
  return items;
}

export async function getPolicyDetail(policyId: string, user: { id: string; role: string }): Promise<PolicyDetail | null> {
  const canManage = canManagePolicies(user.role);
  const policy = await db.policy.findUnique({
    where: { id: policyId },
    select: {
      id: true,
      title: true,
      description: true,
      isActive: true,
      createdAt: true,
      versions: {
        orderBy: { version: "desc" },
        select: {
          id: true,
          version: true,
          status: true,
          originalFileName: true,
          byteSize: true,
          publishedAt: true,
          createdAt: true,
          acknowledgments: { where: { userId: user.id }, select: { acknowledgedAt: true }, take: 1 },
          _count: { select: { acknowledgments: true } },
        },
      },
    },
  });
  if (!policy) return null;

  const visibleVersions = policy.versions.filter((v) => v.status === "PUBLISHED" || canManage);
  if (!canManage && visibleVersions.length === 0) return null;

  const latest = latestPublishedVersion(policy.versions);
  const ack = latest?.acknowledgments[0] ?? null;
  const needsAck = needsAcknowledgment({
    policyIsActive: policy.isActive,
    latestPublishedVersionId: latest?.id ?? null,
    acknowledgedVersionId: ack ? latest!.id : null,
  });

  const progress =
    canManage && latest
      ? acknowledgmentProgress(latest._count.acknowledgments, await countActiveUsers())
      : null;

  return {
    id: policy.id,
    title: policy.title,
    description: policy.description,
    isActive: policy.isActive,
    createdAt: policy.createdAt.toISOString(),
    versions: visibleVersions.map((v) => ({
      id: v.id,
      version: v.version,
      status: v.status,
      originalFileName: v.originalFileName,
      byteSizeLabel: formatByteSize(v.byteSize),
      publishedAt: v.publishedAt?.toISOString() ?? null,
      createdAt: v.createdAt.toISOString(),
    })),
    latestPublished: latest
      ? {
          id: latest.id,
          version: latest.version,
          originalFileName: latest.originalFileName,
          byteSizeLabel: formatByteSize(latest.byteSize),
          publishedAt: latest.publishedAt?.toISOString() ?? null,
        }
      : null,
    needsAck,
    acknowledgedAt: ack?.acknowledgedAt.toISOString() ?? null,
    progress,
  };
}

export async function getPolicyVersionForFile(
  versionId: string,
  user: { id: string; role: string },
): Promise<{
  id: string;
  policyId: string;
  status: "DRAFT" | "PUBLISHED";
  originalFileName: string;
  contentType: string;
  storedFileName: string;
} | null> {
  const row = await db.policyVersion.findUnique({
    where: { id: versionId },
    select: {
      id: true,
      policyId: true,
      status: true,
      originalFileName: true,
      contentType: true,
      storedFileName: true,
      policy: { select: { isActive: true } },
    },
  });
  if (!row) return null;
  if (row.status === "DRAFT" && !canManagePolicies(user.role)) return null;
  if (row.status === "PUBLISHED" && !row.policy.isActive && !canManagePolicies(user.role)) {
    // Inactive policies remain readable for history for everyone who can open the module.
  }
  return {
    id: row.id,
    policyId: row.policyId,
    status: row.status,
    originalFileName: row.originalFileName,
    contentType: row.contentType,
    storedFileName: row.storedFileName,
  };
}
