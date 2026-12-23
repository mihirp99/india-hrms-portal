import "server-only";

import { logAudit } from "@/lib/audit";
import { renderEmail } from "@/modules/notifications/email-template";
import { notify, sendEmail } from "@/modules/notifications/service";
import { cleanWelcomeDraft, fillWelcomeTemplate, type WelcomeInput } from "./welcome";

export async function sendWelcomeMessage(input: {
  actorId: string;
  employeeId: string;
  userId?: string | null;
  personalEmail?: string | null;
  subject: string;
  body: string;
  fill: WelcomeInput;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const draft = cleanWelcomeDraft(input.subject, input.body);
  if ("error" in draft) return { ok: false, error: draft.error };

  const subject = fillWelcomeTemplate(draft.subject, input.fill);
  const body = fillWelcomeTemplate(draft.body, input.fill);
  const appUrl = process.env.APP_URL?.trim() || "https://team.solidcam.in";

  if (input.userId) {
    await notify({ userId: input.userId, type: "onboarding.welcome", title: subject, body, linkPath: "/", email: true });
  } else {
    const rendered = renderEmail({ title: subject, body, linkPath: "/", appUrl, recipientName: input.fill.firstName });
    await sendEmail({ toEmail: input.fill.workEmail, subject: rendered.subject, text: rendered.text, html: rendered.html });
  }

  if (input.personalEmail && input.personalEmail.toLowerCase() !== input.fill.workEmail.toLowerCase()) {
    const rendered = renderEmail({ title: subject, body, linkPath: "/", appUrl, recipientName: input.fill.firstName });
    await sendEmail({ toEmail: input.personalEmail, subject: rendered.subject, text: rendered.text, html: rendered.html });
  }

  await logAudit({
    userId: input.actorId,
    action: "onboarding.welcome_sent",
    entity: "employee",
    entityId: input.employeeId,
    detail: { toLogin: input.userId ?? null, alsoPersonalEmail: Boolean(input.personalEmail) },
  });
  return { ok: true };
}
