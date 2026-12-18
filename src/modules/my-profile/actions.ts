"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { canEditOwnContact, NO_EMPLOYEE_MESSAGE } from "./rules";
import { changedContactFields, contactSchema } from "./schema";

export interface ProfileActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
}

export async function updateOwnContactAction(_prev: unknown, formData: FormData): Promise<ProfileActionResult> {
  const user = await requireModule("my-profile");
  const employee = await db.employee.findUnique({
    where: { userId: user.id },
    select: {
      id: true,
      status: true,
      workEmail: true,
      personalEmail: true,
      phone: true,
      address: true,
      emergencyContactName: true,
      emergencyContactPhone: true,
    },
  });
  if (!employee) return { error: NO_EMPLOYEE_MESSAGE };
  if (!canEditOwnContact(employee.status)) return { error: "This profile can no longer be edited. Ask HR if a contact detail needs to change." };

  const parsed = contactSchema.safeParse({
    personalEmail: formData.get("personalEmail"),
    phone: formData.get("phone"),
    address: formData.get("address"),
    emergencyContactName: formData.get("emergencyContactName"),
    emergencyContactPhone: formData.get("emergencyContactPhone"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  if (parsed.data.personalEmail && parsed.data.personalEmail === employee.workEmail) {
    return { error: "The personal email must be different from the work email." };
  }

  const changed = changedContactFields(
    {
      personalEmail: employee.personalEmail,
      phone: employee.phone,
      address: employee.address,
      emergencyContactName: employee.emergencyContactName,
      emergencyContactPhone: employee.emergencyContactPhone,
    },
    parsed.data,
  );
  if (changed.length === 0) return { ok: true, message: "No contact details were changed." };

  await db.employee.update({
    where: { id: employee.id },
    data: {
      personalEmail: parsed.data.personalEmail ?? null,
      phone: parsed.data.phone ?? null,
      address: parsed.data.address ?? null,
      emergencyContactName: parsed.data.emergencyContactName ?? null,
      emergencyContactPhone: parsed.data.emergencyContactPhone ?? null,
    },
  });
  await logAudit({
    userId: user.id,
    action: "profile.contact_updated",
    entity: "employee",
    entityId: employee.id,
    detail: { changed },
  });
  revalidatePath("/modules/my-profile");
  return { ok: true, message: "Your contact details were saved." };
}
