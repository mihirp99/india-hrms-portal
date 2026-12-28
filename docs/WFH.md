# Work from home (`wfh`)

Owner: Vaibhav. Screens live under `/modules/wfh`. Logic is in `src/modules/wfh/`. The table is `wfh_requests` in `prisma/schema/wfh.prisma`.

Everyone may open the module. A request needs a linked employee record. HR also sees every request and can request on behalf of an employee who has a portal login. Reporting managers see their direct reports' requests.

## What is built

| Screen | Who | What it does |
|---|---|---|
| `/modules/wfh` | every signed-in role | Own requests, status chips, request dialog, cancel |
| `/modules/wfh/<id>` | the owner, HR, the reporting manager and the approvers of that request (everyone else gets a 404) | Details, approval timeline, approve / reject for the current approver, cancel |
| `/modules/wfh/requests` | HR for everyone, reporting managers for their direct reports | Every request with status, employee search and date filters |

Approval uses the shared engine with type key `wfh`. The Employee master already routes that type to the reporting manager, then HR. The handler is registered in `src/modules/approvals/register.ts`.

## Rules

- Full working days only. Weekly offs (Sundays and the 2nd and 4th Saturdays, via `isWeeklyOff`) and non-optional company holidays are not counted.
- A range must include at least one working day.
- One request covers at most 31 calendar days.
- The start date must be today or later (India time). Requests can go up to 31 December of next year.
- A reason is required.
- A request cannot overlap the same employee's pending or approved work from home, or pending or approved leave, on a counted working day.
- Employees who have left cannot request. Dates cannot fall before joining or after the last working day.
- There is no monthly or yearly quota.
- Cancel: the owner, or HR / Admin, may cancel a pending request. Approved work from home that has not started may be cancelled by the owner or by HR / Admin. Once it has started, only HR / Admin may cancel it, with a reason the employee sees.
- Approving re-checks overlaps and refuses a request whose last day is already past.

## Assumptions to confirm

The repository has no written work-from-home policy. These choices were made so the module can ship, and HR can confirm or change them:

1. Date ranges, not one day per request.
2. Full days only (no half-day work from home).
3. No quota.
4. No backdated requests.
5. Attendance is unchanged: approved work from home is recorded here, and the employee can still check in. Changing punch rules belongs to the attendance module.

## Notifications and audit

The approvals engine notifies approvers and the requester. This module also notifies an employee when HR requests on their behalf (`wfh.applied_for_you`) and when someone else cancels approved work from home (`wfh.cancelled`).

Audit actions: `wfh.applied`, `wfh.cancelled`. Detail holds ids, dates and day counts, never extra personal data.
