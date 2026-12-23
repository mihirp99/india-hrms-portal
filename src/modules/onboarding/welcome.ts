/**
 * The welcome message sent when HR adds an employee or starts onboarding. It deliberately has NO password:
 * the temporary password is shown once to HR on screen and shared by HR privately, never by email or notification.
 *
 * The editor starts from this template. HR can rewrite it and add more information. Placeholders are filled
 * when the message is sent, and any text HR already typed is kept.
 */

export const WELCOME_TITLE = "Welcome to SolidCAM India";

export const WELCOME_SUBJECT_TEMPLATE = WELCOME_TITLE;

export const WELCOME_BODY_TEMPLATE = [
  "Hello {{firstName}}, we are glad you are joining us on {{joiningDate}}.",
  "Your sign-in for the India HRMS portal is {{workEmail}}. Open the portal at {{portalUrl}}. HR will share your temporary password with you separately and privately. You will be asked to choose your own password the first time you sign in.",
  "After you sign in, open My profile and add your personal details, company email, PAN, Aadhaar, UAN and the matching documents. Then read and acknowledge the company policies.",
  "{{managerLine}}",
  "If anything is unclear before you start, reply to HR.",
].join("\n\n");

export interface WelcomeInput {
  firstName: string;
  lastName?: string;
  joiningDateText: string;
  workEmail: string;
  managerName?: string | null;
  portalUrl: string;
}

export function managerLine(managerName?: string | null): string {
  return managerName ? `${managerName} is your reporting manager and will welcome you on your first day.` : "Your reporting manager will welcome you on your first day.";
}

export function fillWelcomeTemplate(template: string, input: WelcomeInput): string {
  const values: Record<string, string> = {
    firstName: input.firstName,
    lastName: input.lastName ?? "",
    joiningDate: input.joiningDateText,
    workEmail: input.workEmail,
    managerName: input.managerName?.trim() || "your reporting manager",
    managerLine: managerLine(input.managerName),
    portalUrl: input.portalUrl,
  };
  return template.replace(/\{\{\s*([a-zA-Z]+)\s*\}\}/g, (match, key: string) => (key in values ? values[key] : match));
}

export function buildWelcomeBody(input: WelcomeInput): string {
  return fillWelcomeTemplate(WELCOME_BODY_TEMPLATE, input);
}

export function cleanWelcomeDraft(subject: string, body: string): { subject: string; body: string } | { error: string } {
  const cleanSubject = subject.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  const cleanBody = body.replace(/\r\n/g, "\n").trim();
  if (cleanSubject.length < 2) return { error: "Enter a subject for the welcome email." };
  if (cleanSubject.length > 200) return { error: "The welcome email subject is too long (200 characters at most)." };
  if (cleanBody.length < 10) return { error: "Write the welcome email, or untick sending it." };
  if (cleanBody.length > 8000) return { error: "The welcome email is too long (8000 characters at most)." };
  if (/temporary password\s*[:=]/i.test(cleanBody) || /password\s*[:=]\s*\S+/i.test(cleanBody)) {
    return { error: "Do not put the temporary password in the welcome email. Share it privately." };
  }
  return { subject: cleanSubject, body: cleanBody };
}
