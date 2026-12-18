# Attendance (`attendance`), how it works

Owner: Mihir. Screens live under `/modules/attendance`, logic in `src/modules/attendance/`, tables in `prisma/schema/attendance.prisma`.

Implements the attendance parts of the SolidCAM **Leave and Attendance Policy**: server-time punches in IST, weekly offs shared with Leave, holidays, approved leave as a day status, and rotational hour deficits settled to Annual Leave on the **25th–24th** cycle.

Regularisation (correcting a wrong punch through approvals) is a **separate module** and is not built yet. When it ships, it will insert punches with source `REGULARISATION`.

## What is built

| Screen | Who | What it does |
|---|---|---|
| `/modules/attendance` (Today) | every signed-in role with a linked employee | Check in / out, start and end break. Status, worked time and today's punch list use the **server clock** (Asia/Kolkata). |
| `/modules/attendance/history` | every signed-in role with a linked employee | Day-by-day view for the **current attendance cycle** (25th–24th). |
| `/modules/attendance/team` | Admin/HR see everyone; managers see direct reports | Who has checked in today and current status. |
| `/modules/attendance/cycle` | Admin, HR | Set Standard vs Rotational schedule; after a cycle ends, settle rotational deficits to Annual Leave (idempotent). |

A login with no linked employee can open the module but cannot punch. HR links the login in Employee master.

## Schedules

| Kind | Default | Behaviour |
|---|---|---|
| `STANDARD` | yes (when no profile row) | Flexible office hours. Presence after check-in; under 4 hours after checkout → half day. No monthly hour-deficit charge. |
| `ROTATIONAL` | set by HR on the cycle screen | Full day needs ≥ 6 hours; 4–6 hours → half day + 0.5 AL day charge at day level; under 4 hours or no punch → absent + 1 AL day charge. Expected day length defaults to **9 hours (540 minutes)**. Hour deficits accumulate and settle at cycle close. |

## Calendar rules (shared with Leave)

- **Weekly offs:** every Sunday and the 2nd and 4th Saturday (`isWeeklyOff` in leave rules).
- **Holidays:** non-optional rows from the holiday calendar.
- **Approved leave:** an approved leave request covering today → status `ON_LEAVE`; check-in is refused.
- Business hours shown in the UI: **10:00 a.m. – 6:00 p.m. IST** (Mon–Fri and odd Saturdays). That label is informational; punches are accepted whenever the day is a working day.

## Attendance cycle and settlement

- Cycle constant: `ATTENDANCE_CYCLE` (start day 25, end day 24), shared with Leave docs but only used here for settlement.
- After the cycle end date, HR/Admin can settle each **rotational** employee once.
- Deficit minutes in the cycle → Annual Leave days: **480 minutes (8h) → 1 day**, **240 minutes (4h) → 0.5 day**, remainder under 4h ignored.
- Settlement writes one `LeaveBalanceEntry` (`ADJUSTMENT`, negative days) against leave type code `AL`, and one `AttendanceCycleSettlement` row. Both share the idempotency key `settle:<employeeId>:<cycleKey>`, so a repeat cannot double-charge.
- If AL balance goes negative, treat the excess as LOP in payroll (ledger allows the adjustment; payroll is Phase 2).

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
