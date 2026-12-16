import { z } from "zod";
import { MAX_ADJUSTMENT_DAYS, MAX_REASON_LENGTH, REQUIRED_FIELD_KEYS, RELATIONSHIP_KEYS, isIsoDate } from "./rules";

/** Input validation for Leave management (pure, no database). Every server action parses with these. */

const collapse = (value: string) => value.replace(/\s+/g, " ").trim();

const halfDays = (label: string, max: number) =>
  z
    .number({ error: `Enter ${label} as a number.` })
    .min(0, `${label} cannot be negative.`)
    .max(max, `${label} can be at most ${max}.`)
    .refine((n) => Math.round(n * 2) === n * 2, `${label} must be a whole or half number (for example 12 or 7.5).`);

const optionalWhole = (label: string, max: number) =>
  z
    .number({ error: `Enter ${label} as a number, or leave it empty.` })
    .int(`${label} must be a whole number.`)
    .min(1, `${label} must be at least 1, or leave it empty.`)
    .max(max, `${label} can be at most ${max}.`)
    .nullable();

export const leaveTypeSchema = z.object({
  name: z
    .string()
    .transform(collapse)
    .pipe(z.string().min(2, "Enter a name of at least 2 characters.").max(60, "The name is too long (60 characters at most).")),
  code: z
    .string()
    .trim()
    .toUpperCase()
    .pipe(z.string().regex(/^[A-Z0-9][A-Z0-9_-]{0,9}$/, "The code must be 1 to 10 characters: letters, digits, - or _ (for example CL).")),
  annualQuota: halfDays("The yearly quota", 365),
  isPaid: z.boolean(),
  allowHalfDay: z.boolean(),
  carryForwardLimit: halfDays("The carry-forward limit", 365),
  allowNegativeBalance: z.boolean(),
  maxConsecutiveDays: optionalWhole("The maximum days at a time", 366),
  minNoticeDays: z.number({ error: "Enter the notice days as a number." }).int("Notice must be a whole number of days.").min(0, "Notice cannot be negative.").max(365, "Notice can be at most 365 days."),
  requiresReasonAlways: z.boolean(),
  attachmentRequiredAfterDays: optionalWhole("The document threshold", 366),
  countWeekendsAndHolidays: z.boolean(),
  applicableGender: z.enum(["FEMALE", "MALE", "OTHER", "PREFER_NOT_TO_SAY"]).nullable(),
  sortOrder: z.number().int().min(0).max(9999),
  accrualMode: z.enum(["UPFRONT", "MONTHLY", "EVENT"]),
  accrualPerMonth: z.number({ error: "Enter the monthly accrual as a number." }).min(0, "The monthly accrual cannot be negative.").max(31, "The monthly accrual can be at most 31.").refine((n) => Math.round(n * 1000) === n * 1000, "Use at most three decimals."),
  maxAccumulation: z.number({ error: "Enter the maximum balance as a number, or leave it empty." }).min(0).max(1000).refine((n) => Math.round(n * 2) === n * 2, "Use whole or half days.").nullable(),
  advanceDaysAllowed: halfDays("The advance days", 365),
  allowClubbing: z.boolean(),
  lifetimeLimitCount: optionalWhole("The lifetime limit", 50),
  applicableEmploymentTypes: z.array(z.enum(["FULL_TIME", "PART_TIME", "CONTRACT", "INTERN"])).max(4),
  allowBackdated: z.boolean(),
  requiredFields: z.array(z.enum(REQUIRED_FIELD_KEYS)).max(REQUIRED_FIELD_KEYS.length),
  entitlementDaysPerEvent: z.number({ error: "Enter the days per event as a number, or leave it empty." }).min(0.5).max(730).refine((n) => Math.round(n * 2) === n * 2, "Use whole or half days.").nullable(),
  validWithinDaysOfEvent: optionalWhole("The days after the event", 730),
  earliestStartDaysBeforeEvent: optionalWhole("The days before the event", 730),
  proofNote: z.string().transform(collapse).pipe(z.string().max(120, "The proof description is too long (120 characters at most).")).nullable(),
  blockedDuringNotice: z.boolean(),
  prerequisiteTypeCode: z.string().trim().toUpperCase().pipe(z.string().regex(/^[A-Z0-9][A-Z0-9_-]{0,9}$/, "Enter the code of another leave type.")).nullable(),
  proRataFirstYear: z.boolean(),
}).refine((t) => t.accrualMode !== "MONTHLY" || t.accrualPerMonth > 0, { message: "A monthly leave type needs a monthly accrual above zero.", path: ["accrualPerMonth"] })
  .refine((t) => t.accrualMode !== "EVENT" || t.entitlementDaysPerEvent !== null, { message: "An event leave type needs the days it gives per event.", path: ["entitlementDaysPerEvent"] });
export type LeaveTypeInput = z.infer<typeof leaveTypeSchema>;

export const idSchema = z.uuid("Unknown record.");

export const yearSchema = z.number({ error: "Choose a year." }).int("Choose a year.").min(2000, "Choose a year from 2000.").max(2100, "Choose a valid year.");

const halfSchema = z.enum(["FULL", "FIRST_HALF", "SECOND_HALF"], { error: "Choose full day, first half or second half." });

export const applySchema = z.object({
  leaveTypeId: z.uuid("Choose a leave type."),
  startDate: z.string().refine(isIsoDate, "Choose a valid start date."),
  endDate: z.string().refine(isIsoDate, "Choose a valid end date."),
  startHalf: halfSchema,
  endHalf: halfSchema,
  reason: z.string().transform((v) => v.trim()).pipe(z.string().max(MAX_REASON_LENGTH, `The reason can be at most ${MAX_REASON_LENGTH} characters.`)),
  eventDate: z.string().refine(isIsoDate, "Choose a valid event date.").nullish(),
  expectedDeliveryDate: z.string().refine(isIsoDate, "Choose a valid expected delivery date.").nullish(),
  relationship: z.enum(RELATIONSHIP_KEYS as [string, ...string[]], { error: "Choose the relationship." }).nullish(),
  proofDeclared: z.boolean().optional(),
  /** HR / Admin only: apply for this employee instead of yourself. */
  employeeId: z.uuid("Choose an employee.").nullish(),
  /** HR / Admin only, with employeeId: the mandatory reason of an exception to the policy. */
  overrideReason: z.string().transform((v) => v.trim()).pipe(z.string().max(MAX_REASON_LENGTH)).nullish(),
});
export type ApplyInput = z.infer<typeof applySchema>;

export const adjustSchema = z.object({
  employeeId: z.uuid("Choose an employee."),
  leaveTypeId: z.uuid("Choose a leave type."),
  year: yearSchema,
  days: z.number({ error: "Enter the days to add or take away." }).min(-MAX_ADJUSTMENT_DAYS).max(MAX_ADJUSTMENT_DAYS),
  reason: z.string().transform((v) => v.trim()).pipe(z.string().max(MAX_REASON_LENGTH)),
});
export type AdjustInput = z.infer<typeof adjustSchema>;

export const cancelSchema = z.object({
  requestId: z.uuid("This leave request could not be found."),
  reason: z.string().transform((v) => v.trim()).pipe(z.string().max(MAX_REASON_LENGTH, `The reason can be at most ${MAX_REASON_LENGTH} characters.`)),
});
