# Leave management (`leave`), how it works

Owner: Mihir. Screens live under `/modules/leave`, logic in `src/modules/leave/`, tables in `prisma/schema/leave.prisma`.

## What is built

| Screen | Who | What it does |
|---|---|---|
| `/modules/leave` (My leave) | every signed-in role | Balance cards per leave type (granted, used, waiting for approval, available), your requests with status chips, **Apply for leave** dialog with a live preview ("this will use 2 days, balance after 8"), cancel buttons, year selector |
| `/modules/leave/<id>` | the owner, Admin, HR and the approvers of that request (everyone else gets a 404) | Request detail, approval timeline (same component as Approvals), approve / reject buttons for the current approver, ledger entries of this leave, cancel |
| `/modules/leave/calendar` | Admin, HR | Month grid (list on phones): who is away, holidays and weekly offs shaded, approved leave solid, pending outlined |
| `/modules/leave/requests` | Admin, HR | Every request with filters (status, type, employee, dates) and pagination |
| `/modules/leave/balances` and `/balances/<employeeId>` | Admin, HR | Employee x leave type balance table, **Adjust** (mandatory reason), full **ledger** per person, "Run yearly grant for <year>" and "Carry forward balances from <year-1>" buttons |
| `/modules/leave/types` | Admin, HR | Create, edit, deactivate leave types (delete only when unused), optional "Add suggested example types" button |
| `/modules/holidays` | everyone reads, Admin and HR edit | Interim holiday calendar, see [HANDOFF_HOLIDAYS.md](HANDOFF_HOLIDAYS.md) |

## Nothing is pre-loaded

**Leave types are data.** The code ships no hard-coded types and no migration or seed inserts any. A new database shows
"No leave types yet" until Admin or HR creates them under Leave > Leave types. The docs use this example set only as an illustration:

| Example | Yearly quota | Notes |
|---|---|---|
| Casual leave (CL) | 12 | |
| Sick leave (SL) | 12 | document needed after 2 days |
| Earned leave (EL) | 15 | carry forward up to 30 days, 7 days notice |
| Leave without pay (LWP) | 0 | unpaid, may go below zero |
| Comp-off (CO) | 0 | HR adds days manually (Adjust) when they are earned |

The button **Add suggested example types** creates exactly these five (skipping any whose name or code already exists). It never runs by itself:
only a person pressing it, and it is audited. Edit them afterwards to match your policy.

## Who can apply: the employee link

Applying needs a **linked employee record**: the person's portal login must be set under Employee master > Portal access.
Someone without one sees "Your login is not linked to an employee record" on the My leave page (and cannot apply) and is told to ask HR.

> On the live server at the time of writing, the real Admin (`mihir.daxesh@solidcam.com`) and the four `@hrms.test` accounts have **no employee records**.
> They cannot apply for leave until HR creates an employee (Employee master > Add employee) and links the login. This is intentional: the module never
> creates employees by itself.

## Policy decisions that are built in

These were decided with Mihir. They are code constants or documented rules, and easy to change later (see the end of this file).

1. **Balances are given upfront.** The whole yearly quota is granted at the start of the leave year, not earned month by month.
2. **The leave year is the calendar year** (1 January to 31 December).
3. **Mid-year joiners are pro-rated.** `quota x (days from the joining date to 31 Dec, inclusive) / days in the year`, rounded to the nearest half day.
   Someone who joined on 1 July gets 184/365 of the quota (12 days becomes 6). Joined on or before 1 January: the full quota. Nothing is granted for years before joining or after leaving.
4. **Grants are lazy and idempotent.** A person's grant for a year is written the first time they open My leave, apply, or get an approval (`ensureYearlyGrant`).
   Admin/HR can also press "Run yearly grant" to do everybody at once. The ledger row has a unique key `grant:<employee>:<type>:<year>`, so running it twice never grants twice.
5. **Weekly offs are Saturday and Sunday.** `WEEKLY_OFF_DAYS` in `src/modules/leave/rules.ts`. Vaibhav's Settings module is meant to own this later; Leave reads it only through `src/modules/leave/calendar.ts`.
6. **Holidays and weekly offs are not leave days** unless the leave type says "Count weekly offs and holidays inside the leave". Optional (restricted) holidays are shown but are not days off.
7. **Half days**: a single day can be first or second half (0.5 day); in a range the first and/or last day may be a half. Types can disallow half days.
8. **Notice**: each type has "notice needed (days)". Backdating is allowed up to 30 days; older leave needs HR.
9. **Limits**: each type can cap the longest stretch (days), require a reason, and warn that a document may be needed after N days (documents cannot be uploaded in the portal yet).
10. **Gender-specific types** (for example maternity) show only to people whose employee record has that gender.
11. **Overlaps are refused**, counting half days (a morning and an afternoon leave on the same date can coexist).
12. **Leave over a year boundary** is split by year; each year's days are deducted from that year's balance.
13. **Approvals**: reporting manager first, then HR (the same resolver the other request types use; if there is no manager with a login it goes to HR; if the only HR person applies it goes to the Admins). The days are deducted when the **last** step approves.
14. **Pending leave reserves days.** The number shown as available is `balance - days waiting for approval`, so a person cannot request more than they have by sending several requests.
15. **Cancelling**: the owner can cancel pending leave any time (the approval is cancelled too); approved leave can be cancelled by the owner **until the start date**, after which only HR or an Admin can (with a reason). Cancelling approved leave writes a REVERSAL and the days return. HR/Admin cancelling someone else's leave must give a reason the employee sees.
16. **Negative balances** only for types that allow it (for example unpaid leave).
17. **Carry-forward** is a button, not automatic: "Carry forward balances from <year-1>" moves each type's unused days up to its limit into the new year. Safe to run twice (unique key `carry:<employee>:<type>:<year>`). Types with limit 0 lapse.
18. **No encashment** and no expiry job yet. The ledger has an `EXPIRE` kind reserved for later.

## The ledger

`leave_balance_entries` is append-only: rows are never updated or deleted by the app. A balance is the sum of the signed `days` of the rows for that employee, type and year.

| Kind | Sign | Written when |
|---|---|---|
| `GRANT` | + | yearly quota (full or pro-rated) |
| `CARRY_FORWARD` | + | carry-forward button |
| `ADJUSTMENT` | + or - | HR/Admin manual correction, reason mandatory |
| `DEBIT` | - | the last approval step approves (one row per year the leave touches) |
| `REVERSAL` | + | approved leave is cancelled (only what is still debited) |
| `EXPIRE` | - | reserved, unused |

Race protection: every write that changes a balance first locks the employee row (`SELECT ... FOR UPDATE`), re-reads the balance and only then writes. The debit and reversal rows
have unique idempotency keys (`debit:<request>:<year>`, `reversal:<request>:<year>`), and the approvals engine only lets one decision win per step. So two approvers pressing Approve
at the same moment, or two requests that no longer both fit, cannot overdraw a balance: the second is refused with a plain message ("Not enough Casual leave left ...") and the decision is rolled back.

## Audit and notifications

Audit actions: `leave.applied`, `leave.cancelled`, `leave.type.created/updated/activated/deactivated/deleted`, `leave.balance.adjusted`, `leave.grant.run`, `leave.carry_forward.run`, `leave.types.examples_added`, `holiday.*`.
They hold ids, field names and day counts only, never reasons or comments. The approvals engine notifies the manager, then HR, and tells the employee about the decision (portal and email).

## Setting it up (Admin / HR)

1. Employee master: make sure every employee exists and has a portal login linked, and a reporting manager.
2. Holidays: add the company holidays for the year under Holidays.
3. Leave > Leave types: add your types (or press "Add suggested example types" and edit them).
4. Leave > Balances: press "Run yearly grant for <year>" once, or let it happen automatically as people open the page.
5. Each January, after the year turned: "Carry forward balances from <last year>" if your policy carries days over.

## Policy questions to settle (change the rules to match)

Leave types and quotas; eligibility and probation rules; carry-forward limits, expiry and encashment; whether weekends or holidays inside a long leave count
(the "sandwich rule", a per-type switch today); half-day rules; notice periods; the longest stretch per type; comp-off earning and expiry; maternity, paternity and other statutory leave;
whether sick leave needs a document after N days (the portal can only warn today); optional holidays; and whether the second-level approval (HR) should always be required.
