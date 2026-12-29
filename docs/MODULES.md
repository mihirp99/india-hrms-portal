# Modules and who builds what

This is the agreed split between **Mihir** and **Vaibhav**. The machine-readable version is
[`src/modules/registry.ts`](../src/modules/registry.ts) - if the two ever disagree, fix them together in one PR.

**The rule of the split**

- **Mihir** owns the modules listed under his name below.
- **Vaibhav** owns the modules listed under his name below.
- **No overlap**: every module has exactly one owner. The owner builds it end to end (database tables,
  API, screen, tests). You do not edit the other person's module folders. If you need something from
  their module, ask for it in a GitHub issue (see "Working across the line" below).

Roles in the portal: **Technical Admin (IT)**, **HR Admin**, **Finance Admin**, **Reporting Manager** and **Employee**, plus the existing **Super Admin** and **Admin**.
Role pickers show only the role name. The modules that role opens are listed underneath, taken from `src/modules/registry.ts`.

### Role access

| Role | Access |
|---|---|
| Technical Admin (IT) (`IT_ADMIN`) | Employee, Reporting Manager and Technical Admin (IT) accounts, company settings, support tickets and the planned Microsoft integration. Cannot manage HR, Finance, Admin or Super Admin accounts or assign modules. No employee records, attendance, leave, payroll or audit trail. |
| HR Admin (`HR`) | Employee records and personal details, onboarding, full attendance, leave, WFH, holidays, documents and policies, plus own expense claims (Phase 2). No payroll, payslips or expense approval. |
| Finance Admin (`FINANCE`) | Payroll, payslips and expenses (Phase 2). In Employee master only employment details, the reporting line and statutory PAN, Aadhaar and UAN details. Contact, portal access and activity tabs are hidden. Own attendance, regularisation, leave and WFH. A Finance user who manages people also sees attendance, leave and WFH for their active direct reports. |
| Reporting Manager (`REPORTING_MANAGER`) | Everything an Employee has, plus attendance today and history, leave calendar and requests, and WFH requests for active direct reports. Cannot see balances, leave types, HR exceptions, statutory details or payroll. |
| Employee (`STAFF`) | Own profile, attendance, leave, WFH and statutory documents, plus own payslips and expense claims once those ship. |

Super Admin and Admin keep their existing access.

#### Decided by Mihir (29 December 2026)

- Technical Admin (IT) manages only Employee, Reporting Manager and Technical Admin (IT) accounts. HR and Finance logins can reveal PAN and Aadhaar, so an Admin handles those.
- Finance Admin keeps their own attendance, regularisation, leave and WFH. When people report to them, they also get the team views for those direct reports only.
- HR Admin can submit their own expense claims. Expense approval stays with Finance.

#### Assumptions to confirm

- Super Admin and Admin stay available so existing administrator accounts keep working and module assignment remains with Super Admin.
- Existing managers keep their current role until someone assigns them Reporting Manager. Approvals still go to the person named as reporting manager in Employee master, unless that person's role cannot open the module.
- The HR exception reason on a leave request is treated as a confidential HR note and is shown only to HR and the employee.
- Bank details, employment contracts, offer letters, grievances, medical documents, salary, bonuses and commissions have no screens yet. They were not added as new modules.
- The only per-employee documents are PAN, Aadhaar and UAN files, so reporting managers do not get access to them.

---

## Mihir - 18 modules

### Phase 1

| # | Module (`key`) | What it does | Roles | Status |
|---|---|---|---|---|
| 1 | Authentication & sessions (`auth`) | Login, logout, signed session cookie, lockout after 5 failed attempts | all | **Live** |
| 2 | Roles & permissions (`rbac`) | Role checks on every page and API; module registry | all | **Live** |
| 3 | User & access management (`users`) | Super Admin, Admin and IT Admin create users and assign roles. IT Admin manages only Employee, Reporting Manager and IT Admin accounts. Only Super Admin ticks the modules a person can open. Accounts can be deactivated or deleted. A person can open only the modules assigned to them. | Super Admin, Admin, IT Admin | **Live** |
| 4 | Audit trail (`audit`) | Viewer for "who did what and when" (the log itself is already written) | Admin | **Live** |
| 5 | Employee master (`employees`) | Employee records, reporting manager, sensitive fields protected (encrypted, masked, audited reveal). Finance can open employment details and reveal PAN, Aadhaar and UAN; personal details, portal access and activity stay with the managing roles. Adding and editing stay with Super Admin, Admin and HR. Sensitive details are view only in Employee master; the employee updates them in My profile. Super Admin cannot view them. Also resolves "reporting manager, then HR" for approvals. See [ENGINES.md](ENGINES.md) | Admin, HR, Finance | **Live** |
| 6 | New joiner & Day-1 onboarding (`onboarding`) | Register a joiner (or pick an existing employee), Day-1 checklist with due dates and owners, optional portal login, welcome message, "My onboarding tasks" for managers. See [Onboarding](#onboarding-how-it-works) below | Admin, HR (My tasks: every signed-in role, own tasks only) | **Live** |
| 7 | Attendance (`attendance`) | Check-in / check-out on server time (IST), breaks, weekly offs and holidays, team view. Office hours are fixed. Needs a linked employee to punch. See [ATTENDANCE.md](ATTENDANCE.md) | Super Admin, HR, Finance, Reporting Manager, Employee | **Live** |
| 8 | Attendance regularisation (`regularisation`) | Correct a wrong or missing punch with approval (manager then HR); approved punches written as REGULARISATION. See [REGULARISATION.md](REGULARISATION.md) | Super Admin, HR, Finance, Reporting Manager, Employee (all-requests Super Admin, HR) | **Live** |
| 9 | Leave management (`leave`) | Admin/HR create leave types; everyone applies (with a live "this uses N days" preview), sees balances and cancels; reporting manager then HR approve; implements the SolidCAM Leave and Attendance Policy (Annual Leave accrues 1.25 a month, Casual Leave 8 upfront with no clubbing, event leave for marriage, paternity, maternity family and bereavement, Intern Leave) through one button "Load SolidCAM policy leave types"; balances are an immutable ledger with monthly accruals, upfront grants, pro-rata for joiners, carry-forward and manual adjustments; HR can apply on behalf with an audited exception; HR gets a team calendar, all-requests list and balances view; reporting managers see the calendar and requests for their direct reports. Needs a linked employee record to apply. See [LEAVE.md](LEAVE.md) | Super Admin, HR, Finance, Reporting Manager, Employee (management screens Super Admin, HR) | **Live** |
| 10 | Approval workflow engine (`approvals`) | Shared approve/reject chain used by leave, WFH, regularisation. Screens: To approve, My requests, All requests (HR). Staff decide from the leave, WFH or regularisation page. See [ENGINES.md](ENGINES.md) | HR, Finance (screens); engine for every request | **Live** |
| 11 | Notifications & email (`notifications`) | In-portal alerts (the bell) and transactional email. Admin sees the email outbox. See [ENGINES.md](ENGINES.md) | all (engine + screens) | **Live** |

### Phase 2

| # | Module (`key`) | What it does | Roles |
|---|---|---|---|
| 12 | Reports & Excel export (`reports`) | Attendance, leave and people reports | Admin, HR, Finance |
| 13 | Expense claims (`expenses`) | Claim, approve, Finance pays or returns | all except IT Admin (HR: own claims only) |
| 14 | Payroll (`payroll`) | Payroll period, calculate, review, lock | Admin, Finance |
| 15 | Salary slips (`payslips`) | PDF slip; employees see only their own, Finance manages them | all except HR and IT |
| 16 | Resignation & exit (`exit`) | Resignation, clearance checklist, access removal | all except IT Admin |
| 17 | Data security & backup (`security-backup`) | Field encryption, backups, restore drills | Admin |
| 18 | Microsoft account & sign-in (`microsoft`) | Create the Microsoft work account for new joiners, optional Microsoft login (skipped for now) | Super Admin, Admin, IT Admin |

---

## Vaibhav - 10 modules

### Phase 1

| # | Module (`key`) | What it does | Roles |
|---|---|---|---|
| 1 | Organisation masters (`org-masters`) | Departments, designations, office locations (simple lists). **Live as an interim version seeded by Mihir** so the Employee master was not blocked: add, edit, deactivate, delete only while unused. Vaibhav owns it from here, see [HANDOFF_ORG_MASTERS.md](HANDOFF_ORG_MASTERS.md) | Admin, HR |
| 2 | Holiday calendar (`holidays`) | HR publishes holidays; everyone views the calendar. **Live as an interim version built by Mihir** so Leave could skip holidays: Admin/HR add, edit, delete; everyone reads. Vaibhav owns it from here, see [HANDOFF_HOLIDAYS.md](HANDOFF_HOLIDAYS.md) | all |
| 3 | Policies & acknowledgment (`policies`) | HR publishes PDF policy versions; every active portal user reads and acknowledges the latest published version. See [POLICIES.md](POLICIES.md) | all | **Live** |
| 4 | HR document library (`documents`) | Upload / download HR documents and forms with simple access rules. See [DOCUMENTS.md](DOCUMENTS.md) | all | **Live** |
| 5 | Work-from-home requests (`wfh`) | Request WFH days; approval uses Mihir's approvals engine. Reporting managers see their team's requests. See [WFH.md](WFH.md) | Super Admin, HR, Finance, Reporting Manager, Employee | **Live** |
| 6 | My profile (`my-profile`) | Employee sees own details and edits personal, family, address, emergency and statutory fields. See [MY_PROFILE.md](MY_PROFILE.md) | all | **Live** |
| 7 | Employee directory (`directory`) | Searchable, read-only colleague list: name, department, work contact. See [DIRECTORY.md](DIRECTORY.md) | all | **Live** |
| 8 | Announcements (`announcements`) | HR posts notices; everyone reads. See [ANNOUNCEMENTS.md](ANNOUNCEMENTS.md) | all | **Live** |
| 9 | Company settings (`settings`) | Company profile, working days, time zone, logo. See [SETTINGS.md](SETTINGS.md) | Super Admin, Admin, IT Admin | **Live** |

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

1. `org-masters` - **a working interim version already exists** (Mihir seeded it so the Employee master could ship;
   read [HANDOFF_ORG_MASTERS.md](HANDOFF_ORG_MASTERS.md)). Extend and restyle it as you like, but keep the model names
   `Department`, `Designation`, `Location` and the table names `departments`, `designations`, `locations` stable:
   `employees` points at them with restrict foreign keys.
2. `holidays` - **a working interim version already exists** (read [HANDOFF_HOLIDAYS.md](HANDOFF_HOLIDAYS.md); keep the `Holiday` model and `holidays` table stable, Leave reads them).
3. `policies` - **Live**. See [POLICIES.md](POLICIES.md).
4. `documents` - **Live**. See [DOCUMENTS.md](DOCUMENTS.md).
5. `announcements` - **Live**. See [ANNOUNCEMENTS.md](ANNOUNCEMENTS.md).
6. `settings` - **Live**. See [SETTINGS.md](SETTINGS.md).
7. `my-profile` - **Live**. See [MY_PROFILE.md](MY_PROFILE.md).
8. `directory` - **Live**. See [DIRECTORY.md](DIRECTORY.md).
9. `wfh` - **Live**. See [WFH.md](WFH.md).
10. Phase 2: `celebrations` - after `employees`.

**Current scope: Phase 1 only.** Phase 2 modules stay listed for planning but are not started until every Phase 1 module is live and tested.

**Mihir's order**

1. `users` and `audit` (viewer) -> 2. `employees` (**done**, uses the org masters) -> 3. `onboarding` (**done**)
   -> 4. `notifications` (**done**) -> 5. `approvals` (**done**) -> 6. `leave` (**done**) -> 7. `attendance` (**done**) -> 8. `regularisation` (**done**).
2. Phase 2 after Phase 1 is live and tested: `reports`, `expenses`, `payroll`, `payslips`, `exit`,
   `security-backup`, `microsoft`.

When a dependency is finished, the owner says so in the team chat and sets that module `live` in the registry.

## Working across the line

- Need a table, field, or function from the other person's module? Open a **GitHub issue** titled
  `[needs] <module>: <what and why>` and assign it to the owner. Do not edit their files.
- Found a bug in the other person's module? Open an issue with steps to reproduce.
- Found a bug in a shared file? Tell Mihir before changing it.
- Disagree on a boundary? Decide together, then update this file and the registry in the same PR.

## Onboarding: how it works

Screens (all under `/modules/onboarding`): the dashboard (joiners this week and in the next 30 days, overdue tasks, progress bars, status filters),
`/new` (the wizard), `/<id>` (a joiner's checklist), `/templates` and `/templates/<id>` (template management, Admin only to edit) and `/my-tasks`.

- **Access.** The module is Admin and HR only (registry roles). `/modules/onboarding/my-tasks` is the exception: it only needs a signed-in user and
  the query filters on the current user, so a reporting manager with the Staff role can finish their own tasks without seeing anything else. The
  sidebar shows a "My onboarding tasks" link, with the number of open tasks, only to people who have at least one.
- **Task owners.** Each template item is owned by a role: `ADMIN`, `HR`, `FINANCE` or `MANAGER`. Admin, HR and the task owner role may close a task.
  A `MANAGER` task is assigned to the joiner's reporting manager's linked portal user; if there is no manager, or the manager has no active login, it is
  owned by HR and the joiner's page says so.
- **Due dates** are the joining date plus the item's offset in calendar days (weekends and holidays are not adjusted). The joining date can be in the past.
- **Notifications.** On creation the owner roles and the manager get one in-portal notification each (not one per task). On the day a task becomes due the
  owner is notified again, once (`onboarding_tasks.due_notified_at`). HR is notified when every required task is done ("ready to complete") and when an
  onboarding is completed. When HR adds an employee or registers a joiner, the welcome email opens in an editor so HR can change the template and add more information. It goes to the joiner (portal when a login exists, and work/personal email) and **never contains a password**: HR shares the temporary password separately from the one-time dialog.
- **Reminders without a cron job.** The portal layout triggers `sendDueReminders()` after rendering, at most once every 10 minutes per server process.
  If you also want them on days when nobody signs in early, schedule `npm run onboarding:reminders` daily (for example 08:00 IST); it is safe to run
  repeatedly because every task is announced once.
- **Default template.** "Standard Day-1 onboarding" (nine tasks) is created by an idempotent function, not seed data, when an Admin or HR opens the wizard or the
  templates page with no template, or presses "Create default Day-1 template". Concurrent calls create it once.
- **Completion.** An onboarding can be completed only when every required task is done (optional tasks may be skipped with a reason). Cancelling needs a
  reason; a cancelled onboarding can be reopened. Completed and cancelled onboardings are read-only.
- **Employee creation** in the wizard reuses `src/modules/employees/service.ts` (`createEmployeeRecord`, `createLoginForEmployee`), the same functions the Employee master uses.
- **Audit.** Every change writes `onboarding.*` audit rows with names and flags only; task notes, cancel reasons and passwords are never put in the audit log.

Not built yet (next steps): creating the Microsoft / work email account automatically, e-signature of the offer letter and policies, document upload
for the joining documents. Today these are manual checklist tasks.

## Leave: how it works

Details, policy decisions and set-up steps are in [LEAVE.md](LEAVE.md). In short: leave types are data created by Admin or HR in the portal (nothing is pre-loaded; the button "Load SolidCAM policy leave types" creates the 13 types of the policy, safely and idempotently),
Annual Leave is earned monthly (1.25), Casual and Special Leave are granted upfront on 1 January, event leave (marriage, paternity, maternity family, bereavement) has no balance, requests go to the reporting manager and then HR through the approvals engine, and every balance change is an
append-only ledger row.

**Heads-up for the live server:** the real Admin and the four `@hrms.test` accounts have **no employee records**, so they cannot apply for leave until HR creates an employee in Employee master and links the login.
The My leave page says so. This is the same link the "reporting manager, then HR" approvals use.
