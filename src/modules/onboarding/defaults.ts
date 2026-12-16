import { PORTAL_LOGIN_TASK_TITLE, type OwnerRole } from "./rules";

/**
 * The standard Day-1 checklist. It is created on demand (an Admin or HR clicks "Create default Day-1 template", or the
 * first time a joiner is registered while no template exists), never by seed data, so a live database is not touched
 * until somebody uses onboarding.
 */
export const DEFAULT_TEMPLATE_NAME = "Standard Day-1 onboarding";
export const DEFAULT_TEMPLATE_DESCRIPTION = "The usual checklist for a new joiner: documents, accounts, equipment and the first week. Edit a copy or add your own template for special cases.";

export interface DefaultItem {
  title: string;
  description: string;
  ownerRole: OwnerRole;
  dueOffsetDays: number;
  isRequired: boolean;
}

export const DEFAULT_TEMPLATE_ITEMS: readonly DefaultItem[] = [
  {
    title: "Collect joining documents and the signed offer letter",
    description: "Identity and address proof, education and experience certificates, relieving letter and the signed offer. Keep originals checked and copies filed.",
    ownerRole: "HR",
    dueOffsetDays: -2,
    isRequired: true,
  },
  {
    title: "Create the work email / Microsoft account",
    description: "Create the mailbox and Microsoft account by hand for now (automatic creation comes in a later phase), then share the sign-in with HR.",
    ownerRole: "ADMIN",
    dueOffsetDays: -3,
    isRequired: true,
  },
  {
    title: "Assign the laptop and accessories",
    description: "Prepare the laptop, charger, mouse and any other equipment, and record the asset tags.",
    ownerRole: "ADMIN",
    dueOffsetDays: -1,
    isRequired: true,
  },
  {
    title: PORTAL_LOGIN_TASK_TITLE,
    description: "Create the employee's HRMS portal login from the Employee master and share the one-time temporary password privately. Done automatically when the login is created while registering the joiner.",
    ownerRole: "HR",
    dueOffsetDays: -1,
    isRequired: true,
  },
  {
    title: "Issue the ID card / access card",
    description: "Needed for office and hybrid employees. Skip for fully remote joiners.",
    ownerRole: "HR",
    dueOffsetDays: 0,
    isRequired: false,
  },
  {
    title: "Collect bank and statutory details",
    description: "Bank account, PAN, Aadhaar (last 4 digits) and UAN, entered in the Employee master under Sensitive details so payroll can run for the new joiner.",
    ownerRole: "FINANCE",
    dueOffsetDays: 0,
    isRequired: true,
  },
  {
    title: "Introduce the joiner to the team and give a Day-1 welcome",
    description: "Welcome the new joiner, introduce them to the team and walk through the first day and the first week.",
    ownerRole: "MANAGER",
    dueOffsetDays: 0,
    isRequired: true,
  },
  {
    title: "Remind the joiner to read and acknowledge the company policies",
    description: "Policy acknowledgment inside the portal comes later; until then remind the joiner to read the policies and confirm by reply.",
    ownerRole: "HR",
    dueOffsetDays: 2,
    isRequired: true,
  },
  {
    title: "7-day check-in with the new joiner",
    description: "A short one-to-one: how is the first week going, is anything missing, and what is planned for the next 30 days.",
    ownerRole: "MANAGER",
    dueOffsetDays: 7,
    isRequired: true,
  },
];
