# Attendance regularisation

Module key: `regularisation`. Owner: Mihir. Approvals: reporting manager, then HR (`resolveApprovers("regularisation", …)`).

## What it does

When someone forgot to punch or punched at the wrong time, they request a **correction** for one IST calendar day. The request lists the punches to **add** (check in / out / break) with wall-clock times in India Standard Time and a short reason. After approval, those punches are written with `source: REGULARISATION` and the attendance day totals/status are refreshed the same way as a normal punch.

Admin/HR may still use the direct `punchForEmployee` action for urgent corrections; regularisation is the self-service path with an audit trail through Approvals.

## Screens

| Path | Who | Purpose |
|---|---|---|
| `/modules/regularisation` | every signed-in role with a linked employee | My requests + **Request correction** |
| `/modules/regularisation/<id>` | owner, Admin, HR, and current approvers | Detail, cancel (while pending), approve/reject |
| `/modules/regularisation/requests` | Admin, HR | All requests with status filter |

A login with no linked employee can open the module but cannot raise a request for themselves. HR/Admin can still raise one on behalf of an employee.

## Rules

- Needs a linked employee (same as Attendance / Leave).
- Day cannot be in the future. Staff may only go back **30 days**; Admin/HR may go further.
- At most one **pending** request per employee per day.
- 1–8 punches, in time order, all on that IST day. Sequence must be valid against punches already on the day (`validatePunchTransition`).
- Cancel only while **PENDING** (owner, or HR/Admin via Approvals cancel with `allowRoles: ["HR"]`).
- Approved requests are not reversed automatically; a further regularisation or Admin punch can add more punches if needed.

## Assumptions

1. Regularisation **adds** punches; it does not delete or edit existing SELF punches. To replace a wrong check-in time, raise a request that completes the day correctly going forward, or ask HR to use Admin punch / a follow-up process.
2. Times are interpreted as Asia/Kolkata (fixed UTC+5:30), never the browser time zone.
3. Approvers are the same chain as leave: reporting manager (when they have an active portal login), then HR.

## Data

Table `regularisation_requests`. See [DATABASE.md](DATABASE.md). Punch source enum already includes `REGULARISATION` from the attendance migration.
