# Handoff: Organisation masters (`org-masters`), for Vaibhav

**From:** Mihir  **To:** Vaibhav  **Module:** `org-masters` (yours)

## What happened

The Employee master (`employees`, mine) cannot exist without Departments, Designations and Locations: every employee points at one of each.
When I started it, `org-masters` had not been pushed to GitHub `main`, so rather than block on it I **seeded a minimal, working version** of your module.
It is small on purpose and it is yours: extend it, restyle it, replace the screens, as long as you keep the contract below.

## What exists today

| Part | Where | What it does |
|---|---|---|
| Database | `prisma/schema/org-masters.prisma` | `Department`, `Designation` (id, name unique, code unique, isActive, createdAt, updatedAt) and `Location` (id, name unique, isActive, address optional, createdAt, updatedAt). Tables `departments`, `designations`, `locations` |
| Migration | `prisma/migrations/20261216120000_add_org_masters_and_employees/` | One additive migration that creates both the org-master tables and the employee tables (they reference each other, so they are in one file) |
| Logic | `src/modules/org-masters/` | `schema.ts` (zod, pure), `actions.ts` (server actions), `queries.ts`, `org-masters.test.ts` |
| Screens | `/modules/org-masters` (`src/app/(portal)/modules/org-masters/`) | Tabs for departments, designations and locations. List with the number of employees using each value; add; edit; deactivate / reactivate; delete only while nothing uses it |
| Access | `src/modules/registry.ts` | `org-masters` is `live`, owner `vaibhav`, roles Admin and HR. Every action starts with `requireModule("org-masters")` |
| Audit | `org.<kind>.created / updated / activated / deactivated / deleted` | Written for every change, names only |
| Employee side | `src/modules/employees/` | The employee form lists active values only, the employee list filters by them, and employees keep a value that was deactivated later |

Behaviour you may want to know: names and codes must be unique (the screen also treats `engineering` and `Engineering` as the same name), codes are stored in upper case, a value that employees use
cannot be deleted (the screen hides Delete and the foreign key is `ON DELETE RESTRICT` as a second line of defence), and "deactivate" is the normal way to retire a value.

## The contract (please keep stable)

1. Model names `Department`, `Designation`, `Location`; table names `departments`, `designations`, `locations`; the column names above.
2. The back-link line `employees Employee[]` on each model in `org-masters.prisma` (Prisma needs both sides of the relation). Keep it when you restyle the file.
3. `isActive` semantics: inactive values are hidden from new choices but stay valid on existing employees.
4. Do not edit the migration above (it is already applied on the shared and live database). Add new columns with a **new, additive** migration.

You may add columns, new masters (for example grades or cost centres), validation, import/export, a nicer UI, and pagination. If you rename anything in the contract, tell me first: the Employee master, and later onboarding, directory and payroll, depend on it.

## Not done on purpose

No CSV import, no ordering or hierarchy of departments, no per-department head, no pagination (these lists are short), no bulk actions.

---

## GitHub-issue-style note (copy into an issue if you like)

**Title:** org-masters: take over the interim module and keep the contract stable

**Body**

- [ ] Read this file and `prisma/schema/org-masters.prisma`.
- [ ] Open `/modules/org-masters` as Admin or HR and try add, edit, deactivate, and delete (delete only works for a value no employee uses).
- [ ] Decide what you want to extend (the "Not done on purpose" list is a good start). Work on a branch `feature/org-masters-<what>` and open a PR as usual.
- [ ] Keep model, table and column names and the `employees Employee[]` back-links unchanged. Use a new additive migration for any schema change.
- [ ] Update `docs/DATABASE.md` (table section and the Mermaid diagram) if you change tables.
- [ ] When you consider the module yours and finished, edit its `description` in `src/modules/registry.ts` to drop the word "interim" and tell Mihir.

**Why this exists:** the Employee master was not blocked on this module, so the minimum version was seeded by Mihir (module owner is still Vaibhav in the registry).
