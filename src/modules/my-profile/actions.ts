"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { logAudit } from "@/lib/audit";
import { db } from "@/lib/db";
import { encryptSensitive, getKeyring, isEncryptionConfigured } from "@/modules/employees/sensitive";
import { canEditOwnContact, NO_EMPLOYEE_MESSAGE, formatAddress } from "./rules";
import { maybeNotifyOnboardingProgress } from "@/modules/onboarding/progress";
import { normalizedStatutory, profileSchema } from "./schema";

export interface ProfileActionResult {
  ok?: boolean;
  error?: string;
  message?: string;
}

function text(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function updateOwnProfileAction(_prev: unknown, formData: FormData): Promise<ProfileActionResult> {
  const user = await requireModule("my-profile");
  const employee = await db.employee.findUnique({
    where: { userId: user.id },
    select: { id: true, status: true, workEmail: true, userId: true, onboarding: { select: { status: true } } },
  });
  if (!employee) return { error: NO_EMPLOYEE_MESSAGE };
  if (!canEditOwnContact(employee.status)) return { error: "This profile can no longer be edited. Ask HR if a detail needs to change." };
  if (user.role === "SUPER_ADMIN" && (text(formData, "panNumber").trim() || text(formData, "aadhaarNumber").trim() || text(formData, "uanNumber").trim())) {
    return { error: "Super Admin cannot view or change PAN, Aadhaar or UAN." };
  }

  const onboardingOpen = employee.onboarding?.status === "NOT_STARTED" || employee.onboarding?.status === "IN_PROGRESS";
  const workEmailInput = text(formData, "workEmail").trim().toLowerCase();
  if (onboardingOpen && workEmailInput && workEmailInput !== employee.workEmail.toLowerCase()) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(workEmailInput) || workEmailInput.length > 200) return { error: "Enter a valid company email." };
    const takenEmployee = await db.employee.findFirst({ where: { workEmail: workEmailInput, id: { not: employee.id } }, select: { id: true } });
    const takenUser = await db.user.findFirst({ where: { email: workEmailInput, id: { not: user.id } }, select: { id: true } });
    if (takenEmployee || takenUser) return { error: "Another person already uses this company email." };
  }

  const parsed = profileSchema.safeParse({
    personalEmail: text(formData, "personalEmail"),
    phone: text(formData, "phone"),
    fatherName: text(formData, "fatherName"),
    motherName: text(formData, "motherName"),
    hasSpouse: text(formData, "hasSpouse"),
    spouseName: text(formData, "spouseName"),
    spouseRelation: text(formData, "spouseRelation"),
    emergencyContactName: text(formData, "emergencyContactName"),
    emergencyContactRelation: text(formData, "emergencyContactRelation"),
    emergencyContactPhone: text(formData, "emergencyContactPhone"),
    emergencyContactAddress: text(formData, "emergencyContactAddress"),
    permanentLine1: text(formData, "permanentLine1"),
    permanentLine2: text(formData, "permanentLine2"),
    permanentCountry: text(formData, "permanentCountry"),
    permanentState: text(formData, "permanentState"),
    permanentCity: text(formData, "permanentCity"),
    permanentPin: text(formData, "permanentPin"),
    currentSameAsPermanent: text(formData, "currentSameAsPermanent"),
    currentLine1: text(formData, "currentLine1"),
    currentLine2: text(formData, "currentLine2"),
    currentCountry: text(formData, "currentCountry"),
    currentState: text(formData, "currentState"),
    currentCity: text(formData, "currentCity"),
    currentPin: text(formData, "currentPin"),
    panNumber: text(formData, "panNumber"),
    aadhaarNumber: text(formData, "aadhaarNumber"),
    uanNumber: text(formData, "uanNumber"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the details and try again." };
  const companyEmail = onboardingOpen && workEmailInput ? workEmailInput : employee.workEmail.toLowerCase();
  if (parsed.data.personalEmail && parsed.data.personalEmail === companyEmail) {
    return { error: "The personal email must be different from the work email." };
  }

  const statutory = normalizedStatutory(parsed.data);
  const statutoryFields = (["panNumber", "aadhaarLast4", "uanNumber"] as const).filter((field) => statutory[field]);
  if (statutoryFields.length > 0 && !isEncryptionConfigured()) {
    return { error: "Sensitive details cannot be saved until the encryption key is configured. Ask the administrator." };
  }

  const same = parsed.data.currentSameAsPermanent;
  const current = same
    ? {
        line1: parsed.data.permanentLine1 ?? null,
        line2: parsed.data.permanentLine2 ?? null,
        country: parsed.data.permanentCountry ?? null,
        state: parsed.data.permanentState ?? null,
        city: parsed.data.permanentCity ?? null,
        pin: parsed.data.permanentPin ?? null,
      }
    : {
        line1: parsed.data.currentLine1 ?? null,
        line2: parsed.data.currentLine2 ?? null,
        country: parsed.data.currentCountry ?? null,
        state: parsed.data.currentState ?? null,
        city: parsed.data.currentCity ?? null,
        pin: parsed.data.currentPin ?? null,
      };
  const permanentText = formatAddress({
    line1: parsed.data.permanentLine1 ?? null,
    line2: parsed.data.permanentLine2 ?? null,
    city: parsed.data.permanentCity ?? null,
    state: parsed.data.permanentState ?? null,
    pin: parsed.data.permanentPin ?? null,
    country: parsed.data.permanentCountry ?? null,
  });

  const hasSpouse = parsed.data.hasSpouse === "YES";
  const details = {
    fatherName: parsed.data.fatherName ?? null,
    motherName: parsed.data.motherName ?? null,
    hasSpouse,
    spouseName: hasSpouse ? (parsed.data.spouseName ?? null) : null,
    spouseRelation: hasSpouse ? (parsed.data.spouseRelation ?? null) : null,
    emergencyContactRelation: parsed.data.emergencyContactRelation ?? null,
    emergencyContactAddress: parsed.data.emergencyContactAddress ?? null,
    permanentLine1: parsed.data.permanentLine1 ?? null,
    permanentLine2: parsed.data.permanentLine2 ?? null,
    permanentCountry: parsed.data.permanentCountry ?? null,
    permanentState: parsed.data.permanentState ?? null,
    permanentCity: parsed.data.permanentCity ?? null,
    permanentPin: parsed.data.permanentPin ?? null,
    currentSameAsPermanent: same,
    currentLine1: current.line1,
    currentLine2: current.line2,
    currentCountry: current.country,
    currentState: current.state,
    currentCity: current.city,
    currentPin: current.pin,
  };

  await db.$transaction(async (tx) => {
    const nextWorkEmail = onboardingOpen && workEmailInput ? workEmailInput : employee.workEmail;
    await tx.employee.update({
      where: { id: employee.id },
      data: {
        personalEmail: parsed.data.personalEmail ?? null,
        phone: parsed.data.phone ?? null,
        address: permanentText,
        emergencyContactName: parsed.data.emergencyContactName ?? null,
        emergencyContactPhone: parsed.data.emergencyContactPhone ?? null,
        workEmail: nextWorkEmail,
      },
    });
    if (nextWorkEmail !== employee.workEmail) {
      await tx.user.update({ where: { id: user.id }, data: { email: nextWorkEmail } });
    }
    await tx.employeeProfileDetails.upsert({
      where: { employeeId: employee.id },
      create: { employeeId: employee.id, ...details },
      update: details,
    });
    if (statutoryFields.length > 0) {
      const encrypted = encryptSensitive(employee.id, statutory, getKeyring());
      await tx.employeeSensitive.upsert({
        where: { employeeId: employee.id },
        create: { employeeId: employee.id, ...encrypted, updatedById: user.id },
        update: { ...encrypted, updatedById: user.id },
      });
    }
  });

  const changed = [
    "personalEmail",
    "phone",
    "fatherName",
    "motherName",
    "hasSpouse",
    "spouseName",
    "spouseRelation",
    "emergencyContactName",
    "emergencyContactRelation",
    "emergencyContactPhone",
    "emergencyContactAddress",
    "permanentAddress",
    "currentAddress",
    ...statutoryFields,
  ];
  await logAudit({
    userId: user.id,
    action: "profile.details_updated",
    entity: "employee",
    entityId: employee.id,
    detail: { changed },
  });
  revalidatePath("/modules/my-profile");
  revalidatePath("/modules/employees");
  await maybeNotifyOnboardingProgress(user.id);
  return { ok: true, message: "Your profile was saved." };
}
