# India HRMS Portal

The internal HR portal for **SolidCAM India**: attendance, leave, onboarding, policies, payroll and more,
for **Technical Admin (IT), HR Admin, Finance Admin, Reporting Manager and Employee**, plus Super Admin and Admin.

This README is written so that you can set the project up and start working **without asking anyone**.
If any step does not work, jump to [Troubleshooting](#troubleshooting).

> **Status: foundation, shared engines, the Employee master and New joiner onboarding.** Login, roles and role-based access, the database, an empty
> dashboard per role, User management, the Audit trail, the two engines other modules plug into -
> **Notifications & email** (the bell, `/modules/notifications`) and **Approvals** (`/modules/approvals`) - and the
> **Employee master** (`/modules/employees`, Admin, HR and Finance can open employee records, Finance sees employment and statutory details only; Admin and HR add and edit them. Encrypted and masked
> PAN / Aadhaar / UAN with an audited "Reveal" for Admin, HR and Finance, portal logins, and "reporting manager, then HR" approvals) are done.
> **New joiner & Day-1 onboarding** (`/modules/onboarding`, Admin and HR: a wizard that registers the joiner, a Day-1 checklist with due dates and owners,
> an optional portal login with a one-time temporary password, a welcome message, and "My onboarding tasks" for reporting managers) is live too.
> It comes with an interim **Organisation masters** screen (`/modules/org-masters`: departments, designations, locations),
> which Vaibhav takes over - see [docs/HANDOFF_ORG_MASTERS.md](docs/HANDOFF_ORG_MASTERS.md).
> **Attendance** (`/modules/attendance`, all roles; Admin and HR also settle the 25th–24th cycle) is live: server-time check-in / out and breaks in IST, history for the current cycle, team today with each team member's history, and rotational hour deficits charged to Annual Leave. See [docs/ATTENDANCE.md](docs/ATTENDANCE.md).
>
> **Leave management** (`/modules/leave`, all roles; HR also gets the team calendar, all requests, balances and leave types; reporting managers see their team's calendar and requests) is live: leave types are
> data (nothing is pre-loaded; one Admin/HR button loads the SolidCAM Leave and Attendance Policy types), balances are an append-only ledger with monthly accruals (Annual Leave 1.25 a month), upfront yearly grants (Casual Leave), event leave and HR exceptions with an audited reason; requests go to the reporting manager and then HR.
> It ships with an interim **Holiday calendar** (`/modules/holidays`) that Vaibhav takes over - see [docs/LEAVE.md](docs/LEAVE.md) and [docs/HANDOFF_HOLIDAYS.md](docs/HANDOFF_HOLIDAYS.md).
> **Policies & acknowledgment** (`/modules/policies`, all roles; Admin and HR publish PDF versions) is live: every active login acknowledges the latest published version - see [docs/POLICIES.md](docs/POLICIES.md).
> **HR document library** (`/modules/documents`, all roles; Admin and HR upload) is live: forms and HR files with simple download rules - see [docs/DOCUMENTS.md](docs/DOCUMENTS.md).
> **Work from home** (`/modules/wfh`, all roles; HR also sees every request; reporting managers see their team's requests) is live: employees request working days, and the reporting manager then HR approve - see [docs/WFH.md](docs/WFH.md).
> **My profile** (`/modules/my-profile`, all roles) is live: each person sees their own employee details and can update personal, family, address, emergency and statutory fields - see [docs/MY_PROFILE.md](docs/MY_PROFILE.md).
> **Employee directory** (`/modules/directory`, all roles) is live: a searchable, read-only list of colleagues - see [docs/DIRECTORY.md](docs/DIRECTORY.md).
> **Announcements** (`/modules/announcements`, all roles; Admin and HR post) is live: company notices everyone can read - see [docs/ANNOUNCEMENTS.md](docs/ANNOUNCEMENTS.md).
> **Company settings** (`/modules/settings`, Super Admin, Admin and IT Admin) is live: company profile and logo - see [docs/SETTINGS.md](docs/SETTINGS.md).
> The remaining HR modules are built one by one - see [docs/MODULES.md](docs/MODULES.md) for who builds what, and
> [docs/ENGINES.md](docs/ENGINES.md) for how leave, WFH and attendance corrections use the two engines.
> Every table is described in [docs/DATABASE.md](docs/DATABASE.md).

## Contents

1. [Tech stack](#1-tech-stack)
2. [What you need installed](#2-what-you-need-installed)
3. [Get the code](#3-get-the-code)
4. [Install dependencies](#4-install-dependencies)
5. [Configure environment variables](#5-configure-environment-variables)
6. [Set up the database](#6-set-up-the-database)
7. [Run the app](#7-run-the-app)
8. [Test logins](#8-test-logins)
9. [Project structure](#9-project-structure)
10. [Git workflow (every day)](#git-workflow-every-day)
11. [Building your module](#building-your-module)
12. [Useful commands](#useful-commands)
13. [Rules we follow](#rules-we-follow)
14. [Troubleshooting](#troubleshooting)

---

## 1. Tech stack

| Part | Technology | Notes |
|---|---|---|
| Frontend **and** backend | **Next.js 16** (App Router) + **React 19** + **TypeScript** | One project does both. Pages are in `src/app`, API routes are in `src/app/api`. You do **not** install a separate frontend or backend. |
| UI | **Material UI (MUI) 9** | Buttons, tables, forms, dialogs. Theme in `src/theme.ts` (SolidCAM red / black). |
| Database | **PostgreSQL 15+** | Same engine locally and on the server. |
| Database access | **Prisma 7** | Tables are described in `prisma/schema/*.prisma`; Prisma generates a typed client. |
| Login | Signed session cookie (`jose`), passwords hashed with `bcryptjs` | Built already. Microsoft sign-in comes later. |
| Validation | **zod** | Validate every input on the server. |
| Email | **nodemailer** (SMTP) | Optional. Without SMTP settings emails are recorded as "Skipped" and nothing breaks. |

Everything is TypeScript, so your editor will tell you about mistakes before you run anything.

## 2. What you need installed

| Tool | Version | Check with | Get it |
|---|---|---|---|
| **Git** | any recent | `git --version` | https://git-scm.com/downloads |
| **Node.js** | **20.19 or newer** (22 LTS recommended) | `node -v` | https://nodejs.org (choose LTS). This also installs `npm`. |
| **Cursor** | latest | - | https://cursor.com |
| **PostgreSQL** | 15 or newer | see step 6 | Easiest: **Docker Desktop** (https://www.docker.com/products/docker-desktop). Or the normal PostgreSQL installer. |
| **GitHub account** | - | - | Accept the invitation to the `mihirp99/india-hrms-portal` repository on GitHub (open https://github.com/mihirp99/india-hrms-portal/invitations or check the email of your GitHub account). |

You do **not** need `openssl`, `psql` or any global npm packages.

## 3. Get the code

1. Open a terminal (on Windows: **PowerShell** or **Git Bash**) in the folder where you keep projects.
2. Clone the repository (log in to GitHub when asked; use your GitHub username and a
   [personal access token](https://github.com/settings/tokens) as the password, or sign in through the browser):

   ```bash
   git clone https://github.com/mihirp99/india-hrms-portal.git
   cd india-hrms-portal
   ```

3. Open it in **Cursor**: `File > Open Folder...` and pick the `india-hrms-portal` folder
   (or run `cursor .` in the terminal if the `cursor` command is installed).
4. Open Cursor's built-in terminal with **Ctrl + `** (the key above Tab). All commands below are typed there.

## 4. Install dependencies

```bash
npm install
```

This installs the frontend and backend libraries together and also generates the Prisma database client
(you will see `Generated Prisma Client`). It takes a minute or two. Run it again whenever `package.json` changes
after you pull new code.

## 5. Configure environment variables

Environment variables are settings and secrets that must **not** be in Git. They live in a file called `.env`.

1. Copy the template:

   - Mac / Linux / Git Bash: `cp .env.example .env`
   - Windows PowerShell: `Copy-Item .env.example .env`

2. Generate a secret for login cookies and copy the output:

   ```bash
   npm run secret
   ```

3. Open `.env` in Cursor and fill in:

| Variable | What to put | Example |
|---|---|---|
| `DATABASE_URL` | Connection to PostgreSQL (see step 6) | `postgresql://hrms:hrms@localhost:5432/hrms` |
| `AUTH_SECRET` | The long random text from `npm run secret` (**required**, the app refuses to start with the placeholder) | `kJ3...` |
| `SESSION_HOURS` | How long a login lasts | `8` |
| `APP_URL` | Address of the app | `http://localhost:3000` |
| `SHOW_TEST_LOGINS` | `true` shows one-click test-login buttons on the login page (development only) | `true` |
| `SHADOW_DATABASE_URL` | Leave empty for local work | |
| `FIELD_ENCRYPTION_KEY` | **Needed only to save or reveal sensitive employee details** (PAN, Aadhaar last 4, UAN). 32 random bytes, base64: run `npm run secret:field` and paste the output. Without it the portal works and those fields show a clear "not configured" message. See [Sensitive employee data](#sensitive-employee-data-field-encryption) | `q3...=` |
| `FIELD_ENCRYPTION_KEY_PREVIOUS` | **Optional.** Old key(s), comma separated, only while you rotate the key | |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, `SMTP_SECURE` | **Optional.** Mail account used for notification emails. Leave empty in development: emails are then recorded as "Skipped" (Admin > Notifications > Email outbox) and nothing is sent | |

> `.env` is already in `.gitignore`. **Never commit it, never paste its contents in chat or issues.**
> `.env.example` is the template that *is* committed - it must only ever contain placeholders.

### Sensitive employee data (field encryption)

The Employee master stores PAN, the last 4 digits of Aadhaar and UAN **encrypted in the database** (AES-256-GCM,
`src/lib/crypto/field-encryption.ts`). The key is `FIELD_ENCRYPTION_KEY`:

1. `npm run secret:field` prints a new key (32 random bytes, base64). Put it in `.env` (never in Git, chat or tickets).
2. **Back the key up in a password manager.** If it is lost, the encrypted values cannot be recovered; nobody, including the developers, can decrypt them without it.
3. Each stored value records which key encrypted it, so you can **rotate**: put the new key in `FIELD_ENCRYPTION_KEY` and the old one in `FIELD_ENCRYPTION_KEY_PREVIOUS`;
   values stay readable and are re-encrypted with the new key whenever they are next saved.
4. Without the key the rest of the portal keeps working; only saving or revealing sensitive fields shows "Sensitive employee details are switched off because FIELD_ENCRYPTION_KEY is not set".
5. Every "Reveal" is written to the audit trail (`employee.sensitive_viewed`: who, which field, when; never the value).

## 6. Set up the database

You need a PostgreSQL database that **only you** use for development. Pick **one** option.

### Option A - Docker (easiest)

Start Docker Desktop, then in the project folder:

```bash
docker compose up -d
```

This starts PostgreSQL on port 5432 with user `hrms`, password `hrms`, database `hrms`.
That is exactly the default `DATABASE_URL` in `.env.example`, so there is nothing more to configure.
Stop it later with `docker compose down` (your data is kept; `docker compose down -v` erases it).

### Option B - PostgreSQL installed normally

1. Install PostgreSQL 15+ from https://www.postgresql.org/download/ (remember the `postgres` password you choose).
2. Open **SQL Shell (psql)** (or run `psql -U postgres`) and paste:

   ```sql
   CREATE USER hrms WITH PASSWORD 'hrms' CREATEDB;
   CREATE DATABASE hrms OWNER hrms;
   ```

   (`CREATEDB` lets Prisma create the temporary "shadow" database it needs when you create migrations.)
3. Keep `DATABASE_URL="postgresql://hrms:hrms@localhost:5432/hrms"` in `.env`.

### Option C - the shared server database (Mihir only, not for development)

The company database on the server is for the real, shared environment. Mihir applies merged database changes
there. **Do not point your day-to-day work at it** and do not run `db:migrate:dev` against it. If you ever need access,
Mihir gives you the connection string privately - and if a password contains special characters such as `@ % $ * ^ ( ) ]`,
they must be URL-encoded in `DATABASE_URL` (`@` becomes `%40`, `%` becomes `%25`, `$` becomes `%24`, `*` becomes `%2A`).

### Create the tables and test users

Whichever option you chose, run this once (and again after pulling a PR that adds a migration):

```bash
npm run db:setup
```

It does two things: creates all tables (`prisma migrate deploy`) and adds the four test users (`prisma/seed.ts`).
Then verify the connection:

```bash
npm run db:check
```

Expected: `Connected: PostgreSQL ...` and `Users in database: 4`.

## 7. Run the app

```bash
npm run dev
```

Open **http://localhost:3000**. The same command runs the frontend and the backend.
Press **Ctrl + C** in the terminal to stop it. Code changes appear in the browser automatically.

Quick health check (the app and database are both fine if this says `ok`): http://localhost:3000/api/health

### Check that access control works

With the app running, open a **second** terminal and run:

```bash
npm run test:rbac
```

It logs in as every role and checks that each can open only what they should (about 260 checks, including the notifications, approvals, Employee master, Organisation masters and onboarding pages).
Expected last line: `RBAC smoke test: ... checks passed, 0 failed.` On Windows PowerShell the app's address is the default
`http://localhost:3000`; if you run on another port set `BASE_URL` first (for example `$env:BASE_URL="http://localhost:3100"`).

## 8. Test logins

Created by `npm run db:setup`. Password for **all** of them: `Test@12345`

| Role | Email | Home page | What this role can open |
|---|---|---|---|
| **Super Admin** | `superadmin@hrms.test` | `/admin` | Every portal module. PAN, Aadhaar and UAN stay hidden |
| **Admin** | `admin@hrms.test` | `/admin` | Users, audit, company settings, plus Employee master. Can reveal PAN, Aadhaar and UAN |
| **Technical Admin (IT)** | `it@hrms.test` | `/it-admin` | Employee, Reporting Manager and IT accounts, company settings and support tickets. No employee records |
| **HR Admin** | `hr@hrms.test` | `/hr` | People records, onboarding, attendance, leave, WFH, holidays, policies, org masters, documents, and own expense claims (Phase 2). No payroll or payslips |
| **Finance Admin** | `finance@hrms.test` | `/finance` | Reports, payroll, payslips, expenses (Phase 2), employment and statutory details in Employee master, and own attendance, leave and WFH |
| **Reporting Manager** | `manager@hrms.test` | `/staff` | Employee self-service plus the attendance, leave and WFH of their direct reports |
| **Employee** | `staff@hrms.test` | `/staff` | Self-service: attendance, leave, WFH, profile, holidays, policies, directory |

On the login page, with `SHOW_TEST_LOGINS=true`, click a role chip to fill the form, then press **Sign in**.

**Forgot password.** The sign-in page has **Forgot password?**. The person enters their work email. An active account receives a one-time link that expires in 1 hour. The reply on screen is the same whether or not the email belongs to an account. Mail must be configured (`SMTP_HOST` and the other `SMTP_` settings) before those emails can be delivered. In development, when mail is not configured, the forgot-password page shows the reset link so the flow can be tested. An Admin can still reset a password from *User & access management*. IT Admin can do so for Employee, Reporting Manager and IT accounts.
Each dashboard shows the modules that role can open and an **access matrix** (generated from the registry).
Try opening a page your role should not see (for example log in as HR and visit `/finance`) - you land on
"You do not have access", and the attempt is recorded in the audit log.

**Security notes**

- **Real people get their own accounts.** An Admin opens *User & access management* (`/modules/users`), clicks **Add user**, and shares the one-time temporary password privately. The person must choose their own password the first time they sign in. Admins can also change roles, reset passwords, deactivate and delete accounts there. Only a Super Admin assigns modules. Delete revokes sign-in and keeps the records. Every one of these actions appears in *Audit trail* (`/modules/audit`).
- Test users exist for development and demos. They must be **deactivated or deleted before real employees use the portal.**
- 5 wrong passwords lock an account for 15 minutes. If you lock a test user, run `npm run db:seed` to reset it.

## 9. Project structure

```
india-hrms-portal/
├─ docs/
│  ├─ MODULES.md               who builds which module, order, dependencies
│  ├─ BUILDING_A_MODULE.md     step-by-step guide with code examples
│  ├─ ENGINES.md               how to use notify() and the approvals engine from your module
│  ├─ DATABASE.md              every table, column and relation (with an ER diagram)
│  ├─ LEAVE.md                 leave management: policy decisions, ledger, how Admin sets it up
│  ├─ HANDOFF_ORG_MASTERS.md   note to Vaibhav: the interim org-masters module and what to keep stable
│  └─ HANDOFF_HOLIDAYS.md      note to Vaibhav: the interim holidays module and what to keep stable
├─ prisma/
│  ├─ schema/
│  │  ├─ _base.prisma          database connection + generator (do not edit)
│  │  ├─ identity.prisma       users + audit log (Mihir)
│  │  ├─ notifications.prisma  notifications + email outbox (Mihir)
│  │  ├─ approvals.prisma      approval requests + steps (Mihir)
│  │  ├─ org-masters.prisma    departments, designations, locations (Vaibhav; interim version by Mihir)
│  │  ├─ employees.prisma      employees + encrypted sensitive details (Mihir)
│  │  ├─ onboarding.prisma     onboarding templates, onboardings and their tasks (Mihir)
│  │  ├─ leave.prisma          leave types, balance ledger, leave requests (Mihir)
│  │  ├─ holidays.prisma       company holidays (Vaibhav; interim version by Mihir)
│  │  └─ <module>.prisma       ONE file per module (you add yours)
│  ├─ migrations/              generated database changes (committed, never hand-edited)
│  └─ seed.ts                  creates the 4 test users
├─ scripts/                    check-db.ts, rbac-smoke.ts, engines-integration.ts, employees-integration.ts, onboarding-integration.ts, leave-integration.ts
├─ public/                     static files (logo)
├─ src/
│  ├─ app/
│  │  ├─ login/                login page
│  │  ├─ (portal)/             everything after login, wrapped in the sidebar layout
│  │  │  ├─ admin/ hr/ finance/ staff/    role dashboards
│  │  │  ├─ modules/<key>/     <- MODULE SCREENS GO HERE
│  │  │  └─ forbidden/         "no access" page
│  │  └─ api/                  backend endpoints (auth, health, ...) - add yours in api/<key>/
│  ├─ components/              shared UI (AppShell, dashboards, LinkButton)
│  ├─ lib/                     shared foundation: db, auth, RBAC guards, audit (Mihir)
│  ├─ modules/
│  │  ├─ registry.ts           THE list of modules, owners and allowed roles
│  │  └─ <key>/                <- MODULE LOGIC GOES HERE (queries, actions, validation)
│  ├─ proxy.ts                 first-line login/role gate for every request
│  └─ theme.ts                 MUI theme
├─ .env.example                template for .env (placeholders only)
├─ docker-compose.yml          optional local PostgreSQL
└─ package.json
```

Backend and frontend live side by side: a screen in `src/app/(portal)/modules/<key>/page.tsx` calls code in
`src/modules/<key>/`, which uses the database through `src/lib/db.ts`.

## Git workflow (every day)

**Golden rules:** never work directly on `main`; one small branch per piece of work; pull before you start;
never commit `.env`.

```bash
# 1. Start the day: get the latest code
git checkout main
git pull origin main
npm install                      # only needed if package.json changed
npm run db:setup                 # only needed if someone added a migration

# 2. Make a branch for your task (name = feature/<module>-<what>)
git checkout -b feature/holidays-calendar

# 3. ...write code, test it in the browser...

# 4. Save your work in small commits
git status                       # see what changed
git add .
git commit -m "holidays: add list page and HR add form"

# 5. Check before you share
npm run lint && npm run typecheck && npm test && npm run build

# 6. Push your branch (first push of a branch)
git push -u origin feature/holidays-calendar
#    later pushes of the same branch:  git push

# 7. Open a Pull Request on GitHub: base = main, compare = your branch. Fill in the template.
#    Mihir reviews, you fix any comments (commit + push again), then it is merged.
```

**Commit messages:** start with the module, say what changed, present tense:
`leave: show balance on dashboard`, `org-masters: add department delete with confirmation`.

**Staying up to date while you work** (do this at least daily):

```bash
git fetch origin
git merge origin/main            # brings the latest main into your branch
```

If Git reports a **conflict**, open the marked files in Cursor (it highlights `<<<<<<<` sections), choose the right lines,
save, then `git add .` and `git commit`. In `prisma/migrations`, see the tip in
[docs/BUILDING_A_MODULE.md](docs/BUILDING_A_MODULE.md#common-problems). Ask if you are unsure - a quick question is cheaper than lost work.

**After your PR is merged:** `git checkout main && git pull origin main`, then delete the branch
(`git branch -d feature/holidays-calendar`) and start the next one.

## Building your module

Your assigned modules are listed in [docs/MODULES.md](docs/MODULES.md). To build one:

1. Read **[docs/BUILDING_A_MODULE.md](docs/BUILDING_A_MODULE.md)** - a worked example (Holiday calendar) covering the
   database table, validation, page, saving data, security checklist, tests and finishing.
2. Look at the module's entry in `src/modules/registry.ts`: its `roles` say who may open it.
3. Work only in your module's folders and follow the ownership rules in MODULES.md. If you need something from the other
   developer's module, open a GitHub issue instead of editing their files.
4. Every page and API must check access on the server (`requireModule(...)`, `withModule(...)`). The login-protected shell
   already exists; access to **your** module is checked by you, in your page.
5. Test your screens as **every** role, on desktop and on a phone-sized window.
6. Finish with the commands in [Git workflow](#git-workflow-every-day) and open a pull request.

### Building with Cursor (so everyone's modules look and behave the same)

This repository ships instructions that Cursor loads automatically, so your AI assistant works to the same standards as
the one that built the first modules:

- `.cursor/rules/hrms-standards.mdc` - always-on rules: stack, folder layout, security, design system, IST and company
  policy facts, database safety, git workflow and the definition of done.
- `AGENTS.md` - the reading order and non-negotiables for any AI assistant.

How to start:

1. Open the project folder in Cursor (File > Open Folder) after `git pull origin main`. Check in Cursor Settings > Rules
   that **hrms-standards** shows as active.
2. Start every module with a prompt like this, replacing the module key:

   > Build the `wfh` module (Work-from-home requests). First read `src/modules/registry.ts`, `docs/MODULES.md`,
   > `docs/BUILDING_A_MODULE.md` and `docs/ENGINES.md`, and use the `leave` module as the template for structure, design
   > and approval flow. Follow `.cursor/rules/hrms-standards.mdc`. Work on a `feature/wfh-requests` branch, use the local
   > database only, write unit tests, run lint, typecheck, test, build and `test:rbac`, and update the docs.

3. When the assistant is unsure about a company rule, let it write the assumption into the module doc and mention it in
   the pull request. Do not let it invent policy silently.
4. Do not edit or delete `.cursor/rules/` or `AGENTS.md` in a module pull request. If a rule seems wrong, ask Mihir.

## Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the app (frontend + backend) on http://localhost:3000 |
| `npm run build` / `npm start` | Production build / run it (use only to test a release build) |
| `npm run lint` | Check code style problems |
| `npm run typecheck` | Check TypeScript errors |
| `npm test` | Unit tests |
| `npm run test:rbac` | Role access test against the running app |
| `npm run test:engines` | Integration test of the approvals and notifications engines against your **local** database (refuses any non-local `DATABASE_URL`) |
| `npm run test:employees` | Integration test of the Employee master (encryption at rest, masks, tamper checks, approval resolver) against your **local** database (refuses any non-local `DATABASE_URL`; uses a throw-away key) |
| `npm run test:onboarding` | Integration test of onboarding (templates, due dates, owners, notifications, My tasks scoping, completion rules, reminders) against your **local** database (refuses any non-local `DATABASE_URL`) |
| `npm run test:wfh` | Integration test of work-from-home requests (apply, manager then HR approve, overlap and past dates refused, cancel) against your **local** database |
| `npm run test:leave` | Integration test of leave (apply, approvals, ledger debit, cancel and reversal, insufficient balance, approval race, idempotent grants, monthly accruals and carry-forward, pro-rata, holidays, and the SolidCAM policy rules: loader, accrual cap, Annual and Casual Leave, no clubbing, event leave, HR exceptions, interns) against your **local** database (refuses any non-local `DATABASE_URL`; leaves no rows except the policy leave types it loads) |
| `npm run onboarding:reminders` | Announce onboarding tasks that are due today (each task once). Optional: the portal also does this by itself while people use it |
| `npm run secret` | Print a random secret for `AUTH_SECRET` |
| `npm run secret:field` | Print a new random `FIELD_ENCRYPTION_KEY` (see above) |
| `npm run db:setup` | Apply all migrations, regenerate the Prisma client, and seed the test users |
| `npm run db:migrate:deploy` | Apply existing migrations only |
| `npm run db:migrate:dev -- --name <what>` | Create a **new** migration after editing a `.prisma` file (local DB only) |
| `npm run db:generate` | Regenerate the Prisma client. Runs on `npm install`, but **you must run it yourself after `db:migrate:dev`** or after pulling someone's schema change |
| `npm run db:seed` | (Re)create the four test users and reset their passwords |
| `npm run db:studio` | Open a visual database browser |
| `npm run db:check` | Test the database connection |
| `npm run build:webhosting` | Standalone build used by `deploy/webhosting/build-bundle.sh` for the Hetzner webhosting bundle |
| `npm run users:remove-test [-- --yes]` | Lists (and with `--yes` deletes) the `@hrms.test` demo accounts; refuses unless a real active Admin exists |
| `npm run admin:create -- --email X --name "Y" [--reset]` | Create the first (or a replacement) Admin and print a one-time temporary password; `--reset` re-enables an existing person. Used in production, see docs/DEPLOYMENT.md |
| `npm run user:create-linked -- --email X --name "Y" --role HR\|STAFF [--manager-email Z] [--reset]` | Create a real HR/Staff login **and** a linked employee record (so Attendance / Leave work). Seeds a basic department, designation and location when the live DB has none. Prints a one-time temporary password. |

## Rules we follow

- **No secrets in Git.** Not in code, not in `.env.example`, not in README or issues. Passwords, keys and server details go
  in `.env` or are shared privately.
- **Access is checked on the server**, always. Hiding a menu item or button is only cosmetic.
- **Validate input** on the server with zod. Never trust the browser.
- **Personal data is sensitive** (salary, ID numbers, documents). Show it only to roles that need it, and never print
  it to logs.
- **Audit sensitive actions** with `logAudit(...)`.
- **MUI only** for the UI. Keep screens responsive.
- **Small pull requests** (one module or one feature) are reviewed quickly.

## Troubleshooting

| Symptom | What to do |
|---|---|
| `AUTH_SECRET is missing, too short, or still the placeholder` | Do step 5: run `npm run secret` and paste the result into `.env`. Restart `npm run dev`. |
| `DATABASE_URL is not set` | You have no `.env` file. Do step 5. |
| `P1001 Can't reach database server` / `ECONNREFUSED` | PostgreSQL is not running. Option A: start Docker Desktop and run `docker compose up -d`. Option B: start the PostgreSQL service. |
| `password authentication failed` | The user/password in `DATABASE_URL` is wrong, or a special character is not URL-encoded. |
| `Cannot find module '@/generated/prisma/client'` | Run `npm run db:generate`. |
| `The table ... does not exist` | Run `npm run db:setup`. |
| `Property '<model>' does not exist on type 'PrismaClient'` | The Prisma client is out of date: run `npm run db:generate`. |
| `Port 3000 is already in use` | Stop the other program, or run `npx next dev -p 3100` and open http://localhost:3100 (update `APP_URL`). |
| Login says "Invalid email or password" for a test user | Run `npm run db:seed` (it resets test users and unlocks them). |
| Page changes not showing | Hard-refresh the browser (Ctrl + Shift + R); if still stuck stop the app, delete the `.next` folder, run `npm run dev`. |
| `Prisma Migrate could not create the shadow database` | Your DB user needs `CREATEDB` (Option B, step 2), or you are pointed at the shared server DB - switch `DATABASE_URL` back to your local one. |
| `git push` is rejected | Someone pushed first. `git fetch origin && git merge origin/main`, fix conflicts, push again. Never force-push. |
| Anything else | Copy the **exact** error text (hide secrets) and message Mihir with what you were doing. |

## Deployment

**Primary option: the existing Hetzner Webhosting account.** The portal is built into a self-contained bundle
(`npm run build:webhosting`, `bash deploy/webhosting/build-bundle.sh`), uploaded with `bash deploy/webhosting/deploy.sh`
and run by the Node.js menu of konsoleH. The step-by-step guide, including the konsoleH and DNS clicks, updates,
rollback and troubleshooting, is **[docs/DEPLOYMENT_HETZNER_WEBHOSTING.md](docs/DEPLOYMENT_HETZNER_WEBHOSTING.md)**.

**Alternative: a small VPS.** The production site at **https://team.solidcam.in** can instead run on a small Linux VPS (Ubuntu 24.04, 2 GB RAM):
Caddy (automatic HTTPS) in front of the Next.js app, run by systemd, with a local PostgreSQL and nightly backups.
Everything is scripted in `deploy/` and explained step by step in **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**
(server, DNS, GitHub token, `deploy/setup-server.sh`, updates, backups, recovery). Production starts with an empty
database and one real Admin created with `npm run admin:create`; the shared dev database and test users are never used there.
Developers do not need to deploy anything.
