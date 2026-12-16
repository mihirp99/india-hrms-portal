# Handoff: Holiday calendar (`holidays`), for Vaibhav

**From:** Mihir  **To:** Vaibhav  **Module:** `holidays` (yours)

## What happened

Leave management (`leave`, mine) has to know which days are company holidays so it does not count them as leave days. When I started it, `holidays` had not been pushed to GitHub `main`,
so instead of blocking I built a **minimal, working interim version**. It is small on purpose and it is yours: extend it, restyle it or replace the screen as long as the contract below holds.

## What exists today

| Part | Where | What it does |
|---|---|---|
| Database | `prisma/schema/holidays.prisma` | `Holiday`: `id`, `date` (a calendar day, unique), `name`, `isOptional`, `createdAt`, `updatedAt`. Table `holidays` |
| Migration | `prisma/migrations/20261216140000_add_leave_and_holidays/` | Additive; creates the holidays table together with the leave tables |
| Logic | `src/modules/holidays/` | `schema.ts` (zod, pure), `actions.ts` (create, edit, delete; Admin and HR only; audited), `queries.ts`, `holidays.test.ts` |
| Screen | `/modules/holidays` | Year navigation; table of the year's holidays; Admin and HR add, edit and delete; everyone else reads |
| Registry | `src/modules/registry.ts` | `holidays` is `live`, owner `vaibhav`, roles everyone. Server actions start with `requireModule("holidays")` and then check Admin/HR |
| Audit | `holiday.created / updated / deleted` | Ids and field names only |

## The contract (please keep stable)

1. Model `Holiday`, table `holidays`, and the fields `date` (date only, unique), `name`, `isOptional`.
2. Leave reads holidays **only** through `src/modules/leave/calendar.ts` (`getHolidays`, `getOffDays`). If you change the model, update that one file.
3. `isOptional = true` means a restricted / floating holiday: it is shown on calendars but is **not** a day off for everybody, so leave still counts it.
4. A holiday that falls on a weekly off is stored but changes nothing.

## Things you may want to do

- Add a yearly list import (CSV), a "copy last year" button, regional holidays per location, or a public/printable calendar.
- Move the weekly-off days (`WEEKLY_OFF_DAYS` in `src/modules/leave/rules.ts`, Saturday and Sunday) into your Settings module and feed them through `calendar.ts` (`getWeeklyOffs`).
- If you replace `holidays.prisma`, keep the back-compat above, add your own migration (never edit the existing one) and run `npm run test:leave`, which exercises holidays inside a leave request.
