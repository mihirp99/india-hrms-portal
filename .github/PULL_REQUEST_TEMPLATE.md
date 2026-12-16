## What does this PR do?

<!-- One or two sentences. Which module? Example: "Holiday calendar: HR can add holidays, everyone can view them." -->

Module key(s): `...`

## Checklist

- [ ] I only changed folders of modules I own (see docs/MODULES.md)
- [ ] Page / API / action checks access (`requireModule`, `withModule`, role check on writes)
- [ ] Input is validated on the server (zod)
- [ ] No secrets, passwords or `.env` files in the diff
- [ ] `npm run lint`, `npm run typecheck`, `npm test` and `npm run build` pass
- [ ] I tried the screen as every role (Admin, HR, Finance, Staff)
- [ ] Database change? One migration folder, created with `npm run db:migrate:dev -- --name ...`
- [ ] Registry `status` updated for my module (`in-progress` / `live`); `roles` unchanged (or Mihir asked to review)

## Screenshots (for screens)

<!-- Drag in a desktop and a mobile screenshot. -->
