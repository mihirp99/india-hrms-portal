import type { Prisma, PrismaClient } from "@/generated/prisma/client";
import { HandlerRefusal } from "@/modules/approvals/handlers";
import {
  accrualKey,
  carryForwardDays,
  carryKey,
  completedMonths,
  dbDateToIso,
  debitKey,
  formatDays,
  grantKey,
  grantYearProblem,
  monthKey,
  planAccruals,
  planReversals,
  proRataQuota,
  reversalKey,
  roundDays,
  yearOf,
  type EmploymentTypeValue,
  type EntryKind,
  type GenderValue,
} from "./rules";

/**
 * The leave LEDGER (database access without `server-only`, so the approval handler and the service can share it).
 *
 * Rules that make the numbers trustworthy:
 *  - the ledger is append-only: nothing in the app updates or deletes a row; a correction is a new row;
 *  - automatic rows carry a unique idempotency key, so running the same job or approving the same request twice
 *    can never write a row twice (the database refuses the second one);
 *  - everything that reads a balance and then writes (approving, cancelling) first locks the employee row, so two
 *    requests cannot spend the same days at the same time.
 */

export type LedgerClient = Prisma.TransactionClient | PrismaClient;

export interface GrantEmployee {
  id: string;
  dateOfJoining: Date;
  dateOfLeaving: Date | null;
  gender: GenderValue | null;
  status: "ACTIVE" | "ON_NOTICE" | "EXITED";
  employmentType: EmploymentTypeValue;
}

/** Does this leave type apply to this employee (gender and employment type)? */
export function typeAppliesTo(type: { applicableGender: GenderValue | null; applicableEmploymentTypes: readonly EmploymentTypeValue[] }, employee: Pick<GrantEmployee, "gender" | "employmentType">): boolean {
  if (type.applicableGender && type.applicableGender !== employee.gender) return false;
  return type.applicableEmploymentTypes.length === 0 || type.applicableEmploymentTypes.includes(employee.employmentType);
}

/** Serialises everything that changes this employee's leave balances. Use inside a transaction. */
export async function lockEmployee(tx: Prisma.TransactionClient, employeeId: string): Promise<void> {
  await tx.$queryRaw`SELECT id::text FROM employees WHERE id = ${employeeId}::uuid FOR UPDATE`;
}

export async function balanceOf(client: LedgerClient, employeeId: string, leaveTypeId: string, year: number): Promise<number> {
  const sum = await client.leaveBalanceEntry.aggregate({ where: { employeeId, leaveTypeId, year }, _sum: { days: true } });
  return roundDays(Number(sum._sum.days ?? 0));
}

/** employee -> type -> balance, for one leave year. */
export async function balancesForYear(client: LedgerClient, year: number, where: { employeeIds?: string[]; leaveTypeIds?: string[] } = {}): Promise<Map<string, number>> {
  const rows = await client.leaveBalanceEntry.groupBy({
    by: ["employeeId", "leaveTypeId"],
    where: { year, ...(where.employeeIds ? { employeeId: { in: where.employeeIds } } : {}), ...(where.leaveTypeIds ? { leaveTypeId: { in: where.leaveTypeIds } } : {}) },
    _sum: { days: true },
  });
  return new Map(rows.map((r) => [`${r.employeeId}:${r.leaveTypeId}`, roundDays(Number(r._sum.days ?? 0))]));
}

export interface GrantResult {
  /** Rows written now. */
  created: number;
  /** Types that already had their grant for the year. */
  existing: number;
  /** Nothing to grant: the employee is not eligible for the year, or the type has no quota. */
  skipped: number;
}

/**
 * Gives an employee the whole yearly quota of every active, applicable UPFRONT leave type (monthly and event types are not granted), once. Idempotent: the unique key
 * `grant:<employee>:<type>:<year>` means a second call writes nothing. Someone who joined during the year gets a
 * pro-rated quota (see proRataQuota in rules.ts). Types without a quota, and years before the employee joined or
 * after they left, are skipped.
 */
export async function ensureYearlyGrant(client: LedgerClient, employee: GrantEmployee, year: number, today: string, actorId: string | null): Promise<GrantResult> {
  const problem = grantYearProblem({
    year,
    today,
    dateOfJoining: dbDateToIso(employee.dateOfJoining),
    dateOfLeaving: employee.dateOfLeaving ? dbDateToIso(employee.dateOfLeaving) : null,
    exited: employee.status === "EXITED",
  });
  if (problem) return { created: 0, existing: 0, skipped: 1 };

  const allTypes = await client.leaveType.findMany({
    where: { isActive: true, accrualMode: "UPFRONT", annualQuota: { gt: 0 } },
    select: { id: true, name: true, annualQuota: true, proRataFirstYear: true, applicableGender: true, applicableEmploymentTypes: true },
  });
  const types = allTypes.filter((t) => typeAppliesTo({ applicableGender: t.applicableGender, applicableEmploymentTypes: t.applicableEmploymentTypes }, employee));
  const joined = dbDateToIso(employee.dateOfJoining);
  const wanted = types
    .map((t) => ({ type: t, days: proRataQuota(Number(t.annualQuota), joined, year, t.proRataFirstYear), key: grantKey(employee.id, t.id, year) }))
    .filter((g) => g.days > 0);
  if (wanted.length === 0) return { created: 0, existing: 0, skipped: types.length };

  const existing = await client.leaveBalanceEntry.findMany({ where: { idempotencyKey: { in: wanted.map((g) => g.key) } }, select: { idempotencyKey: true } });
  const have = new Set(existing.map((e) => e.idempotencyKey));
  const todo = wanted.filter((g) => !have.has(g.key));
  if (todo.length > 0) {
    const result = await client.leaveBalanceEntry.createMany({
      data: todo.map((g) => ({
        employeeId: employee.id,
        leaveTypeId: g.type.id,
        year,
        kind: "GRANT" as EntryKind,
        days: g.days,
        note: yearStart(employee, year) ? `Yearly grant for ${year}` : `Yearly grant for ${year}, pro-rated from the joining date`,
        idempotencyKey: g.key,
        createdById: actorId,
      })),
      skipDuplicates: true,
    });
    return { created: result.count, existing: wanted.length - result.count, skipped: types.length - wanted.length };
  }
  return { created: 0, existing: wanted.length, skipped: types.length - wanted.length };
}

function yearStart(employee: GrantEmployee, year: number): boolean {
  return employee.dateOfJoining.getUTCFullYear() < year || (employee.dateOfJoining.getUTCFullYear() === year && employee.dateOfJoining.getUTCMonth() === 0 && employee.dateOfJoining.getUTCDate() === 1);
}

export interface AccrualResult {
  /** Accrual rows written now. */
  created: number;
  /** Of those, how many were cut short (or zeroed) by the maximum accumulation. */
  capped: number;
}

/**
 * Writes the monthly accruals (Annual Leave 1.25, Intern Leave 1.0 ...) that are due for one employee: every COMPLETE
 * month (a month is complete once its last day has come) from the start of this year (or last year as well, when the
 * employee already has accruals from last year, so December is not missed in January) up to `today`.
 * Idempotent: the unique key `accrual:<employee>:<type>:<yyyy-mm>` means a month is never written twice, and a month
 * that was capped stays capped. The running balance respects each type's maximum accumulation. Call it inside a
 * transaction that holds lockEmployee() when other writers might run at the same time.
 */
export async function ensureMonthlyAccruals(client: LedgerClient, employee: GrantEmployee, today: string, actorId: string | null, opts: { fromYear?: number } = {}): Promise<AccrualResult> {
  const result: AccrualResult = { created: 0, capped: 0 };
  if (employee.status === "EXITED") return result;
  const allTypes = await client.leaveType.findMany({
    where: { isActive: true, accrualMode: "MONTHLY", accrualPerMonth: { gt: 0 } },
    select: { id: true, name: true, accrualPerMonth: true, maxAccumulation: true, applicableGender: true, applicableEmploymentTypes: true },
  });
  const types = allTypes.filter((t) => typeAppliesTo({ applicableGender: t.applicableGender, applicableEmploymentTypes: t.applicableEmploymentTypes }, employee));
  if (types.length === 0) return result;
  const thisYear = yearOf(today);
  const joined = dbDateToIso(employee.dateOfJoining);
  const leaving = employee.dateOfLeaving ? dbDateToIso(employee.dateOfLeaving) : null;

  for (const type of types) {
    const rows = await client.leaveBalanceEntry.findMany({ where: { employeeId: employee.id, leaveTypeId: type.id, kind: "ACCRUAL" }, select: { year: true, idempotencyKey: true } });
    const prefix = `accrual:${employee.id}:${type.id}:`;
    const posted = new Set(rows.map((r) => r.idempotencyKey?.slice(prefix.length)).filter((k): k is string => !!k));
    const startYear = Math.max(opts.fromYear ?? (rows.some((r) => r.year === thisYear - 1) ? thisYear - 1 : thisYear), yearOf(joined));
    const months = completedMonths(today, { year: startYear, month: 1 });
    if (months.length === 0) continue;
    const balanceByYear: Record<number, number> = {};
    for (let y = startYear; y <= thisYear; y++) balanceByYear[y] = await balanceOf(client, employee.id, type.id, y);
    const plan = planAccruals({
      perMonth: Number(type.accrualPerMonth),
      maxAccumulation: type.maxAccumulation === null ? null : Number(type.maxAccumulation),
      dateOfJoining: joined,
      dateOfLeaving: leaving,
      months,
      balanceByYear,
      posted,
    });
    if (plan.length === 0) continue;
    const created = await client.leaveBalanceEntry.createMany({
      data: plan.map((p) => ({
        employeeId: employee.id,
        leaveTypeId: type.id,
        year: p.year,
        kind: "ACCRUAL" as EntryKind,
        days: p.days,
        note: p.capped
          ? `Accrual for ${monthKey(p.year, p.month)}: ${formatDays(p.full)} cut to ${formatDays(p.days)} by the maximum balance`
          : `Accrual for ${monthKey(p.year, p.month)}${p.full !== Number(type.accrualPerMonth) ? " (part month, joined during the month)" : ""}`,
        idempotencyKey: accrualKey(employee.id, type.id, p.year, p.month),
        createdById: actorId,
      })),
      skipDuplicates: true,
    });
    result.created += created.count;
    result.capped += plan.filter((p) => p.capped).length;
  }
  return result;
}

export interface CarryForwardResult {
  created: number;
  alreadyDone: number;
  nothingToCarry: number;
}

/**
 * Moves each type's unused balance (up to its carry-forward limit, and never so much that carry-forward plus what the
 * new year already holds exceeds the type's maximum accumulation) from `fromYear` into `fromYear + 1`. Idempotent per
 * employee, type and year. Event types have no balance and are skipped. Monthly accruals due up to `today` are written
 * first, so the December accrual is in the balance that is carried.
 */
export async function carryForwardYear(client: LedgerClient, fromYear: number, actorId: string | null, today: string): Promise<CarryForwardResult> {
  const toYear = fromYear + 1;
  const types = await client.leaveType.findMany({
    where: { isActive: true, carryForwardLimit: { gt: 0 }, accrualMode: { not: "EVENT" } },
    select: { id: true, name: true, carryForwardLimit: true, maxAccumulation: true, applicableGender: true, applicableEmploymentTypes: true },
  });
  const result: CarryForwardResult = { created: 0, alreadyDone: 0, nothingToCarry: 0 };
  if (types.length === 0) return result;
  const employees = await client.employee.findMany({
    where: { status: { not: "EXITED" }, dateOfJoining: { lt: new Date(`${toYear}-01-01T00:00:00Z`) } },
    select: { id: true, dateOfJoining: true, dateOfLeaving: true, gender: true, status: true, employmentType: true },
  });
  if (employees.length === 0) return result;
  for (const employee of employees) await ensureMonthlyAccruals(client, employee, today, actorId, { fromYear });
  const [balances, newYear] = await Promise.all([balancesForYear(client, fromYear, { leaveTypeIds: types.map((t) => t.id) }), balancesForYear(client, toYear, { leaveTypeIds: types.map((t) => t.id) })]);
  const rows: Prisma.LeaveBalanceEntryCreateManyInput[] = [];
  for (const employee of employees) {
    for (const type of types) {
      if (!typeAppliesTo({ applicableGender: type.applicableGender, applicableEmploymentTypes: type.applicableEmploymentTypes }, employee)) continue;
      const amount = carryForwardDays(balances.get(`${employee.id}:${type.id}`) ?? 0, Number(type.carryForwardLimit), type.maxAccumulation === null ? null : Number(type.maxAccumulation), newYear.get(`${employee.id}:${type.id}`) ?? 0);
      if (amount <= 0) {
        result.nothingToCarry++;
        continue;
      }
      rows.push({
        employeeId: employee.id,
        leaveTypeId: type.id,
        year: toYear,
        kind: "CARRY_FORWARD",
        days: amount,
        note: `Carried forward from ${fromYear} (limit ${formatDays(Number(type.carryForwardLimit))}${type.maxAccumulation === null ? "" : `, balance never above ${formatDays(Number(type.maxAccumulation))}`})`,
        idempotencyKey: carryKey(employee.id, type.id, toYear),
        createdById: actorId,
      });
    }
  }
  if (rows.length > 0) {
    const created = await client.leaveBalanceEntry.createMany({ data: rows, skipDuplicates: true });
    result.created = created.count;
    result.alreadyDone = rows.length - created.count;
  }
  return result;
}

interface DebitableRequest {
  id: string;
  employeeId: string;
  leaveTypeId: string;
  daysByYear: unknown;
}

/** Reads {"2026": 2, "2027": 1.5} defensively. */
export function parseDaysByYear(value: unknown): Array<{ year: number; days: number }> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>)
    .map(([year, days]) => ({ year: Number.parseInt(year, 10), days: typeof days === "number" ? days : Number.NaN }))
    .filter((e) => Number.isInteger(e.year) && Number.isFinite(e.days) && e.days > 0)
    .sort((a, b) => a.year - b.year);
}

/**
 * Writes the DEBIT rows of an approved request, inside the approval's transaction. It re-checks the balance after
 * locking the employee, so two approvals racing for the same days cannot both succeed. Throws HandlerRefusal (which
 * rolls the decision back and shows the message to the approver) when the days are no longer available.
 */
export async function debitRequest(tx: Prisma.TransactionClient, request: DebitableRequest, type: { name: string; allowNegativeBalance: boolean; accrualMode?: "UPFRONT" | "MONTHLY" | "EVENT"; advanceDaysAllowed?: number | { toString(): string } }, actorId: string, today: string): Promise<void> {
  // Event leave (marriage, maternity, bereavement ...) has no balance: the entitlement is checked when the request is made.
  if (type.accrualMode === "EVENT") return;
  await lockEmployee(tx, request.employeeId);
  const employee = await tx.employee.findUniqueOrThrow({ where: { id: request.employeeId }, select: { id: true, dateOfJoining: true, dateOfLeaving: true, gender: true, status: true, employmentType: true } });
  const parts = parseDaysByYear(request.daysByYear);
  if (parts.length === 0) throw new HandlerRefusal("This leave request has no days to deduct. Please ask the employee to apply again.");
  for (const part of parts) {
    await ensureYearlyGrant(tx, employee, part.year, today, actorId);
    await ensureMonthlyAccruals(tx, employee, today, actorId);
    const balance = await balanceOf(tx, request.employeeId, request.leaveTypeId, part.year);
    const advance = Number(type.advanceDaysAllowed ?? 0);
    if (!type.allowNegativeBalance && roundDays(balance - part.days) < -advance - 1e-9) {
      throw new HandlerRefusal(
        `Not enough ${type.name} left for ${part.year}: ${formatDays(balance)} available, ${formatDays(part.days)} needed. Another request was probably approved first. Reject this one, or ask HR to adjust the balance.`,
      );
    }
  }
  await tx.leaveBalanceEntry.createMany({
    data: parts.map((p) => ({
      employeeId: request.employeeId,
      leaveTypeId: request.leaveTypeId,
      year: p.year,
      kind: "DEBIT" as EntryKind,
      days: -p.days,
      leaveRequestId: request.id,
      note: "Leave approved",
      idempotencyKey: debitKey(request.id, p.year),
      createdById: actorId,
    })),
  });
}

/** Returns the days of a cancelled request. Writes one REVERSAL row per year (only what is still debited). */
export async function reverseRequest(tx: Prisma.TransactionClient, requestId: string, actorId: string, note: string): Promise<number> {
  const entries = await tx.leaveBalanceEntry.findMany({ where: { leaveRequestId: requestId }, select: { kind: true, year: true, days: true, employeeId: true, leaveTypeId: true } });
  const plan = planReversals(entries.map((e) => ({ kind: e.kind, year: e.year, days: Number(e.days) })));
  if (plan.length === 0 || entries.length === 0) return 0;
  const { employeeId, leaveTypeId } = entries[0];
  const created = await tx.leaveBalanceEntry.createMany({
    data: plan.map((p) => ({ employeeId, leaveTypeId, year: p.year, kind: "REVERSAL" as EntryKind, days: p.days, leaveRequestId: requestId, note, idempotencyKey: reversalKey(requestId, p.year), createdById: actorId })),
    skipDuplicates: true,
  });
  return created.count;
}
