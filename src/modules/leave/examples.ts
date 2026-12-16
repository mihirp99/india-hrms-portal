import type { LeaveTypeInput } from "./schema";

/**
 * EXAMPLE leave types, offered only through the optional "Add suggested example types" button (Admin / HR).
 * Nothing here is ever created automatically and nothing is seeded: the company's real policy replaces these
 * numbers. Types whose name or code already exists are skipped when the button is used.
 */
export const EXAMPLE_LEAVE_TYPES: readonly LeaveTypeInput[] = [
  { name: "Casual Leave", code: "CL", annualQuota: 12, isPaid: true, allowHalfDay: true, carryForwardLimit: 0, allowNegativeBalance: false, maxConsecutiveDays: 3, minNoticeDays: 0, requiresReasonAlways: true, attachmentRequiredAfterDays: null, countWeekendsAndHolidays: false, applicableGender: null, sortOrder: 10 },
  { name: "Sick Leave", code: "SL", annualQuota: 12, isPaid: true, allowHalfDay: true, carryForwardLimit: 0, allowNegativeBalance: false, maxConsecutiveDays: null, minNoticeDays: 0, requiresReasonAlways: true, attachmentRequiredAfterDays: 2, countWeekendsAndHolidays: false, applicableGender: null, sortOrder: 20 },
  { name: "Earned Leave", code: "EL", annualQuota: 15, isPaid: true, allowHalfDay: false, carryForwardLimit: 30, allowNegativeBalance: false, maxConsecutiveDays: null, minNoticeDays: 7, requiresReasonAlways: false, attachmentRequiredAfterDays: null, countWeekendsAndHolidays: false, applicableGender: null, sortOrder: 30 },
  { name: "Unpaid Leave", code: "LWP", annualQuota: 0, isPaid: false, allowHalfDay: true, carryForwardLimit: 0, allowNegativeBalance: true, maxConsecutiveDays: null, minNoticeDays: 0, requiresReasonAlways: true, attachmentRequiredAfterDays: null, countWeekendsAndHolidays: false, applicableGender: null, sortOrder: 40 },
  { name: "Comp-off", code: "CO", annualQuota: 0, isPaid: true, allowHalfDay: true, carryForwardLimit: 0, allowNegativeBalance: false, maxConsecutiveDays: null, minNoticeDays: 0, requiresReasonAlways: false, attachmentRequiredAfterDays: null, countWeekendsAndHolidays: false, applicableGender: null, sortOrder: 50 },
];
