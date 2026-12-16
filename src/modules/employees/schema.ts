import { z } from "zod";
import { SENSITIVE_LABELS, type SensitiveField } from "./sensitive-fields";

/**
 * Validation of employee input (Indian formats). Pure: "today" is passed in (an India date, "YYYY-MM-DD") so the
 * rules about birth and joining dates are testable and always use IST rather than the server's time zone.
 */

export const EMPLOYMENT_TYPES = ["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"] as const;
export const EMPLOYEE_STATUSES = ["ACTIVE", "ON_NOTICE", "EXITED"] as const;
export const GENDERS = ["FEMALE", "MALE", "OTHER", "PREFER_NOT_TO_SAY"] as const;
export const WORK_MODES = ["OFFICE", "HYBRID", "REMOTE"] as const;

export type EmploymentType = (typeof EMPLOYMENT_TYPES)[number];
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];
export type Gender = (typeof GENDERS)[number];
export type WorkMode = (typeof WORK_MODES)[number];

export const EMPLOYMENT_TYPE_LABELS: Record<EmploymentType, string> = { FULL_TIME: "Full time", PART_TIME: "Part time", CONTRACT: "Contract", INTERN: "Intern" };
export const STATUS_LABELS: Record<EmployeeStatus, string> = { ACTIVE: "Active", ON_NOTICE: "On notice", EXITED: "Exited" };
export const GENDER_LABELS: Record<Gender, string> = { FEMALE: "Female", MALE: "Male", OTHER: "Other", PREFER_NOT_TO_SAY: "Prefer not to say" };
export const WORK_MODE_LABELS: Record<WorkMode, string> = { OFFICE: "Office", HYBRID: "Hybrid", REMOTE: "Remote" };

export const MIN_AGE = 16;
export const MAX_AGE = 100;
/** Earliest joining date accepted (guards against typos like 1925). */
export const EARLIEST_JOINING = "1990-01-01";
/** Joining can be recorded up to this many days ahead (a new joiner whose offer is accepted). */
export const MAX_JOINING_DAYS_AHEAD = 120;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDate(value: string): boolean {
  if (!ISO_DATE.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/** Today's date in India as "YYYY-MM-DD". */
export function istToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function addYears(iso: string, years: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const target = new Date(Date.UTC(y + years, m - 1, d));
  // 29 February in a non-leap year rolls into March: step back to the last day of February instead.
  if (target.getUTCMonth() !== m - 1) target.setUTCDate(0);
  return target.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Date input to the Date stored in a PostgreSQL `date` column (midnight UTC keeps the calendar day unchanged). */
export function isoToDbDate(iso: string): Date {
  return new Date(`${iso}T00:00:00.000Z`);
}

export function dbDateToIso(date: Date | null | undefined): string {
  return date ? date.toISOString().slice(0, 10) : "";
}

/** "14 Mar 2024" style for display (calendar date, no time zone shift). */
export function formatCalendarDate(date: Date | string | null | undefined): string {
  if (!date) return "-";
  const iso = typeof date === "string" ? date : dbDateToIso(date);
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
}

// ------------------------------------------------------------------ phone

/**
 * Indian mobile number: 10 digits starting with 6-9, optionally written with +91, 91 or a leading 0, and with spaces
 * or dashes. Returns the normalised form "+91XXXXXXXXXX", or null when it is not a valid mobile number.
 */
export function normalizeIndianMobile(input: string): string | null {
  const compact = input.replace(/[\s\-()]/g, "");
  const match = /^(?:\+91|91|0)?([6-9]\d{9})$/.exec(compact);
  return match ? `+91${match[1]}` : null;
}

export function formatIndianMobile(stored: string | null | undefined): string {
  if (!stored) return "-";
  const m = /^\+91(\d{5})(\d{5})$/.exec(stored);
  return m ? `+91 ${m[1]} ${m[2]}` : stored;
}

// ------------------------------------------------------------------ field helpers

const blankToUndefined = (value: unknown) => (typeof value === "string" && value.trim() === "" ? undefined : value);

const optionalText = (max: number, message: string) => z.preprocess(blankToUndefined, z.string().trim().max(max, message).optional());

const personName = (label: string) =>
  z
    .string()
    .transform((v) => v.replace(/\s+/g, " ").trim())
    .pipe(
      z
        .string()
        .min(1, `Enter the ${label}.`)
        .max(60, `The ${label} is too long (60 characters at most).`)
        .regex(/^[\p{L}][\p{L}\p{M} .'-]*$/u, `The ${label} can contain only letters, spaces, dots, apostrophes and hyphens.`),
    );

const mobile = (message: string) =>
  z.preprocess(
    blankToUndefined,
    z
      .string()
      .trim()
      .transform((v, ctx) => {
        const normalised = normalizeIndianMobile(v);
        if (!normalised) {
          ctx.addIssue({ code: "custom", message });
          return z.NEVER;
        }
        return normalised;
      })
      .optional(),
  );

const optionalEmail = z.preprocess(
  blankToUndefined,
  z.string().trim().toLowerCase().pipe(z.email("Enter a valid email address.")).refine((v) => v.length <= 200, "The email is too long.").optional(),
);

const optionalDate = (message: string) => z.preprocess(blankToUndefined, z.string().trim().refine(isIsoDate, message).optional());
const requiredDate = (required: string, invalid: string) => z.string({ error: required }).trim().min(1, required).refine(isIsoDate, invalid);

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T, message: string) => z.preprocess(blankToUndefined, z.enum(values, message).optional());
const id = (message: string) => z.uuid(message);

// ------------------------------------------------------------------ employee

/**
 * A cross-field check that also runs when other fields already failed, so people see every problem in one go
 * (a plain superRefine is skipped as soon as any single field is invalid). Values of failed fields may be missing.
 */
function everyIssue<T>(fn: (value: Partial<T>, ctx: z.RefinementCtx) => void) {
  return z.superRefine((value, ctx) => fn(value as Partial<T>, ctx as z.RefinementCtx), { when: () => true } as never);
}

export function buildEmployeeSchema(today: string) {
  const base = z.object({
    firstName: personName("first name"),
    lastName: personName("last name"),
    workEmail: z.string({ error: "Enter the work email." }).trim().toLowerCase().pipe(z.email("Enter a valid work email address.")).refine((v) => v.length <= 200, "The email is too long."),
    personalEmail: optionalEmail,
    phone: mobile("Enter a 10-digit Indian mobile number, for example 98765 43210 (+91 is optional)."),
    dateOfBirth: optionalDate("Enter a valid date of birth."),
    gender: optionalEnum(GENDERS, "Choose a gender option."),

    dateOfJoining: requiredDate("Enter the date of joining.", "Enter a valid date of joining."),
    employmentType: z.enum(EMPLOYMENT_TYPES, "Choose an employment type."),
    workMode: optionalEnum(WORK_MODES, "Choose a work mode."),
    departmentId: id("Choose a department."),
    designationId: id("Choose a designation."),
    locationId: id("Choose a location."),
    reportingManagerId: z.preprocess(blankToUndefined, id("Choose a valid reporting manager.").optional()),

    emergencyContactName: optionalText(100, "The emergency contact name is too long (100 characters at most)."),
    emergencyContactPhone: mobile("Enter a 10-digit Indian mobile number for the emergency contact."),
    address: optionalText(500, "The address is too long (500 characters at most)."),
  });

  return base.check(
    everyIssue<z.output<typeof base>>((v, ctx) => {
      const add = (path: string, message: string) => ctx.addIssue({ code: "custom", path: [path], message });

      if (v.dateOfBirth) {
        if (v.dateOfBirth > today) add("dateOfBirth", "The date of birth cannot be in the future.");
        else if (v.dateOfBirth > addYears(today, -MIN_AGE)) add("dateOfBirth", `An employee must be at least ${MIN_AGE} years old.`);
        else if (v.dateOfBirth < addYears(today, -MAX_AGE)) add("dateOfBirth", "Check the date of birth: this would make the person over 100 years old.");
      }

      const joined = v.dateOfJoining;
      if (joined) {
        if (joined < EARLIEST_JOINING) add("dateOfJoining", `The date of joining cannot be before ${EARLIEST_JOINING.slice(0, 4)}.`);
        else if (joined > addDays(today, MAX_JOINING_DAYS_AHEAD)) add("dateOfJoining", `The date of joining is too far in the future (at most ${MAX_JOINING_DAYS_AHEAD} days ahead).`);
        else if (v.dateOfBirth && joined < addYears(v.dateOfBirth, MIN_AGE)) add("dateOfJoining", `The date of joining is before the employee turned ${MIN_AGE}.`);
      }

      if (v.workEmail && v.personalEmail && v.workEmail === v.personalEmail) add("personalEmail", "The personal email must be different from the work email.");

      if (v.emergencyContactName && !v.emergencyContactPhone) add("emergencyContactPhone", "Enter the emergency contact's phone number too.");
      if (v.emergencyContactPhone && !v.emergencyContactName) add("emergencyContactName", "Enter the emergency contact's name too.");
    }),
  );
}

export type EmployeeInput = z.infer<ReturnType<typeof buildEmployeeSchema>>;

/** The scalar fields of EmployeeInput that are stored on the Employee row (used to report which fields changed). */
export const EMPLOYEE_FIELDS = [
  "firstName",
  "lastName",
  "workEmail",
  "personalEmail",
  "phone",
  "dateOfBirth",
  "gender",
  "dateOfJoining",
  "employmentType",
  "workMode",
  "departmentId",
  "designationId",
  "locationId",
  "reportingManagerId",
  "emergencyContactName",
  "emergencyContactPhone",
  "address",
] as const satisfies readonly (keyof EmployeeInput)[];

// ------------------------------------------------------------------ sensitive

export const PAN_PATTERN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;
export const IFSC_PATTERN = /^[A-Z]{4}0[A-Z0-9]{6}$/;

const upperCompact = (v: string) => v.replace(/[\s-]/g, "").toUpperCase();

const optionalSensitive = (schema: (value: string) => string | null, message: string) =>
  z.preprocess(
    blankToUndefined,
    z
      .string()
      .transform((v, ctx) => {
        const cleaned = schema(v);
        if (cleaned === null) {
          ctx.addIssue({ code: "custom", message });
          return z.NEVER;
        }
        return cleaned;
      })
      .optional(),
  );

export const sensitiveBaseSchema = z.object({
    panNumber: optionalSensitive((v) => (PAN_PATTERN.test(upperCompact(v)) ? upperCompact(v) : null), "Enter a valid PAN: 5 letters, 4 digits, 1 letter (for example ABCDE1234F)."),
    aadhaarLast4: optionalSensitive((v) => (/^\d{4}$/.test(v.replace(/\s/g, "")) ? v.replace(/\s/g, "") : null), "Enter only the last 4 digits of the Aadhaar number."),
    bankAccountNumber: optionalSensitive((v) => (/^\d{9,18}$/.test(v.replace(/[\s-]/g, "")) ? v.replace(/[\s-]/g, "") : null), "Enter a valid bank account number (9 to 18 digits)."),
    bankIfsc: optionalSensitive((v) => (IFSC_PATTERN.test(upperCompact(v)) ? upperCompact(v) : null), "Enter a valid IFSC: 4 letters, a zero, then 6 letters or digits (for example HDFC0001234)."),
    bankName: optionalSensitive((v) => (v.trim().length >= 2 && v.trim().length <= 100 ? v.trim().replace(/\s+/g, " ") : null), "Enter the bank name (2 to 100 characters)."),
    uanNumber: optionalSensitive((v) => (/^\d{12}$/.test(v.replace(/\s/g, "")) ? v.replace(/\s/g, "") : null), "Enter a valid 12-digit UAN."),
});

export const BANK_IFSC_REQUIRED = "Enter the IFSC code that goes with this bank account.";

/** For a new employee: a bank account must come with its IFSC. (When editing, an IFSC that is already stored counts.) */
export const sensitiveSchema = sensitiveBaseSchema.check(
  everyIssue<z.output<typeof sensitiveBaseSchema>>((v, ctx) => {
    if (v.bankAccountNumber && !v.bankIfsc) ctx.addIssue({ code: "custom", path: ["bankIfsc"], message: BANK_IFSC_REQUIRED });
  }),
);

export type SensitiveInput = z.infer<typeof sensitiveSchema>;

export function providedSensitiveFields(input: Partial<Record<SensitiveField, string | undefined>>): SensitiveField[] {
  return (Object.keys(SENSITIVE_LABELS) as SensitiveField[]).filter((f) => input[f] !== undefined);
}

// ------------------------------------------------------------------ form helpers

export type FieldErrors = Record<string, string>;

/** Collapses zod issues into one message per field (the first one wins). */
export function fieldErrorsOf(issues: readonly { path: readonly PropertyKey[]; message: string }[]): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of issues) {
    const key = String(issue.path[0] ?? "form");
    if (!(key in errors)) errors[key] = issue.message;
  }
  return errors;
}

/** Plain string values of a submitted form (files and repeated keys are ignored). */
export function formValues(formData: FormData): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$ACTION")) values[key] = value;
  }
  return values;
}

export const idSchema = z.uuid("Unknown employee.");

export const statusChangeSchema = z.object({
  status: z.enum(EMPLOYEE_STATUSES, "Choose a status."),
  dateOfLeaving: z.preprocess(blankToUndefined, z.string().trim().refine(isIsoDate, "Enter a valid last working day.").optional()),
  deactivateLogin: z.boolean().default(false),
});
