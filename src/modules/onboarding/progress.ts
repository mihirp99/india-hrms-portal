import "server-only";
import { db } from "@/lib/db";
import { notify } from "@/modules/notifications/service";
import { needsAcknowledgment } from "@/modules/policies/rules";
import { fullName } from "@/modules/employees/rules";

const OPEN = ["NOT_STARTED", "IN_PROGRESS"] as const;

async function hrUserIds(): Promise<string[]> {
  const rows = await db.user.findMany({ where: { role: "HR", status: "ACTIVE" }, select: { id: true } });
  return rows.map((row) => row.id);
}

/** Profile is complete when the joiner has saved contact and address details, statutory numbers, and the three files. */
export async function isJoinerProfileComplete(employeeId: string): Promise<boolean> {
  const employee = await db.employee.findUnique({
    where: { id: employeeId },
    select: {
      workEmail: true,
      personalEmail: true,
      phone: true,
      address: true,
      emergencyContactName: true,
      emergencyContactPhone: true,
      profileDetails: { select: { permanentLine1: true, permanentCity: true, permanentPin: true, fatherName: true } },
      sensitive: { select: { panNumberEnc: true, aadhaarLast4Enc: true, uanNumberEnc: true } },
      profileDocuments: { select: { kind: true } },
    },
  });
  if (!employee?.profileDetails || !employee.sensitive) return false;
  const details = employee.profileDetails;
  const addressReady = Boolean((details.permanentLine1 && details.permanentCity && details.permanentPin) || employee.address);
  const kinds = new Set(employee.profileDocuments.map((doc) => doc.kind));
  return Boolean(
    employee.workEmail &&
      employee.personalEmail &&
      employee.phone &&
      employee.emergencyContactName &&
      employee.emergencyContactPhone &&
      details.fatherName &&
      addressReady &&
      employee.sensitive.panNumberEnc &&
      employee.sensitive.aadhaarLast4Enc &&
      employee.sensitive.uanNumberEnc &&
      kinds.has("PAN") &&
      kinds.has("AADHAAR") &&
      kinds.has("UAN"),
  );
}

async function policiesAcknowledged(userId: string): Promise<boolean> {
  const policies = await db.policy.findMany({
    where: { isActive: true },
    select: {
      isActive: true,
      versions: {
        where: { status: "PUBLISHED" },
        orderBy: { version: "desc" },
        take: 1,
        select: { id: true, acknowledgments: { where: { userId }, select: { id: true }, take: 1 } },
      },
    },
  });
  const required = policies.filter((policy) => policy.versions[0]);
  if (required.length === 0) return false;
  return required.every((policy) => {
    const latest = policy.versions[0];
    const acknowledged = Boolean(latest && latest.acknowledgments.length > 0);
    return !needsAcknowledgment({
      policyIsActive: policy.isActive,
      latestPublishedVersionId: latest?.id ?? null,
      acknowledgedVersionId: acknowledged ? (latest?.id ?? null) : null,
    });
  });
}

/** Tell HR once when a joiner finishes the profile or the current policies. Sends nothing for a cancelled or finished onboarding. */
export async function maybeNotifyOnboardingProgress(userId: string): Promise<void> {
  try {
    const employee = await db.employee.findUnique({
      where: { userId },
      select: { id: true, firstName: true, lastName: true, employeeCode: true, onboarding: { select: { id: true, status: true, profileNotifiedAt: true, policiesNotifiedAt: true } } },
    });
    const onboarding = employee?.onboarding;
    if (!employee || !onboarding || !OPEN.includes(onboarding.status as (typeof OPEN)[number])) return;

    const name = fullName(employee);
    const hr = await hrUserIds();

    if (!onboarding.profileNotifiedAt && (await isJoinerProfileComplete(employee.id))) {
      const marked = await db.onboarding.updateMany({
        where: { id: onboarding.id, status: { in: [...OPEN] }, profileNotifiedAt: null },
        data: { profileNotifiedAt: new Date() },
      });
      if (marked.count === 1) {
        await notify({
          userIds: hr,
          type: "onboarding.profile_completed",
          title: `Profile completed: ${name}`,
          body: `${name} (${employee.employeeCode}) has completed their profile, company email and statutory documents.`,
          linkPath: `/modules/onboarding/${onboarding.id}`,
          email: true,
        });
      }
    }

    if (!onboarding.policiesNotifiedAt && (await policiesAcknowledged(userId))) {
      const marked = await db.onboarding.updateMany({
        where: { id: onboarding.id, status: { in: [...OPEN] }, policiesNotifiedAt: null },
        data: { policiesNotifiedAt: new Date() },
      });
      if (marked.count === 1) {
        await notify({
          userIds: hr,
          type: "onboarding.policies_acknowledged",
          title: `Policies acknowledged: ${name}`,
          body: `${name} (${employee.employeeCode}) has acknowledged the current company policies.`,
          linkPath: `/modules/onboarding/${onboarding.id}`,
          email: true,
        });
      }
    }
  } catch (error) {
    console.error("[onboarding] progress notice failed:", error instanceof Error ? error.message : "unknown");
  }
}
