import "server-only";
import { getOffDays } from "./calendar";
import { typeAppliesTo } from "./ledger";
import { getAllTypeBalances, listLeaveTypes, listRequestFacts, type LeaveTypeRow, type LinkedEmployee } from "./queries";
import { addDays, yearOf, type EmployeeFacts, type LeaveTypeRules, type RequestFact } from "./rules";
import { ensureBalancesFor } from "./service";

/** Everything the Apply leave dialog needs for one employee, as plain data (it runs the same pure rules in the browser). */
export interface ApplyContext {
  types: Array<LeaveTypeRules & { id: string; code: string }>;
  balances: Record<string, Record<string, { balance: number; pending: number }>>;
  holidays: string[];
  facts: RequestFact[];
  employee: EmployeeFacts;
  today: string;
}

export function toRules(t: LeaveTypeRow): LeaveTypeRules & { id: string; code: string } {
  return {
    id: t.id,
    code: t.code,
    name: t.name,
    annualQuota: t.annualQuota,
    isPaid: t.isPaid,
    allowHalfDay: t.allowHalfDay,
    allowNegativeBalance: t.allowNegativeBalance,
    carryForwardLimit: t.carryForwardLimit,
    maxConsecutiveDays: t.maxConsecutiveDays,
    minNoticeDays: t.minNoticeDays,
    requiresReasonAlways: t.requiresReasonAlways,
    attachmentRequiredAfterDays: t.attachmentRequiredAfterDays,
    countWeekendsAndHolidays: t.countWeekendsAndHolidays,
    applicableGender: t.applicableGender,
    isActive: t.isActive,
    accrualMode: t.accrualMode,
    accrualPerMonth: t.accrualPerMonth,
    maxAccumulation: t.maxAccumulation,
    advanceDaysAllowed: t.advanceDaysAllowed,
    allowClubbing: t.allowClubbing,
    lifetimeLimitCount: t.lifetimeLimitCount,
    applicableEmploymentTypes: t.applicableEmploymentTypes,
    allowBackdated: t.allowBackdated,
    requiredFields: t.requiredFields,
    entitlementDaysPerEvent: t.entitlementDaysPerEvent,
    validWithinDaysOfEvent: t.validWithinDaysOfEvent,
    earliestStartDaysBeforeEvent: t.earliestStartDaysBeforeEvent,
    proofNote: t.proofNote,
    blockedDuringNotice: t.blockedDuringNotice,
    prerequisiteTypeCode: t.prerequisiteTypeCode,
    proRataFirstYear: t.proRataFirstYear,
  };
}

/** Brings the employee's balances up to date (yearly grant, monthly accruals) and gathers the dialog's data. */
export async function loadApplyContext(employee: LinkedEmployee, today: string, actorId: string | null = null): Promise<ApplyContext> {
  const thisYear = yearOf(today);
  await ensureBalancesFor(employee, [thisYear, thisYear + 1].filter((y) => y >= yearOf(employee.dateOfJoining)), actorId);
  const [allTypes, balances, holidays, facts] = await Promise.all([
    listLeaveTypes({ activeOnly: true }),
    getAllTypeBalances(employee.id, [thisYear, thisYear + 1]),
    getOffDays(addDays(today, -60), `${thisYear + 1}-12-31`),
    listRequestFacts(employee.id),
  ]);
  const types = allTypes.filter((t) => typeAppliesTo(t, employee)).map(toRules);
  return {
    types,
    balances,
    holidays: [...holidays],
    facts,
    employee: { dateOfJoining: employee.dateOfJoining, gender: employee.gender, status: employee.status, employmentType: employee.employmentType },
    today,
  };
}
