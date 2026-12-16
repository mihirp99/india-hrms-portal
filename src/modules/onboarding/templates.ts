import "server-only";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { isUniqueViolation } from "@/modules/employees/service";
import { DEFAULT_TEMPLATE_DESCRIPTION, DEFAULT_TEMPLATE_ITEMS, DEFAULT_TEMPLATE_NAME } from "./defaults";
import { moveItem, nextSortOrder, renumber, sortTemplateItems } from "./rules";
import { templateItemSchema, templateSchema } from "./schema";
import type { FieldErrors } from "@/modules/employees/schema";
import { fieldErrorsOf } from "@/modules/employees/schema";

/**
 * Template management. None of these functions checks who the caller is: the server actions do (templates are edited
 * by Admin only; HR may only create the default template). Every change is audited.
 */

export type TemplateResult<T = object> = ({ ok: true } & T) | { ok: false; error: string; fieldErrors?: FieldErrors };

const NAME_TAKEN = "A template with this name already exists.";

/**
 * Creates the standard Day-1 template when it does not exist yet, and returns it either way (safe to call twice, and safe
 * when two people click at the same moment). It becomes the default template when no other template is the default.
 */
export async function ensureDefaultTemplate(actorId: string | null): Promise<{ id: string; created: boolean }> {
  const existing = await db.onboardingTemplate.findUnique({ where: { name: DEFAULT_TEMPLATE_NAME }, select: { id: true } });
  if (existing) return { id: existing.id, created: false };

  const hasDefault = (await db.onboardingTemplate.count({ where: { isDefault: true, isActive: true } })) > 0;
  try {
    const template = await db.onboardingTemplate.create({
      data: {
        name: DEFAULT_TEMPLATE_NAME,
        description: DEFAULT_TEMPLATE_DESCRIPTION,
        isDefault: !hasDefault,
        createdById: actorId,
        items: {
          create: DEFAULT_TEMPLATE_ITEMS.map((item, index) => ({
            sortOrder: index + 1,
            title: item.title,
            description: item.description,
            ownerRole: item.ownerRole,
            dueOffsetDays: item.dueOffsetDays,
            isRequired: item.isRequired,
          })),
        },
      },
      select: { id: true },
    });
    await logAudit({ userId: actorId, action: "onboarding.template_created", entity: "onboarding_template", entityId: template.id, detail: { name: DEFAULT_TEMPLATE_NAME, items: DEFAULT_TEMPLATE_ITEMS.length, standard: true } });
    return { id: template.id, created: true };
  } catch (error) {
    if (!isUniqueViolation(error)) throw error;
    const winner = await db.onboardingTemplate.findUniqueOrThrow({ where: { name: DEFAULT_TEMPLATE_NAME }, select: { id: true } });
    return { id: winner.id, created: false };
  }
}

/** When there is no template at all, the standard one is created so the New joiner wizard always has something to offer. */
export async function ensureTemplateExists(actorId: string | null): Promise<void> {
  if ((await db.onboardingTemplate.count()) === 0) await ensureDefaultTemplate(actorId);
}

export async function createTemplate(actorId: string, values: Record<string, string>): Promise<TemplateResult<{ id: string }>> {
  const parsed = templateSchema.safeParse(values);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details.", fieldErrors: fieldErrorsOf(parsed.error.issues) };
  try {
    const hasTemplates = (await db.onboardingTemplate.count()) > 0;
    const created = await db.onboardingTemplate.create({ data: { name: parsed.data.name, description: parsed.data.description ?? null, isDefault: !hasTemplates, createdById: actorId }, select: { id: true } });
    await logAudit({ userId: actorId, action: "onboarding.template_created", entity: "onboarding_template", entityId: created.id, detail: { name: parsed.data.name } });
    return { ok: true, id: created.id };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: NAME_TAKEN, fieldErrors: { name: NAME_TAKEN } };
    throw error;
  }
}

export async function updateTemplate(actorId: string, templateId: string, values: Record<string, string>): Promise<TemplateResult> {
  const parsed = templateSchema.safeParse(values);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details.", fieldErrors: fieldErrorsOf(parsed.error.issues) };
  try {
    const updated = await db.onboardingTemplate.updateMany({ where: { id: templateId }, data: { name: parsed.data.name, description: parsed.data.description ?? null } });
    if (updated.count === 0) return { ok: false, error: "This template no longer exists." };
  } catch (error) {
    if (isUniqueViolation(error)) return { ok: false, error: NAME_TAKEN, fieldErrors: { name: NAME_TAKEN } };
    throw error;
  }
  await logAudit({ userId: actorId, action: "onboarding.template_updated", entity: "onboarding_template", entityId: templateId, detail: { name: parsed.data.name } });
  return { ok: true };
}

export async function setTemplateActive(actorId: string, templateId: string, active: boolean): Promise<TemplateResult> {
  const template = await db.onboardingTemplate.findUnique({ where: { id: templateId }, select: { id: true, name: true, isActive: true, isDefault: true } });
  if (!template) return { ok: false, error: "This template no longer exists." };
  if (template.isActive === active) return { ok: true };
  if (active) {
    const items = await db.onboardingTemplateItem.count({ where: { templateId } });
    if (items === 0) return { ok: false, error: "Add at least one task before activating this template." };
  }
  // An inactive template cannot be the default (the wizard only offers active templates).
  await db.onboardingTemplate.update({ where: { id: templateId }, data: { isActive: active, ...(active ? {} : { isDefault: false }) } });
  await logAudit({ userId: actorId, action: active ? "onboarding.template_activated" : "onboarding.template_deactivated", entity: "onboarding_template", entityId: templateId, detail: { name: template.name } });
  return { ok: true };
}

export async function setDefaultTemplate(actorId: string, templateId: string): Promise<TemplateResult> {
  const template = await db.onboardingTemplate.findUnique({ where: { id: templateId }, select: { id: true, name: true, isActive: true } });
  if (!template) return { ok: false, error: "This template no longer exists." };
  if (!template.isActive) return { ok: false, error: "Activate the template before making it the default." };
  await db.$transaction([
    db.onboardingTemplate.updateMany({ where: { isDefault: true, id: { not: templateId } }, data: { isDefault: false } }),
    db.onboardingTemplate.update({ where: { id: templateId }, data: { isDefault: true } }),
  ]);
  await logAudit({ userId: actorId, action: "onboarding.template_default_set", entity: "onboarding_template", entityId: templateId, detail: { name: template.name } });
  return { ok: true };
}

/** A template that was ever used for an onboarding is kept (deactivate it instead), so history stays explainable. */
export async function deleteTemplate(actorId: string, templateId: string): Promise<TemplateResult> {
  const template = await db.onboardingTemplate.findUnique({ where: { id: templateId }, select: { id: true, name: true, _count: { select: { onboardings: true } } } });
  if (!template) return { ok: false, error: "This template no longer exists." };
  if (template._count.onboardings > 0) return { ok: false, error: "This template has been used for onboardings, so it cannot be deleted. Deactivate it instead." };
  await db.onboardingTemplate.delete({ where: { id: templateId } });
  await logAudit({ userId: actorId, action: "onboarding.template_deleted", entity: "onboarding_template", entityId: templateId, detail: { name: template.name } });
  return { ok: true };
}

// ------------------------------------------------------------------ items

function itemValues(values: Record<string, string>) {
  return templateItemSchema.safeParse({ ...values, isRequired: values.isRequired === "true" || values.isRequired === "on" });
}

export async function addTemplateItem(actorId: string, templateId: string, values: Record<string, string>): Promise<TemplateResult<{ id: string }>> {
  const parsed = itemValues(values);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details.", fieldErrors: fieldErrorsOf(parsed.error.issues) };
  const template = await db.onboardingTemplate.findUnique({ where: { id: templateId }, select: { id: true, items: { select: { sortOrder: true } } } });
  if (!template) return { ok: false, error: "This template no longer exists." };
  const created = await db.onboardingTemplateItem.create({
    data: { templateId, sortOrder: nextSortOrder(template.items), title: parsed.data.title, description: parsed.data.description ?? null, ownerRole: parsed.data.ownerRole, dueOffsetDays: parsed.data.dueOffsetDays, isRequired: parsed.data.isRequired },
    select: { id: true },
  });
  await logAudit({ userId: actorId, action: "onboarding.template_item_added", entity: "onboarding_template", entityId: templateId, detail: { itemId: created.id, ownerRole: parsed.data.ownerRole } });
  return { ok: true, id: created.id };
}

export async function updateTemplateItem(actorId: string, itemId: string, values: Record<string, string>): Promise<TemplateResult> {
  const parsed = itemValues(values);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the details.", fieldErrors: fieldErrorsOf(parsed.error.issues) };
  const item = await db.onboardingTemplateItem.findUnique({ where: { id: itemId }, select: { templateId: true } });
  if (!item) return { ok: false, error: "This task no longer exists." };
  await db.onboardingTemplateItem.update({
    where: { id: itemId },
    data: { title: parsed.data.title, description: parsed.data.description ?? null, ownerRole: parsed.data.ownerRole, dueOffsetDays: parsed.data.dueOffsetDays, isRequired: parsed.data.isRequired },
  });
  await logAudit({ userId: actorId, action: "onboarding.template_item_updated", entity: "onboarding_template", entityId: item.templateId, detail: { itemId, ownerRole: parsed.data.ownerRole } });
  return { ok: true };
}

export async function deleteTemplateItem(actorId: string, itemId: string): Promise<TemplateResult> {
  const item = await db.onboardingTemplateItem.findUnique({ where: { id: itemId }, select: { templateId: true } });
  if (!item) return { ok: false, error: "This task no longer exists." };
  await db.$transaction(async (tx) => {
    await tx.onboardingTemplateItem.delete({ where: { id: itemId } });
    const rest = await tx.onboardingTemplateItem.findMany({ where: { templateId: item.templateId }, select: { id: true, sortOrder: true, title: true } });
    for (const row of renumber(sortTemplateItems(rest).map((r) => r.id))) await tx.onboardingTemplateItem.update({ where: { id: row.id }, data: { sortOrder: row.sortOrder } });
    if (rest.length === 0) await tx.onboardingTemplate.update({ where: { id: item.templateId }, data: { isActive: false, isDefault: false } });
  });
  await logAudit({ userId: actorId, action: "onboarding.template_item_removed", entity: "onboarding_template", entityId: item.templateId, detail: { itemId } });
  return { ok: true };
}

export async function moveTemplateItem(actorId: string, itemId: string, direction: "up" | "down"): Promise<TemplateResult> {
  const item = await db.onboardingTemplateItem.findUnique({ where: { id: itemId }, select: { templateId: true } });
  if (!item) return { ok: false, error: "This task no longer exists." };
  const items = await db.onboardingTemplateItem.findMany({ where: { templateId: item.templateId }, select: { id: true, sortOrder: true, title: true } });
  const order = moveItem(items, itemId, direction);
  await db.$transaction(renumber(order).map((row) => db.onboardingTemplateItem.update({ where: { id: row.id }, data: { sortOrder: row.sortOrder } })));
  await logAudit({ userId: actorId, action: "onboarding.template_item_moved", entity: "onboarding_template", entityId: item.templateId, detail: { itemId, direction } });
  return { ok: true };
}
