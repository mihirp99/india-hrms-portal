import type { LeaveTypeInput } from "./schema";

/**
 * The SolidCAM "Leave and Attendance Policy" as leave types. Loaded ONLY by the Admin / HR button "Load SolidCAM
 * policy leave types" (src/modules/leave/service.ts loadPolicyLeaveTypes); nothing here is created automatically and
 * nothing is seeded. The button is idempotent: a type whose code already exists is left exactly as it is, so HR's own
 * edits are never overwritten. Every number below comes from the policy PDF unless the comment says ASSUMPTION.
 */

const NOT_INTERNS: Array<"FULL_TIME" | "PART_TIME" | "CONTRACT"> = ["FULL_TIME", "PART_TIME", "CONTRACT"];

const base = {
  isPaid: true,
  allowHalfDay: false,
  carryForwardLimit: 0,
  allowNegativeBalance: false,
  maxConsecutiveDays: null,
  minNoticeDays: 0,
  requiresReasonAlways: true,
  attachmentRequiredAfterDays: null,
  countWeekendsAndHolidays: false,
  applicableGender: null,
  annualQuota: 0,
  accrualMode: "UPFRONT",
  accrualPerMonth: 0,
  maxAccumulation: null,
  advanceDaysAllowed: 0,
  allowClubbing: true,
  lifetimeLimitCount: null,
  applicableEmploymentTypes: [],
  allowBackdated: true,
  requiredFields: [],
  entitlementDaysPerEvent: null,
  validWithinDaysOfEvent: null,
  earliestStartDaysBeforeEvent: null,
  proofNote: null,
  blockedDuringNotice: false,
  prerequisiteTypeCode: null,
  proRataFirstYear: true,
  sortOrder: 0,
} as const satisfies Omit<LeaveTypeInput, "name" | "code">;

function type(overrides: Partial<LeaveTypeInput> & Pick<LeaveTypeInput, "name" | "code" | "sortOrder">): LeaveTypeInput {
  return { ...base, applicableEmploymentTypes: [], requiredFields: [], ...overrides } as LeaveTypeInput;
}

export const POLICY_LEAVE_TYPES: readonly LeaveTypeInput[] = [
  // Annual Leave: 15 days a year, earned 1.25 at each month end, carry forward up to 5, never more than 20 in the balance,
  // up to 5 days in advance of accrual, not during the notice period.
  type({
    name: "Annual Leave",
    code: "AL",
    sortOrder: 10,
    accrualMode: "MONTHLY",
    annualQuota: 15,
    accrualPerMonth: 1.25,
    carryForwardLimit: 5,
    maxAccumulation: 20,
    advanceDaysAllowed: 5, // ASSUMPTION: "advance request (max 5 days)" = the balance may go up to 5 days negative.
    allowHalfDay: true,
    requiresReasonAlways: false,
    allowBackdated: false, // ASSUMPTION: the policy talks about advance requests; HR can still apply with an exception.
    blockedDuringNotice: true,
    applicableEmploymentTypes: [...NOT_INTERNS],
  }),
  // Casual Leave: 8 a year on 1 January, lapses at year end, max 3 days, not clubbed with any other leave.
  type({
    name: "Casual Leave",
    code: "CL",
    sortOrder: 20,
    annualQuota: 8,
    allowHalfDay: true,
    maxConsecutiveDays: 3,
    allowClubbing: false,
    attachmentRequiredAfterDays: 2,
    proofNote: "a medical certificate (only if this leave is for illness)",
    applicableEmploymentTypes: [...NOT_INTERNS],
  }),
  type({
    name: "Marriage Leave",
    code: "MRG",
    sortOrder: 30,
    accrualMode: "EVENT",
    entitlementDaysPerEvent: 3,
    lifetimeLimitCount: 1,
    allowBackdated: false,
    requiredFields: ["proofDeclaration"],
    proofNote: "the marriage invitation card",
    applicableEmploymentTypes: [...NOT_INTERNS],
  }),
  // Paternity / Adoption: 3 full days, up to 2 children, must start within 60 days of the event.
  type({
    name: "Paternity / Adoption Leave",
    code: "PAT",
    sortOrder: 40,
    accrualMode: "EVENT",
    entitlementDaysPerEvent: 3,
    lifetimeLimitCount: 2,
    applicableGender: "MALE",
    requiredFields: ["eventDate"],
    validWithinDaysOfEvent: 60,
    applicableEmploymentTypes: [...NOT_INTERNS],
  }),
  // Maternity: 26 weeks (182 days) INCLUDING weekly offs and holidays; at most 8 weeks (56 days) before the expected delivery.
  type({
    name: "Maternity Leave",
    code: "MAT",
    sortOrder: 50,
    accrualMode: "EVENT",
    entitlementDaysPerEvent: 182,
    countWeekendsAndHolidays: true,
    applicableGender: "FEMALE",
    requiredFields: ["expectedDeliveryDate"],
    earliestStartDaysBeforeEvent: 56,
    applicableEmploymentTypes: [...NOT_INTERNS],
  }),
  type({
    name: "Adoption / Commissioning Mother Leave",
    code: "MAT-ADO",
    sortOrder: 52,
    accrualMode: "EVENT",
    entitlementDaysPerEvent: 84,
    countWeekendsAndHolidays: true,
    applicableGender: "FEMALE",
    requiredFields: ["eventDate"], // the date of adoption / commissioning
    applicableEmploymentTypes: [...NOT_INTERNS],
  }),
  type({
    name: "Miscarriage / MTP Leave",
    code: "MAT-MSC",
    sortOrder: 54,
    accrualMode: "EVENT",
    entitlementDaysPerEvent: 42,
    countWeekendsAndHolidays: true,
    applicableGender: "FEMALE",
    requiredFields: ["eventDate"],
    applicableEmploymentTypes: [...NOT_INTERNS],
  }),
  type({
    name: "Tubectomy Leave",
    code: "MAT-TUB",
    sortOrder: 56,
    accrualMode: "EVENT",
    entitlementDaysPerEvent: 14,
    countWeekendsAndHolidays: true,
    applicableGender: "FEMALE",
    requiredFields: ["eventDate"],
    applicableEmploymentTypes: [...NOT_INTERNS],
  }),
  // Critical illness arising out of pregnancy: an additional month (30 days, ASSUMPTION) once maternity leave is over.
  type({
    name: "Critical Illness Leave (pregnancy related)",
    code: "MAT-CRI",
    sortOrder: 58,
    accrualMode: "EVENT",
    entitlementDaysPerEvent: 30,
    countWeekendsAndHolidays: true,
    applicableGender: "FEMALE",
    requiredFields: ["expectedDeliveryDate"],
    prerequisiteTypeCode: "MAT",
    applicableEmploymentTypes: [...NOT_INTERNS],
  }),
  // Special Leave: 1 full day a year, upfront, no carry forward (ASSUMPTION: not pro-rated, it is a single full day).
  type({
    name: "Special Leave",
    code: "SPL",
    sortOrder: 60,
    annualQuota: 1,
    proRataFirstYear: false,
    allowBackdated: false,
    applicableEmploymentTypes: [...NOT_INTERNS],
  }),
  // Bereavement: 3 full days per event, immediate family only, applied for afterwards if needed.
  type({
    name: "Bereavement Leave",
    code: "BRV",
    sortOrder: 70,
    accrualMode: "EVENT",
    entitlementDaysPerEvent: 3,
    requiredFields: ["eventDate", "relationship"],
    applicableEmploymentTypes: [...NOT_INTERNS],
  }),
  type({
    name: "Leave Without Pay (LOP)",
    code: "LOP",
    sortOrder: 80,
    isPaid: false,
    allowHalfDay: true,
    allowNegativeBalance: true,
  }),
  // Interns: one leave a month, unused leave carries forward without a limit during the training period.
  type({
    name: "Intern Leave",
    code: "INT",
    sortOrder: 90,
    accrualMode: "MONTHLY",
    annualQuota: 12,
    accrualPerMonth: 1,
    carryForwardLimit: 365,
    allowHalfDay: true,
    applicableEmploymentTypes: ["INTERN"],
  }),
];
