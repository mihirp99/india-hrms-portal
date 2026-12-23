"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { notify } from "@/modules/notifications/service";
import { canManagePolicies, nextVersionNumber } from "./rules";
import { listActiveUserIds } from "./queries";
import { POLICY_PDF_CONTENT_TYPE, POLICY_PDF_MAX_BYTES, policyIdSchema, policyInputSchema, policyVersionIdSchema, validatePdfUpload } from "./schema";
import { deletePolicyPdf, savePolicyPdf } from "./storage";

export interface PolicyActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
  policyId?: string;
  versionId?: string;
}

const PAGE = "/modules/policies";

function revalidatePolicy(policyId?: string) {
  revalidatePath(PAGE);
  if (policyId) revalidatePath(`${PAGE}/${policyId}`);
}

function requireManager(role: string): string | null {
  if (!canManagePolicies(role)) return "Only HR or an Admin can manage policies.";
  return null;
}

export async function createPolicyAction(input: unknown): Promise<PolicyActionResult> {
  const user = await requireModule("policies");
  const denied = requireManager(user.role);
  if (denied) return { error: denied };

  const parsed = policyInputSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const created = await db.policy.create({
    data: {
      title: parsed.data.title,
      description: parsed.data.description,
      createdById: user.id,
    },
    select: { id: true, title: true },
  });

  await logAudit({
    userId: user.id,
    action: "policy.created",
    entity: "policy",
    entityId: created.id,
    detail: { title: created.title },
  });

  revalidatePolicy(created.id);
  return { ok: true, message: "Policy created. Upload a PDF and publish it so people can acknowledge it.", policyId: created.id };
}

export async function updatePolicyAction(policyIdInput: string, input: unknown): Promise<PolicyActionResult> {
  const user = await requireModule("policies");
  const denied = requireManager(user.role);
  if (denied) return { error: denied };

  const id = policyIdSchema.safeParse(policyIdInput);
  if (!id.success) return { error: "Unknown policy." };
  const parsed = policyInputSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };

  const existing = await db.policy.findUnique({ where: { id: id.data }, select: { id: true } });
  if (!existing) return { error: "This policy no longer exists." };

  const updated = await db.policy.update({
    where: { id: existing.id },
    data: { title: parsed.data.title, description: parsed.data.description },
    select: { id: true, title: true },
  });

  await logAudit({
    userId: user.id,
    action: "policy.updated",
    entity: "policy",
    entityId: updated.id,
    detail: { title: updated.title },
  });

  revalidatePolicy(updated.id);
  return { ok: true, message: "Policy details saved.", policyId: updated.id };
}

export async function setPolicyActiveAction(policyIdInput: string, isActive: boolean): Promise<PolicyActionResult> {
  const user = await requireModule("policies");
  const denied = requireManager(user.role);
  if (denied) return { error: denied };

  const id = policyIdSchema.safeParse(policyIdInput);
  if (!id.success) return { error: "Unknown policy." };

  const existing = await db.policy.findUnique({ where: { id: id.data }, select: { id: true, title: true, isActive: true } });
  if (!existing) return { error: "This policy no longer exists." };
  if (existing.isActive === isActive) {
    return { ok: true, message: isActive ? "Policy is already active." : "Policy is already inactive.", policyId: existing.id };
  }

  await db.policy.update({ where: { id: existing.id }, data: { isActive } });
  await logAudit({
    userId: user.id,
    action: isActive ? "policy.activated" : "policy.deactivated",
    entity: "policy",
    entityId: existing.id,
    detail: { title: existing.title },
  });

  revalidatePolicy(existing.id);
  return {
    ok: true,
    message: isActive ? "Policy activated. People who have not acknowledged the latest version must do so again." : "Policy deactivated. It no longer needs acknowledgment.",
    policyId: existing.id,
  };
}

export async function uploadPolicyVersionAction(policyIdInput: string, formData: FormData): Promise<PolicyActionResult> {
  const user = await requireModule("policies");
  const denied = requireManager(user.role);
  if (denied) return { error: denied };

  const id = policyIdSchema.safeParse(policyIdInput);
  if (!id.success) return { error: "Unknown policy." };

  const policy = await db.policy.findUnique({
    where: { id: id.data },
    select: { id: true, title: true, versions: { select: { version: true } } },
  });
  if (!policy) return { error: "This policy no longer exists." };

  const file = formData.get("file");
  if (!(file instanceof File)) return { error: "Choose a PDF file." };

  const byteSize = file.size;
  const fileName = file.name || "policy.pdf";
  const contentType = file.type || POLICY_PDF_CONTENT_TYPE;
  const uploadError = validatePdfUpload({ fileName, contentType, byteSize });
  if (uploadError) return { error: uploadError };

  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length === 0) return { error: "The file looks empty. Choose another PDF." };
  if (buffer.length > POLICY_PDF_MAX_BYTES) {
    return { error: "The PDF is too large. Use a file of 10 MB or less." };
  }

  const versionNumber = nextVersionNumber(policy.versions);
  const versionId = randomUUID();

  await savePolicyPdf(policy.id, versionId, buffer);

  try {
    await db.policyVersion.create({
      data: {
        id: versionId,
        policyId: policy.id,
        version: versionNumber,
        originalFileName: fileName.trim().slice(0, 200),
        storedFileName: `${versionId}.pdf`,
        contentType: POLICY_PDF_CONTENT_TYPE,
        byteSize: buffer.length,
        status: "DRAFT",
      },
    });
  } catch (error) {
    await deletePolicyPdf(policy.id, versionId);
    throw error;
  }

  await logAudit({
    userId: user.id,
    action: "policy.version.uploaded",
    entity: "policy_version",
    entityId: versionId,
    detail: { policyId: policy.id, version: versionNumber, byteSize: buffer.length },
  });

  revalidatePolicy(policy.id);
  return {
    ok: true,
    message: `Version ${versionNumber} uploaded as a draft. Publish it when you are ready for everyone to acknowledge it.`,
    policyId: policy.id,
    versionId,
  };
}

export async function publishPolicyVersionAction(versionIdInput: string): Promise<PolicyActionResult> {
  const user = await requireModule("policies");
  const denied = requireManager(user.role);
  if (denied) return { error: denied };

  const id = policyVersionIdSchema.safeParse(versionIdInput);
  if (!id.success) return { error: "Unknown policy version." };

  const version = await db.policyVersion.findUnique({
    where: { id: id.data },
    select: {
      id: true,
      version: true,
      status: true,
      policyId: true,
      policy: { select: { id: true, title: true, isActive: true } },
    },
  });
  if (!version) return { error: "This version no longer exists." };
  if (version.status === "PUBLISHED") return { ok: true, message: "This version is already published.", policyId: version.policyId, versionId: version.id };

  const published = await db.policyVersion.update({
    where: { id: version.id },
    data: { status: "PUBLISHED", publishedAt: new Date(), publishedById: user.id },
    select: { id: true, version: true, policyId: true },
  });

  // Ensure the parent policy is active when publishing so staff see it.
  if (!version.policy.isActive) {
    await db.policy.update({ where: { id: version.policyId }, data: { isActive: true } });
  }

  await logAudit({
    userId: user.id,
    action: "policy.version.published",
    entity: "policy_version",
    entityId: published.id,
    detail: { policyId: published.policyId, version: published.version, title: version.policy.title },
  });

  const activeIds = await listActiveUserIds();
  if (activeIds.length > 0) {
    await notify({
      userIds: activeIds,
      type: "policy.published",
      title: "New policy to acknowledge",
      body: `"${version.policy.title}" version ${published.version} is ready. Please open it and acknowledge that you have read it.`,
      linkPath: `/modules/policies/${published.policyId}`,
      email: false,
    });
  }

  revalidatePolicy(published.policyId);
  return {
    ok: true,
    message: `Version ${published.version} published. Everyone with an active login needs to acknowledge it.`,
    policyId: published.policyId,
    versionId: published.id,
  };
}

export async function acknowledgePolicyAction(policyIdInput: string): Promise<PolicyActionResult> {
  const user = await requireModule("policies");

  const id = policyIdSchema.safeParse(policyIdInput);
  if (!id.success) return { error: "Unknown policy." };

  const policy = await db.policy.findUnique({
    where: { id: id.data },
    select: {
      id: true,
      title: true,
      isActive: true,
      versions: {
        where: { status: "PUBLISHED" },
        orderBy: { version: "desc" },
        take: 1,
        select: { id: true, version: true },
      },
    },
  });
  if (!policy) return { error: "This policy no longer exists." };
  if (!policy.isActive) return { error: "This policy is no longer active, so it does not need acknowledgment." };

  const latest = policy.versions[0];
  if (!latest) return { error: "This policy has no published version yet." };

  const existing = await db.policyAcknowledgment.findUnique({
    where: { policyVersionId_userId: { policyVersionId: latest.id, userId: user.id } },
    select: { id: true },
  });
  if (existing) {
    return { ok: true, message: "You have already acknowledged this version.", policyId: policy.id, versionId: latest.id };
  }

  await db.policyAcknowledgment.create({
    data: { policyVersionId: latest.id, userId: user.id },
  });

  await logAudit({
    userId: user.id,
    action: "policy.acknowledged",
    entity: "policy_version",
    entityId: latest.id,
    detail: { policyId: policy.id, version: latest.version },
  });

  revalidatePolicy(policy.id);
  const { maybeNotifyOnboardingProgress } = await import("@/modules/onboarding/progress");
  await maybeNotifyOnboardingProgress(user.id);
  return {
    ok: true,
    message: `Thank you. You have acknowledged "${policy.title}" version ${latest.version}.`,
    policyId: policy.id,
    versionId: latest.id,
  };
}
