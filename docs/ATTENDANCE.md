# Attendance (`attendance`), how it works

Owner: Mihir. Screens live under `/modules/attendance`, logic in `src/modules/attendance/`, tables in `prisma/schema/attendance.prisma`.

Implements the attendance parts of the SolidCAM **Leave and Attendance Policy**: server-time punches in IST, weekly offs shared with Leave, holidays, and approved leave as a day status. Office hours are fixed, so cycle settlement is not used.

Regularisation (correcting a wrong punch through approvals) is a **separate module** and is not built yet. When it ships, it will insert punches with source `REGULARISATION`.

## What is built

| Screen | Who | What it does |
|---|---|---|
| `/modules/attendance` (Today) | every signed-in role with a linked employee | Check in / out, start and end break. Status, worked time and today's punch list use the **server clock** (Asia/Kolkata). |
| `/modules/attendance/history` | every signed-in role with a linked employee | Day-by-day view for the **current attendance cycle** (25th–24th). With `?employee=<id>`, HR can open anyone's history and a Reporting Manager or Finance manager a direct report's. Everyone else gets a 404. |
| `/modules/attendance/team` | HR and Super Admin see everyone; the Reporting Manager role, and Finance users who manage people, see direct reports | Who has checked in today and current status, with a link to each person's history. |

A login with no linked employee can open the module but cannot punch. HR links the login in Employee master.

## Working day

There is no shift type. Every employee has the same fixed 8-hour day (10:00 a.m. – 6:00 p.m. IST). Presence is based on check-in; under 4 hours after checkout is a half day. The Schedule label is not shown on attendance screens.

## Calendar rules (shared with Leave)

- **Weekly offs:** every Sunday and the 2nd and 4th Saturday (`isWeeklyOff` in leave rules).
- **Holidays:** non-optional rows from the holiday calendar.
- **Approved leave:** an approved leave request covering today → status `ON_LEAVE`; check-in is refused.
- Business hours shown in the UI: **10:00 a.m. – 6:00 p.m. IST** (Mon–Fri and odd Saturdays). That label is informational; punches are accepted whenever the day is a working day.

## Attendance cycle

- Cycle constant: `ATTENDANCE_CYCLE` (start day 25, end day 24). History still lists the current cycle.
- Cycle settlement is removed. Hours are fixed, so hour deficits are not converted to Annual Leave.

## Punch rules

Allowed sequence: check in → (optional break start → break end)* → check out. Another check-in may follow after checkout. Self punches always use server time; Admin/HR can record a punch for someone else with a mandatory note (and optional clock override). Self-service corrections go through [Attendance regularisation](REGULARISATION.md) (approved punches use `source: REGULARISATION`).

## Data model (short)

- `employee_attendance_profiles` — schedule kind and expected minutes.
- `attendance_days` — one row per employee per IST calendar day; derived status and totals.
- `attendance_punches` — append-only punch events.
- `attendance_cycle_settlements` — idempotent cycle close records.

See [DATABASE.md](DATABASE.md) for columns.

## Out of scope (this slice)

- Biometric / device integrations.
- Automatic background finalisation of yesterday (status is derived when viewed or punched; cycle settle refreshes days first).
- Changing the live admin dashboard mock-up.
