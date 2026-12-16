# Building a module, step by step

This guide walks through adding one module. We use **Holiday calendar** (`holidays`) as the running example.
Replace `holidays` with your module's `key` from [MODULES.md](MODULES.md).

> Always read the module's entry in `src/modules/registry.ts` first. Its `roles` list is the
> source of truth for who may open it.

## 0. Start a branch

```bash
git checkout main
git pull origin main
git checkout -b feature/holidays-calendar
```

See the Git workflow in the [README](../README.md#git-workflow-every-day).

## 1. Mark the module as in progress

In `src/modules/registry.ts`, find your module and change `status: "planned"` to `status: "in-progress"`.
Do not change anything else on that line (especially not `roles`).

## 2. Database table (Prisma)

Create **your own** schema file: `prisma/schema/holidays.prisma`. Prisma reads every `.prisma` file in that folder.

```prisma
model Holiday {
  id          String   @id @default(uuid()) @db.Uuid
  name        String
  date        DateTime @db.Date
  description String?
  isOptional  Boolean  @default(false)

  createdById String   @db.Uuid
  createdBy   User     @relation(fields: [createdById], references: [id])
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  @@index([date])
  @@map("holidays")
}
```

Rules of thumb:

- Table names are plural, lower case, set with `@@map("holidays")`.
- Use `String @id @default(uuid()) @db.Uuid` for ids, like the existing tables. **Any column that points at a user (or at another
  table's id) must also be `@db.Uuid`**, otherwise the migration fails with "incompatible types: text and uuid".
- Link to people with `User` (`createdBy`). Prisma requires a matching back-link, so add **one line** to the `User`
  model in `prisma/schema/identity.prisma`, for example `holidays Holiday[]`. That one line is the only edit you
  may make in that file; mention it in the PR.
- Never store passwords, tokens or anything secret in your tables.

Create the migration on your **local** database (see the README for local DB setup):

```bash
npm run db:migrate:dev -- --name add_holidays
```

This creates a folder under `prisma/migrations/` and updates your local database. **Then regenerate the typed client** -
Prisma does not do it for you:

```bash
npm run db:generate
```

(If you skip this, TypeScript says `Property 'holiday' does not exist on type 'PrismaClient'`.) Commit the new migration folder.
**One migration per pull request.** Never edit a migration that has already been merged - create a new one instead.
**Never run `db:migrate:dev` against the shared server database.** Mihir applies merged migrations there
with `npm run db:migrate:deploy`.

## 3. Logic: queries and validation

Put database access and validation in `src/modules/holidays/`, not inside the page. Example
`src/modules/holidays/queries.ts`:

```ts
import "server-only";
import { db } from "@/lib/db";

export async function listHolidays(year: number) {
  return db.holiday.findMany({
    where: { date: { gte: new Date(`${year}-01-01`), lt: new Date(`${year + 1}-01-01`) } },
    orderBy: { date: "asc" },
  });
}
```

And `src/modules/holidays/schema.ts` for input validation with zod (validate on the **server**, always):

```ts
import { z } from "zod";

export const holidayInput = z.object({
  name: z.string().trim().min(2, "Enter a name.").max(120),
  date: z.coerce.date(),
  description: z.string().trim().max(500).optional(),
  isOptional: z.coerce.boolean().default(false),
});
```

## 4. The screen (page)

Create `src/app/(portal)/modules/holidays/page.tsx`. A folder with a real name automatically wins over the generic
"not built yet" placeholder page.

**The first line of every module page must check access.**

```tsx
import { requireModule } from "@/lib/auth/dal";
import { listHolidays } from "@/modules/holidays/queries";
import Typography from "@mui/material/Typography";

export default async function HolidaysPage() {
  await requireModule("holidays"); // redirects to /login or /forbidden. Use `const user = ...` if you need the user.
  const holidays = await listHolidays(new Date().getFullYear());

  return (
    <>
      <Typography variant="h4" component="h1">Holiday calendar</Typography>
      {/* MUI table / cards here. Show the "Add holiday" button only to ADMIN or HR (check user.role). */}
      <pre>{JSON.stringify(holidays.length)}</pre>
    </>
  );
}
```

UI guidelines:

- Use **MUI components** (`@mui/material`). Do not add another UI library.
- Pages are Server Components by default and can talk to the database directly. A file that needs
  `useState`, `onClick`, etc. starts with `"use client"` - keep those small (a form, a dialog) and
  pass data in as props.
- For links that look like buttons, use `LinkButton` from `src/components/LinkButton.tsx`
  (not `<Button component={Link}>` inside a Server Component - it fails to build).
- Include the three states: **empty** ("No holidays added yet"), **loading** where it matters, and **errors** (friendly message).
- It must look fine on a phone. Test with the browser's device toolbar.
- Wide tables: wrap in `<TableContainer>` so they scroll sideways instead of breaking the page.

## 5. Saving data: Server Actions (forms) or API routes

**Server Action** (simplest for forms). Create `src/modules/holidays/actions.ts`:

```ts
"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";
import { holidayInput } from "./schema";

export async function createHoliday(_prev: unknown, formData: FormData) {
  const user = await requireModule("holidays");
  if (user.role !== "ADMIN" && user.role !== "HR") return { error: "Only HR can add holidays." };

  const parsed = holidayInput.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const created = await db.holiday.create({ data: { ...parsed.data, createdById: user.id } });
  await logAudit({ userId: user.id, action: "holiday.create", entity: "holiday", entityId: created.id });

  revalidatePath("/modules/holidays");
  return { ok: true };
}
```

**API route** (when something outside the page needs JSON). `src/app/api/holidays/route.ts`:

```ts
import { NextResponse } from "next/server";
import { withModule } from "@/lib/auth/api";
import { listHolidays } from "@/modules/holidays/queries";

export const GET = withModule("holidays", async () => {
  return NextResponse.json({ holidays: await listHolidays(new Date().getFullYear()) });
});
```

### Security checklist (every module, every time)

- [ ] The page calls `requireModule("<key>")`; every API route uses `withModule` / `withRole`; every Server Action starts with `requireModule`.
- [ ] Write actions also check the **role** (for example only HR can add holidays). Hiding a button is not security.
- [ ] All input is validated with zod on the server.
- [ ] "My own data" screens filter by `user.id` on the server - never trust an id coming from the browser.
- [ ] Never `select` or return `passwordHash`. Never log passwords or tokens.
- [ ] Sensitive actions (create / change / delete) call `logAudit(...)`.
- [ ] No secrets in code. Config goes in `.env` (and `.env.example` as a placeholder).

## 6. Tests

- Pure logic (validation, calculations) -> unit tests with Node's test runner: `src/modules/holidays/holidays.test.ts`,
  run with `npm test`. See `src/modules/registry.test.ts` for the style.
- Access control -> run `npm run test:rbac` with the app running. If you add a **new** page that has its own
  rules beyond the registry, add a check to `scripts/rbac-smoke.ts`.
- Click through your screens as **each role** using the test logins in the README and confirm:
  allowed roles see it, other roles land on "You do not have access".

## 7. Finish

```bash
npm run lint
npm run typecheck
npm test
npm run build        # must pass before you open a PR
```

Then set `status: "live"` for your module in the registry **only when it is complete and merged**, commit, push, and
open a pull request using the template. Mihir reviews and merges; after merge Mihir applies your migration to the
shared database.

## Common problems

| Problem | Fix |
|---|---|
| `Cannot find module '@/generated/prisma/client'` | Run `npm run db:generate` (it also runs on `npm install`). |
| `Property 'holiday' does not exist on type 'PrismaClient'` | You changed a `.prisma` file but did not regenerate: `npm run db:generate`. |
| `migrate dev` says a migration is "applied to the database but missing from the local migrations directory" | Your local DB has a migration you later deleted (or you switched branches). It is your private database, so recreate it: Docker `docker compose down -v && docker compose up -d`, then `npm run db:setup`. Never do this to the shared server database. |
| `Table ... does not exist` | You have not applied the migrations to your local DB: `npm run db:migrate:deploy`. |
| Build error mentioning "Functions cannot be passed directly to Client Components" | You passed a function (for example `component={Link}`) from a Server Component. Use `LinkButton` or move that bit into a `"use client"` file. |
| Your page shows "not built yet" | The folder name must equal the module `key` exactly: `src/app/(portal)/modules/<key>/page.tsx`. |
| Merge conflict in `prisma/migrations` | Two people created migrations from the same starting point. Pull `main`, delete your migration folder, run `db:migrate:dev` again. Ask Mihir if unsure. |
