# Leave management (`leave`), how it works

Owner: Mihir. Screens live under `/modules/leave`, logic in `src/modules/leave/`, tables in `prisma/schema/leave.prisma`.

The module implements the SolidCAM **Leave and Attendance Policy** (the document `2. Leave & Attendance Policy`), and stays data-driven: every leave
type is a row Admin or HR can edit, and the policy is loaded with one button. Where the policy is silent or ambiguous, the choice made is listed under
[Assumptions](#assumptions-to-confirm-with-hr) so HR can confirm or change it.

## What is built

| Screen | Who | What it does |
|---|---|---|
| `/modules/leave` (My leave) | every signed-in role | Balance cards per leave type, your requests with status chips, the **Apply for leave** dialog (plain-English rules of the chosen type, a live preview "this will use 2 days, balance after 8", the extra questions the type needs), cancel buttons, year selector |
| `/modules/leave/<id>` | the owner, HR, the reporting manager and the approvers of that request (everyone else gets a 404) | Request detail (event dates, relationship, proof declaration, HR exception for HR and the owner, and who applied), approval timeline, approve / reject for the current approver, ledger entries, cancel |
| `/modules/leave/calendar` | HR for everyone, reporting managers for their direct reports | Month grid (list on phones): who is away, holidays and weekly offs (Sundays and 2nd/4th Saturdays) shaded, approved leave solid, pending outlined |
| `/modules/leave/requests` | HR for everyone, reporting managers for their direct reports | Every request with filters (status, type, employee, dates) and pagination |
| `/modules/leave/balances` and `/balances/<employeeId>` | Admin, HR | Employee x leave type balance table, **Adjust** (mandatory reason), the full **ledger** per person, **Run monthly accrual**, "Run yearly grant for <year>", "Carry forward balances from <year-1>", and **Apply on behalf** (the dialog with the HR exception box) |
| `/modules/leave/types` | Admin, HR | Create, edit, deactivate leave types (delete only when unused); every type shows its rules in plain English; the button **Load SolidCAM policy leave types** |
| `/modules/holidays` | everyone reads, Admin and HR edit | Interim holiday calendar, see [HANDOFF_HOLIDAYS.md](HANDOFF_HOLIDAYS.md) |

## Nothing is created until Admin or HR presses the button

No migration or seed inserts a leave type. A new database shows "No leave types yet". Admin or HR presses **Load SolidCAM policy leave types** on the Leave types screen once:

- It creates the 13 types below. It is **idempotent**: a type whose code or name already exists is skipped and never changed, so HR's own edits are not overwritten, and pressing it twice changes nothing.
- It is audited (`leave.type.policy_loaded`) and refuses anyone who is not Admin or HR.
- The definitions are in `src/modules/leave/policy.ts` (`POLICY_LEAVE_TYPES`), commented with the policy line each number came from.
- This button replaces the earlier generic "Add suggested example types" button.

| Code | Type | Rule in one line |
|---|---|---|
| AL | Annual Leave | 15 a year, earned 1.25 at each month end; carry forward up to 5; never above 20; up to 5 days in advance; not in the notice period; half days |
| CL | Casual Leave | 8 on 1 January, lapses at year end; max 3 days in a row; never clubbed with other leave; medical-certificate declaration above 2 days; half days |
| MRG | Marriage Leave | 3 days, once in a career, invitation-card declaration; may be clubbed with AL |
| PAT | Paternity / Adoption Leave | Men: 3 days per child, 2 children at most, must start within 60 days of the event; may be clubbed with AL |
| MAT | Maternity Leave | Women: 182 days including weekly offs and holidays; start at most 56 days before the expected delivery date |
| MAT-ADO | Adoption / Commissioning Mother Leave | Women: 84 days including weekly offs and holidays |
| MAT-MSC | Miscarriage / MTP Leave | Women: 42 days including weekly offs and holidays |
| MAT-TUB | Tubectomy Leave | Women: 14 days including weekly offs and holidays |
| MAT-CRI | Critical Illness Leave (pregnancy related) | Women: 30 days, only after an approved maternity leave has ended |
| SPL | Special Leave | 1 full day a year on 1 January, no carry forward |
| BRV | Bereavement Leave | 3 full days per event; father, father-in-law, mother, mother-in-law, spouse or own child; can be applied for afterwards |
| LOP | Leave Without Pay (LOP) | No balance check |
| INT | Intern Leave | Interns only: 1.0 earned at each month end; carry forward without limit during the training period; half days |

## The model: three ways a type gives days

`LeaveType.accrualMode` decides how days appear. Everything else on the type (quotas, limits, required questions) is plain data.

| Mode | Example | Balance |
|---|---|---|
| `UPFRONT` | Casual Leave, Special Leave | The yearly quota is granted on 1 January (pro-rated for joiners, unless `proRataFirstYear` is off). Key `grant:<employee>:<type>:<year>` |
| `MONTHLY` | Annual Leave, Intern Leave | `accrualPerMonth` is added at the end of each month. Key `accrual:<employee>:<type>:<yyyy-mm>` |
| `EVENT` | Marriage, paternity, maternity family, bereavement | **No balance and no ledger rows.** The type has `entitlementDaysPerEvent`; the engine sums what was requested for the same event and refuses more |

Fields of a leave type (all editable on the Leave types screen): `annualQuota`, `accrualMode`, `accrualPerMonth`, `maxAccumulation`,
`carryForwardLimit`, `advanceDaysAllowed`, `allowClubbing`, `maxConsecutiveDays` (the "max days per request"), `lifetimeLimitCount`,
`applicableGender`, `applicableEmploymentTypes`, `allowBackdated`, `requiredFields` (event date, expected delivery date, relationship, proof
declaration), `entitlementDaysPerEvent`, `validWithinDaysOfEvent`, `earliestStartDaysBeforeEvent`, `proofNote`, `attachmentRequiredAfterDays`,
`blockedDuringNotice`, `prerequisiteTypeCode`, `proRataFirstYear`, plus the older flags (half days, paid, negative balance, notice, reason,
count weekly offs and holidays).

## Calendar rules

- Business days are Monday to Friday plus the **1st, 3rd and 5th Saturday**. **Weekly offs are every Sunday and the 2nd and 4th Saturday.** One pure
  function, `isWeeklyOff(date)` in `src/modules/leave/rules.ts`, owns this (tested in `leave.test.ts` and `policy.test.ts`). The Saturday number is
  the day of the month divided by 7, rounded up.
- The **leave year is the calendar year**.
- The **attendance cycle (25th to 24th)** is recorded as the constant `ATTENDANCE_CYCLE` and is not used by Leave. The attendance module uses it for rotational deficit settlement (see [ATTENDANCE.md](ATTENDANCE.md)).
- Holidays and weekly offs are not leave days, unless the type counts them (the maternity family does).

## Annual Leave: monthly accrual

- **15 days a year, accrued at 1.25 days at the end of every month** (not upfront). The policy supersedes the earlier "everything upfront" wish.
- A month counts as complete once its last day has come (`today >= last day`). The December accrual therefore appears on 31 December.
- **Joiners:** nothing before the joining month. In the joining month: the full 1.25 if joined **on or before the 15th**, otherwise half (0.625). (Assumption, see below.) Nothing after the last working day.
- **Maximum balance 20.** Accrual stops (the row is written as 0 or a smaller number, never skipped silently) when the balance would pass 20.
- **Carry forward** up to 5 unused days into the next year, and never so many that carry-forward plus the new year's balance passes 20.
- **Idempotent and lazy.** Nothing runs by itself in the background. Whenever an employee's balance is viewed or leave is applied for, every missing completed month
  of this year is written (and last year's, if the employee already has accruals from last year). Admin/HR can also press **Run monthly accrual** to do everybody. Both
  write the same ledger rows with the same key, so a month can never be accrued twice and a missed month is caught up the next time.
- **Advance:** "advance request (max 5 days)" is read as: the balance may go up to **5 days below zero**. A request that would take it lower is refused with the numbers.
- **Notice period:** not allowed while the employee is `ON_NOTICE`, unless HR applies on behalf with an exception.
- Half days are allowed.

## Casual Leave

8 days on 1 January (pro-rated for joiners, rounded to the half day), lapses at year end (carry-forward limit 0). At most **3 days in a row**: separate adjacent
requests are added together. **Cannot be clubbed with any other leave** (see below). If it is used as sick leave for **more than 2 days** the employee must tick a
declaration that they hold a medical certificate (HR verifies it; the portal cannot store documents yet). Half days allowed. Interns cannot take it.

### What "clubbed" means (exactly)

Two leaves are clubbed when they share a day (the morning of one and the afternoon of the other on the same date count), or when the only days between them
are weekly offs or holidays. So Casual Leave on Monday after Annual Leave on the previous Thursday is clubbed if Friday is a holiday and the weekend is Sat-Sun off,
but **not** if Friday is a working day, and the 1st, 3rd and 5th Saturdays separate leave because they are working days. The rule also stops Annual Leave being
requested right next to an existing Casual Leave. It is `isAdjacentLeave` in `rules.ts` with unit tests for each of these shapes.

## Event leave (marriage, paternity, maternity family, bereavement)

- **Marriage:** 3 days, **once in a lifetime**, needs the invitation-card declaration, may be clubbed with Annual Leave.
- **Paternity / Adoption (men):** 3 days per event, **at most 2 times in a career** (counted as distinct events: the same child's request can be split but is still one event),
  asks for the **event date** (birth or adoption), and the leave must **start within 60 days** of it (and not before it). May be clubbed with Annual Leave.
- **Maternity family (women):** inclusive of holidays and weekly offs. Maternity 182 days, asks for the **expected delivery date** and cannot start more than 56 days
  (8 weeks) before it. Adoption / commissioning mother 84 days, miscarriage / MTP 42 days, tubectomy 14 days (each asks for the event date).
  **Critical illness** adds 30 days and is only allowed after an **approved maternity request for the same expected delivery date has ended**.
- **Bereavement:** 3 full days per event (each death is its own event), asks for the **relationship** (father / father-in-law, mother / mother-in-law, spouse, own child)
  and the date of the death, and may be applied for after it happened.
- The entitlement is **per event**. All pending and approved requests with the same event key (expected delivery date, else the event date) are summed, so a
  maternity leave cannot be requested twice for one delivery. Rejected and cancelled requests do not count.
- Event types never touch the ledger; they have no balance. Approving is just a status change.

> **TODO (Mihir / Employees owner):** declare the employee's relations (father, father-in-law, mother, mother-in-law, spouse, children) in the employee master or
> at onboarding when they join, so Bereavement Leave can later be checked against a real relation. Today the employee only picks the relationship while applying, and HR sees it.

## Special Leave, LOP, interns

- **Special Leave:** one full day a year, upfront on 1 January, no carry forward, no half day.
- **Leave without pay:** no balance check, may be taken any time.
- **Interns:** the employee's **employment type** decides what is offered. `applicableEmploymentTypes` limits a type to some employment types; Annual, Casual, Special and the event
  types are off for interns. **Intern Leave** is for interns only: 1.0 earned per month, carry forward without limit during training, half days allowed.

## Exceptions by HR (the Head-HR rule)

Policy exceptions are approved by Head-HR. In the portal, an Admin or HR user can **apply on behalf of another employee** (Balances > the employee > **Apply on behalf**) and tick **HR exception to the policy** with a **mandatory reason** (at least 5 characters). The reason is stored on the request,
shown on the request page, written to the audit log (id only; the text stays on the request) and the request still goes through the normal approval chain.

An exception can waive only the soft rules: backdating limits, minimum notice, the longest stretch, clubbing, the notice-period block, the event-date windows (60 days, 56 days)
and the lifetime limit. It **never** waives balance and advance limits, overlaps, entitlements per event, or the prerequisite for critical illness. Staff cannot make exceptions.

## Documented only (not built)

- **Extension of leave:** an extension must be requested within 3 days; just apply for the extra days as a new request (or ask HR to apply with an exception).
- **Not reporting for duty:** an employee who has not reported within 8 days of the leave expiring is treated as **absconded**. This is for HR and the attendance module; the portal does not mark anyone.
- **Exceptions in general** are approved by Head-HR; the portal records the exception and its reason, it does not enforce who approves it.

## Who can apply: the employee link

Applying needs a **linked employee record**: the person's portal login must be set under Employee master > Portal access.
Someone without one sees "Your login is not linked to an employee record" on the My leave page (and cannot apply) and is told to ask HR.

> On the live server at the time of writing, the real Admin (`mihir.daxesh@solidcam.com`) and the four `@hrms.test` accounts have **no employee records**.
> They cannot apply for leave until HR creates an employee (Employee master > Add employee) and links the login. This is intentional: the module never
> creates employees by itself.

## Other built-in rules

1. **Mid-year joiners are pro-rated** (upfront types): `quota x (days from joining to 31 Dec, inclusive) / days in the year`, rounded to the nearest half day. Not for types with `proRataFirstYear` off (Special Leave).
2. **Grants are lazy and idempotent**: written the first time a person opens My leave, applies or gets an approval; "Run yearly grant" does everybody. Key `grant:<employee>:<type>:<year>`.
3. **Half days**: a single day can be first or second half (0.5 day); in a range the first and/or last day may be a half. Types can disallow half days.
4. **Backdating**: types that allow it (Casual, Bereavement, LOP, Intern, event types without a window) up to 30 days; Annual, Marriage and Special must be applied for on or before the first day (HR can make an exception).
5. **Overlaps are refused**, counting half days.
6. **Leave over a year boundary** is split by year; each year's days are deducted from that year's balance. Days are kept to 3 decimals (quarter and eighth days are exact).
7. **Approvals**: reporting manager first, then HR (the same resolver the other request types use). The days are deducted when the **last** step approves.
8. **Pending leave reserves days**: available = balance - days waiting for approval.
9. **Cancelling**: the owner can cancel pending leave any time; approved leave until the start date, after which only HR or an Admin can (with a reason). Cancelling approved leave writes a REVERSAL.
10. **Negative balances** only for types that allow it (LOP), or within the advance days of Annual Leave.
11. **Carry-forward is a button**, not automatic: it moves each type's unused days up to its limit into the new year, honouring the maximum accumulation. Safe to run twice (`carry:<employee>:<type>:<year>`).
12. **No encashment** and no expiry job. `EXPIRE` is reserved in the ledger.

## The ledger

`leave_balance_entries` is append-only: rows are never updated or deleted by the app. A balance is the sum of the signed `days` of the rows for that employee, type and year.

| Kind | Sign | Written when |
|---|---|---|
| `GRANT` | + | yearly quota (full or pro-rated) of an upfront type |
| `ACCRUAL` | + | monthly accrual of a monthly type (the row may be 0 or smaller when the maximum accumulation cut it) |
| `CARRY_FORWARD` | + | carry-forward button |
| `ADJUSTMENT` | + or - | HR/Admin manual correction, reason mandatory |
| `DEBIT` | - | the last approval step approves (one row per year the leave touches) |
| `REVERSAL` | + | approved leave is cancelled (only what is still debited) |
| `EXPIRE` | - | reserved, unused |

Race protection: every write that changes a balance first locks the employee row (`SELECT ... FOR UPDATE`), re-reads the balance and only then writes. The debit, reversal, grant,
accrual and carry rows have unique idempotency keys, and the approvals engine only lets one decision win per step. Two approvers pressing Approve at the same moment, or two requests
that no longer both fit, cannot overdraw a balance: the second is refused with a plain message and the decision is rolled back.

## Audit and notifications

Audit actions: `leave.applied` (with the exception flag and who applied), `leave.cancelled`, `leave.type.created/updated/activated/deactivated/deleted`, `leave.type.policy_loaded`,
`leave.balance.adjusted`, `leave.grant.run`, `leave.accrual.run`, `leave.carry_forward.run`, `holiday.*`.
They hold ids, field names and day counts only, never reasons or comments. The approvals engine notifies the manager, then HR, and tells the employee about the decision.

## Setting it up (Admin / HR)

1. Employee master: every employee exists with a portal login, a reporting manager, the right **gender** (needed for paternity and maternity) and the right **employment type** (interns get Intern Leave only).
2. Holidays: add the company holidays for the year under Holidays.
3. Leave > Leave types: press **Load SolidCAM policy leave types** once, then edit anything that differs from your practice.
4. Leave > Balances: monthly accruals appear on their own as people open their page; press **Run monthly accrual** to write everybody's at once (for example on the 1st of each month). Press "Run yearly grant" once in January.
5. Each January: "Carry forward balances from <last year>".

## Assumptions to confirm with HR

The policy leaves these open. Each is one field or one constant, so it is easy to change.

1. **Joining month of Annual Leave / Intern Leave**: joined on or before the 15th gets the full month; after the 15th, half (`ACCRUAL_FULL_MONTH_UNTIL_DAY` in `rules.ts`).
2. **"Advance request (max 5 days)"** means the Annual Leave balance may go up to 5 days negative (`advanceDaysAllowed`), not that leave must be requested 5 days ahead.
3. **Annual Leave cannot be backdated**; Marriage and Special Leave cannot either. Casual, Bereavement, LOP and Intern Leave can be applied for up to 30 days after they started. HR can waive it.
4. **Marriage, paternity, bereavement and special leave count working days only** (holidays and weekly offs are free) and do not allow half days. Maternity family leave counts every calendar day.
5. **Critical illness leave** is 30 days, is tied to the same expected delivery date as an approved maternity request, and may start only after that maternity request has ended.
6. **Special Leave is not pro-rated** for joiners (one full day, `proRataFirstYear` off).
7. **Casual Leave "medical certificate"** is a declaration the employee ticks when using it as sick leave for more than 2 days; the portal does not store a file and HR verifies it.
8. **The event** for a request is the expected delivery date, else the event date. Marriage requests are each their own event, so "once in a lifetime" counts requests, not dates. A paternity request must start on or after the event date and no later than 60 days after it.
9. **Maternity** has no rule on the number of children (the policy PDF has none), no minimum service and no payment rules; only dates and days are enforced.
10. **Carry-forward stays a manual idempotent button** (Admin/HR), not a scheduled job. Monthly accrual is lazy plus a button, never a background job.
11. **Accrual starts with the current year.** Past years are accrued only if the employee already has accruals in that year (for example after an HR backfill with the button).
12. **HR exceptions** waive only the soft rules listed above, never balances or per-event entitlements, and need a reason of at least 5 characters.
13. **Notice period** is the Employee status `ON_NOTICE`; moving an employee to that status in Employee master turns the Annual Leave block on.
14. **LOP** can be taken by interns and anyone else, with no limit.
15. **Intern Leave** allows half days, and an intern's balance carries over without limit during training.
16. **The attendance cycle (25th to 24th)** is only a constant here. Leave stays on calendar months. Attendance settlement writes AL adjustments into this ledger.
17. **The Reporting Manager role** sees the leave of their active direct reports on the calendar and request list. Balances and the HR exception reason stay with HR.

## Policy questions still open

Probation rules; encashment of unused Annual Leave at exit; whether the second-level approval (HR) should always be required for event leave; whether Casual Leave used for illness should need a stored certificate;
and the Head-HR approval flow for exceptions (today HR/Admin applies and the normal chain approves).
