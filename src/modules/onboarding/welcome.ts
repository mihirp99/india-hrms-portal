/**
 * The welcome message sent to a new joiner when their portal login is created. It deliberately has NO password input:
 * the temporary password is shown once to HR on screen and shared by HR privately, never by email or notification.
 */

export const WELCOME_TITLE = "Welcome to SolidCAM India";

export interface WelcomeInput {
  firstName: string;
  joiningDateText: string;
  workEmail: string;
  managerName?: string | null;
  portalUrl: string;
}

export function buildWelcomeBody(input: WelcomeInput): string {
  return [
    `Hello ${input.firstName}, we are glad you are joining us on ${input.joiningDateText}.`,
    `Your account on the India HRMS portal has been created with the sign-in ${input.workEmail}. Open the portal at ${input.portalUrl} and sign in. HR will share your temporary password with you separately and privately. You will be asked to choose your own password the first time you sign in.`,
    "After you sign in, open My profile and add your personal details, company email, PAN, Aadhaar, UAN and the matching documents. Then read and acknowledge the company policies.",
    input.managerName ? `${input.managerName} is your reporting manager and will welcome you on your first day.` : "Your reporting manager will welcome you on your first day.",
    "If anything is unclear before you start, reply to HR.",
  ].join("\n\n");
}
