# Modules and who builds what

This is the agreed split between **Mihir** and **Vaibhav**. The machine-readable version is
[`src/modules/registry.ts`](../src/modules/registry.ts) - if the two ever disagree, fix them together in one PR.

**The rule of the split**

- **Mihir** owns the critical and complex parts: security, people data, anything that moves money or time,
  and the engines other modules depend on.
- **Vaibhav** owns the standard modules: mostly "list, create, edit, view" screens with simple rules.
- **No overlap**: every module has exactly one owner. The owner builds it end to end (database tables,
  API, screen, tests). You do not edit the other person's module folders. If you need something from
  their module, ask for it in a GitHub issue (see "Working across the line" below).

Roles in the portal: **Admin**, **HR**, **Finance**, **Staff**. "Manager" is not a role - it is a
responsibility an employee has (approving their team's requests), added later.

---

## Mihir - 18 modules (critical / complex)

### Phase 1

| # | Module (`key`) | What it does | Roles | Status |
|---|---|---|---|---|
| 1 | Authentication & sessions (`auth`) | Login, logout, signed session cookie, lockout after 5 failed attempts | all | **Live** |
| 2 | Roles & permissions (`rbac`) | Role checks on every page and API; module registry | all | **Live** |
| 3 | User & access management (`users`) | Admin creates users, assigns roles, locks/unlocks, deactivates, resets passwords | Admin | **Live** |
| 4 | Audit trail (`audit`) | Viewer for "who did what and when" (the log itself is already written) | Admin | **Live** |
| 5 | Employee master (`employees`) | Employee records, reporting manager, sensitive fields protected | Admin, HR | Planned |
| 6 | New joiner & Day-1 onboarding (`onboarding`) | Create employee, Day-1 checklist, welcome email | Admin, HR | Planned |
| 7 | Attendance (`attendance`) | Check-in / check-out on server time, breaks, working hours | all | Planned |
| 8 | Attendance regularisation (`regularisation`) | Correct a wrong punch with approval | all | Planned |
| 9 | Leave management (`leave`) | Leave types, apply, approve, cancel, balance ledger | all | Planned |
| 10 | Approval workflow engine (`approvals`) | Shared approve/reject chain used by leave, WFH, regularisation | engine | Planned |
| 11 | Notifications & email (`notifications`) | In-portal alerts and transactional email | engine | Planned |

### Phase 2

| # | Module (`key`) | What it does | Roles |
|---|---|---|---|
| 12 | Reports & Excel export (`reports`) | Attendance, leave and people reports | Admin, HR, Finance |
| 13 | Expense claims (`expenses`) | Claim, approve, Finance pays or returns | all |
| 14 | Payroll (`payroll`) | Payroll period, calculate, review, lock | Admin, Finance |
| 15 | Salary slips (`payslips`) | PDF slip; employees see only their own | all |
| 16 | Resignation & exit (`exit`) | Resignation, clearance checklist, access removal | all |
| 17 | Data security & backup (`security-backup`) | Field encryption, backups, restore drills | Admin |
| 18 | Microsoft account & sign-in (`microsoft`) | Create the Microsoft work account for new joiners, optional Microsoft login (skipped for now) | Admin |

**Why these are Mihir's:** login and permissions protect every other module; employee and onboarding data
is the most sensitive in the system; leave, attendance and the approval engine have the trickiest business
rules (balances, edge cases, audit); payroll and payslips are money.

---

## Vaibhav - 10 modules (standard)

### Phase 1

| # | Module (`key`) | What it does | Roles |
|---|---|---|---|
| 1 | Organisation masters (`org-masters`) | Departments, designations, office locations (simple lists) | Admin, HR |
| 2 | Holiday calendar (`holidays`) | HR publishes holidays; everyone views the calendar | all |
| 3 | Policies & acknowledgment (`policies`) | HR uploads policies; staff read and acknowledge | all |
| 4 | HR document library (`documents`) | Upload / download HR documents and forms | all |
| 5 | Work-from-home requests (`wfh`) | Request WFH days; approval uses Mihir's approvals engine | all |
| 6 | My profile (`my-profile`) | Employee sees own details and edits allowed fields | all |
| 7 | Employee directory (`directory`) | Searchable, read-only colleague list | all |
| 8 | Announcements (`announcements`) | HR posts notices; everyone reads | all |
| 9 | Company settings (`settings`) | Company profile, working days, time zone, logo | Admin |

### Phase 2

| # | Module (`key`) | What it does | Roles |
|---|---|---|---|
| 10 | Birthdays & anniversaries (`celebrations`) | Friendly wishes and a small widget | all |

---

## Who touches which folders

Every module lives in the same places, named after its `key`. **You only change the folders of modules you own.**

| Layer | Where | Example for `holidays` |
|---|---|---|
| Screens | `src/app/(portal)/modules/<key>/` | `src/app/(portal)/modules/holidays/page.tsx` |
| API (if needed) | `src/app/api/<key>/` | `src/app/api/holidays/route.ts` |
| Logic, queries, validation | `src/modules/<key>/` | `src/modules/holidays/queries.ts` |
| Database tables | `prisma/schema/<key>.prisma` | `prisma/schema/holidays.prisma` |
| Tests | next to the code, `*.test.ts` | `src/modules/holidays/holidays.test.ts` |

### Shared files (touch carefully)

| File | Rule |
|---|---|
| `src/modules/registry.ts` | You may change **only your own module's** `status` (`planned` -> `in-progress` -> `live`). Changing `roles` (who can open it) is a security change: **Mihir reviews**. |
| `prisma/schema/identity.prisma` (users, audit log) | Mihir only, with one exception: Prisma needs a back-link line on `User` (for example `holidays Holiday[]`) for each table that points at a user. Add just that line and mention it in the PR. |
| `src/lib/**`, `src/proxy.ts`, `src/components/AppShell.tsx`, `src/theme.ts` | Mihir only. Open an issue or a small PR if you need a change. |
| `prisma/migrations/**` | Generated, never hand-edited. One migration per PR, see [BUILDING_A_MODULE.md](BUILDING_A_MODULE.md). |
| `package.json` | Adding a dependency is fine - mention why in the PR. |

`.github/CODEOWNERS` enforces the "Mihir reviews" rows on GitHub.

---

## Dependencies and suggested order

Some modules need another module's data first. Build in this order and nobody is blocked.

**Vaibhav's order**

1. `org-masters` - **do this first.** Mihir's Employee master needs Departments, Designations and Locations.
   Please use these model names so we agree on the contract: `Department`, `Designation`, `Location`
   (each with `id`, `name`, `isActive`; Department and Designation also get a short `code`).
2. `holidays` -> 3. `announcements` -> 4. `policies` -> 5. `documents` -> 6. `settings`
   (independent of everything else; only need the login that is already live).
3. `my-profile` and `directory` - **after** Mihir finishes `employees` (they read employee data).
4. `wfh` - **after** Mihir finishes `approvals` (it plugs into the approval engine).
5. Phase 2: `celebrations` - after `employees`.

**Mihir's order**

1. `users` and `audit` (viewer) -> 2. `employees` (uses Vaibhav's org masters) -> 3. `onboarding`
   -> 4. `notifications` -> 5. `approvals` -> 6. `leave` -> 7. `attendance` -> 8. `regularisation`.
2. Phase 2 after Phase 1 is live and tested: `reports`, `expenses`, `payroll`, `payslips`, `exit`,
   `security-backup`, `microsoft`.

When a dependency is finished, the owner says so in the team chat and sets that module `live` in the registry.

## Working across the line

- Need a table, field, or function from the other person's module? Open a **GitHub issue** titled
  `[needs] <module>: <what and why>` and assign it to the owner. Do not edit their files.
- Found a bug in the other person's module? Open an issue with steps to reproduce.
- Found a bug in a shared file? Tell Mihir before changing it.
- Disagree on a boundary? Decide together, then update this file and the registry in the same PR.
