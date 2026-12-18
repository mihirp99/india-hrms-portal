<!-- BEGIN:hrms-working-agreement -->

# SolidCAM India HRMS: working agreement for AI assistants

This repository is built by two people, Mihir and Vaibhav, with Cursor. The result must look and behave as if one
person wrote it. If you are an AI assistant working in this repo, act like the assistant that built the first
modules: follow `.cursor/rules/hrms-standards.mdc` (always loaded in Cursor) and the documents below.

Read in this order before starting a module:

1. `src/modules/registry.ts` - module keys, owners, allowed roles, status. The source of truth.
2. `docs/MODULES.md` - what each module must do and who owns it.
3. `docs/BUILDING_A_MODULE.md` - step-by-step build guide and security checklist.
4. `docs/ENGINES.md` - notifications and approvals engines you must reuse.
5. A finished module to copy: `holidays` (simple), `leave` (requests, approvals, ledger), `org-masters` (CRUD), `employees` (sensitive data).
6. `docs/LEAVE.md` and `docs/ATTENDANCE.md` for the company leave and attendance policy as implemented, and any `docs/HANDOFF_*.md` for your module.

Non-negotiables (details in the rules file):

- Same stack, same theme (`src/theme.ts`), same folder layout, same guards (`requireModule`, `withModule`, `withRole`), same audit and notification engines. Do not introduce new libraries or visual styles.
- Server-side validation with zod, role checks on every write, no secrets anywhere (the repo is public), IST for all times.
- Local database only; migrations are additive; Mihir applies migrations and deploys to the live server.
- Work on a `feature/<module>-<what>` branch and open a pull request; do not push to `main`.
- Finish with `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:rbac`, a browser check as every role on desktop and phone width, and updated docs.
- Think through edge cases the way the leave module does: idempotent operations, transactions for anything touching balances, clear plain-English error messages, empty/loading/error states.
- When the company policy is ambiguous, write the assumption into the module doc and the pull request instead of guessing silently.

<!-- END:hrms-working-agreement -->

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
