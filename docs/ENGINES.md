# The shared engines: notifications and approvals

Two modules are not "features" on their own. They are **engines** that leave, attendance regularisation, work from
home (and later expenses and onboarding) plug into. Both are built and live, owned by Mihir. This page is for anyone
(Mihir or Vaibhav) who builds a module that needs to **tell someone something** or **get something approved**.

> You never write your own bell, email code or approve/reject screens. You call the engines below, and they handle
> sequencing, notifications, email, audit logging and permissions.

| You want to... | Call | Where |
|---|---|---|
| Show an alert in the bell and optionally email someone | `notify({...})` | `src/modules/notifications/service.ts` |
| Send one plain email | `sendEmail({...})` | same file |
| Start an approval (leave, WFH, ...) | `createApproval({...})` | `src/modules/approvals/service.ts` |
| Apply the business result when it is approved/rejected/cancelled | `registerApprovalHandler(typeKey, {...})` | `src/modules/approvals/handlers.ts` |
| Ask "who approves this?" | `resolveApprovers(typeKey, requesterId)` | `src/modules/approvals/resolver.ts` |

All of these are **server only** (`import "server-only"`): call them from server actions, API routes or server code, never from a client component.

---

## 1. Notifications and email

### `notify()`

```ts
import { notify } from "@/modules/notifications/service";

await notify({
  userId: employee.userId,            // or userIds: [id1, id2, ...]
  type: "wfh.reminder",               // short lowercase key: letters, digits, "." "_" "-"
  title: "Work from home starts tomorrow",
  body: "Your request for 17 Dec was approved.",
  linkPath: "/modules/wfh",           // optional, an INTERNAL path only
  email: true,                        // optional, default false: also send an email
});
```

- Creates one in-portal notification per user. It shows in the bell (unread badge, latest 5) and on `/modules/notifications`.
- With `email: true` it also queues one email per ACTIVE user and sends it after the response, so a slow mail server never slows the page.
- **It never throws.** A bad link, an unknown user or an unreachable mail server is logged and swallowed, so it can never break leave or approvals. It returns `{ notified, emailsQueued }`.
- `linkPath` must be a same-site path such as `/modules/leave/123`. Anything else (`https://...`, `//host`, backslashes, spaces) is **dropped** (the notification is still created, without the link) and logged. The same check runs again when the link is rendered.
- Notifications are private: users only ever read, and mark as read, **their own**.
- Keep `title` short (max 160 chars) and `body` plain text (max 2000). Do not put secrets or personal data you do not need in either: they are stored and may be emailed. **Never put a password in a notification or email.**

### `sendEmail()`

```ts
import { sendEmail } from "@/modules/notifications/service";

const result = await sendEmail({ toEmail: "person@example.com", subject: "Hello", text: "Plain text body", html: "<p>Optional HTML</p>" });
// result.status is "SENT", "SKIPPED" (no SMTP configured), "FAILED" (see result.error) or "ERROR". It never throws.
```

For branded HTML + text use `renderEmail({ title, body, linkPath, appUrl, recipientName })` from `email-template.ts` (this is what `notify()` uses).

### How email is delivered

Every email is first written to the **email outbox** table, then sent through SMTP (`nodemailer`) and updated to `SENT` or `FAILED` (with a short error that never contains credentials).

| Variable | Meaning |
|---|---|
| `SMTP_HOST` | Mail server, for example `smtp.office365.com`. Empty = email is off. |
| `SMTP_PORT` | `587` (STARTTLS, usual), `465` (TLS from the start) or `25`. |
| `SMTP_USER` / `SMTP_PASSWORD` | Mail account login (empty if the server needs none). Secrets: only in `.env` on the server. |
| `SMTP_FROM` | Sender, for example `SolidCAM India HRMS <hrms@solidcam.in>`. Empty = email is off. |
| `SMTP_SECURE` | `true` for port 465, `false` for 587/25. Empty = guessed from the port. |
| `APP_URL` | Public address used for the button in emails, for example `https://team.solidcam.in`. |

**If SMTP is not configured, nothing breaks:** each email is recorded as `SKIPPED` (and logged with `console.info` outside production). Admins see
every email, its status and any error on **Notifications > Email outbox** (`/modules/notifications/outbox`, Admin only), can **retry** a failed or skipped one, and can
**send a test email to themselves** to check the settings.

---

## 2. Approvals

An approval is one **request** with one or more **steps**, decided strictly in order. Each step is either **one named person** or **anyone holding a role** (HR, Finance, ...).

### The rules the engine enforces (you do not have to)

- Nobody can approve or reject **their own** request, whatever their role (an Admin neither).
- Only the **nominated approver** of the *current* step can decide it: the named person, or anyone with the step's role. An **Admin can override** any step; this is recorded on the step ("Admin override") and in the audit trail.
- Steps are **sequential**: step 2 cannot be decided before step 1 is approved. A rejection at any step ends the request and skips the remaining steps.
- A **comment is required to reject** (the requester sees it). It is optional to approve.
- Decided requests are **immutable**. Only the requester (or an Admin) can **cancel**, and only while it is pending.
- Every change runs in a **database transaction** with a guard against double decisions: two people (or one impatient double-click) cannot both decide the same step; the second gets "someone else has just decided this request".
- Every action is **audit-logged** (`approval.created`, `approval.step_approved`, `approval.approved`, `approval.rejected`, `approval.cancelled`). The audit detail holds the type, step number and whether it was an override, never the comment text.
- The next approver is notified (in the portal and by email) when a request is created or advances; the requester is notified when it is finally approved, rejected, or cancelled by someone else. Approvers waiting on a request are told when it is withdrawn.

### Step 1: register a handler for your request type

A handler tells the engine what approval **means** for your module. The real, working example is `src/modules/leave/approval-handler.ts` (Leave management): its `onApproved` locks the employee, re-checks the balance and writes the ledger rows in the same transaction. The simplified version below shows the shape:

```ts
import { registerApprovalHandler } from "@/modules/approvals/handlers";

registerApprovalHandler("leave", {
  label: "Leave",                         // shown in filters and chips
  async onApproved({ request, tx }) {
    // Runs INSIDE the decision's transaction. Use `tx`, not the global `db`.
    await tx.leaveRequest.update({ where: { id: request.subjectId }, data: { status: "APPROVED" } });
    // ...write the leave ledger entry here too, so approval and balance can never disagree.
  },
  async onRejected({ request, tx }) {
    await tx.leaveRequest.update({ where: { id: request.subjectId }, data: { status: "REJECTED" } });
  },
  async onCancelled({ request, tx }) {
    await tx.leaveRequest.update({ where: { id: request.subjectId }, data: { status: "CANCELLED" } });
  },
  describe(request) {
    const p = request.payload as { from: string; to: string; days: number };
    return {
      details: [
        { label: "Dates", value: `${p.from} to ${p.to}` },
        { label: "Working days", value: String(p.days) },
      ],
      linkPath: `/modules/leave/${request.subjectId}`,   // optional "Open the related record" button (internal path only)
    };
  },
});
```

Then add **one line** to `src/modules/approvals/register.ts` (this file is the list of handlers the engine loads):

```ts
import "@/modules/leave/approval-handler";
```

Rules for handlers:

- `onApproved` / `onRejected` / `onCancelled` run in the **same transaction** as the decision. If one throws, the whole decision is rolled back and the approver sees "The decision could not be saved. Nothing was changed." So the approval and your business data can never get out of step.
- To **refuse** an approval with a message the approver can read (for example "Not enough Casual leave left"), throw `HandlerRefusal` (exported from `handlers.ts`). The decision is rolled back exactly as for any other error, but the approver sees your message instead of the generic one. Leave uses it when a balance changed after the request was sent.
- `cancel()` lets the requester and Admins cancel a pending request. A module may name extra roles that can cancel on the requester's behalf with `cancel({ requestId, actorId, allowRoles: ["HR"] })`; Leave passes HR so HR can withdraw someone's pending leave.
- Do not send email from a handler. The engine already notifies everyone involved. Do not call `createApproval` from a handler.
- Your handler file must import **only** `handlers.ts` (not `service.ts`), otherwise you create an import cycle.
- A type key is lowercase letters, digits, `_` or `-`. Registering the same key twice replaces the earlier handler. `createApproval` refuses a type that has no handler, so approvals can never be approved without their business effect being applied.
- `describe()` returns plain text only. It is rendered escaped.

### Step 2: create the approval from your module

```ts
import { createApproval } from "@/modules/approvals/service";
import { resolveApprovers } from "@/modules/approvals/resolver";

// inside your server action, after you saved the leave request itself:
const steps = await resolveApprovers("leave", user.id);            // default: [{ approverRole: "HR" }]
const { id: approvalId } = await createApproval({
  typeKey: "leave",
  subjectType: "leave_request",
  subjectId: leaveRequest.id,          // the id of YOUR record; one pending approval per subject
  requesterId: user.id,
  title: "Annual leave, 22-24 Dec",
  summary: "3 days of annual leave from 22 Dec to 24 Dec 2026.",
  payload: { from: "2026-12-22", to: "2026-12-24", days: 3 },   // optional JSON for describe(); no secrets
  steps,
});
// optionally store approvalId on your record to link to /modules/approvals/<approvalId>
```

`createApproval` **throws `ApprovalError`** with a plain-English message for programming mistakes (unknown type, no steps, requester named as their own approver, a step nobody can approve, a duplicate pending request). Catch it in your action and show the message.

You can also pass steps by hand: `steps: [{ approverUserId: managerUserId }, { approverRole: "HR" }]`.

### Step 3 (optional): decide who approves

`resolveApprovers(typeKey, requesterId)` returns the steps for a request type. **Default: one step, anyone with the HR role.**

**Reporting manager (live):** the Employee master (`src/modules/employees/approver-resolver.ts`) registers a resolver for the request types
`sample`, `leave`, `wfh` and `regularisation`. For those types `resolveApprovers(typeKey, requesterId)` returns

1. the requester's **reporting manager**, when that manager has a portal login that is active and has not exited, then
2. **anyone with the HR role**.

It falls back to HR only (the default) when the requester has no employee record linked to their login, has no reporting manager, or the manager cannot approve
(no login, locked or deactivated, exited, or is the requester). Types that are not in the list keep the default: one HR step. Nothing needs to change in your module:
it calls `resolveApprovers` as shown above and gets the right steps. The pieces are:

- `findReportingManager(requesterUserId)` in `src/modules/employees/reporting.ts` returns the manager (name, status, login) for "your manager" labels.
- `buildApprovalSteps` in `src/modules/employees/rules.ts` is the pure rule (unit-tested in `rules.test.ts`).
- The list is `REPORTING_MANAGER_APPROVAL_TYPES` in `approver-resolver.ts`. **To opt a new request type in**, add its key there. **To opt a type out**, call
  `registerApproverResolver(typeKey, defaultResolver)` from your module after that file has loaded, or pass explicit steps to `createApproval`.
- The resolver is loaded by `src/modules/approvals/register.ts`, next to the type handlers, so it is active wherever approvals are.
- Try it: link a login to an employee, give them a reporting manager who also has a login, and choose **Reporting manager, then HR** in "Create sample approval request".

The extension point itself is unchanged for other modules:

```ts
import { registerApproverResolver } from "@/modules/approvals/resolver";

// A module can still register its own rule for its own type key.
registerApproverResolver("my-type", async ({ requesterId }) => [{ approverRole: "FINANCE" }]);
```

If nobody except the requester holds a step's role (for example the only HR person asks for leave), the request goes to the Admins, who can override.

### What the user sees

`/modules/approvals` (HR and Finance). Staff decide from the leave, work-from-home or regularisation request:

- **To approve**: requests waiting for me, with Approve / Reject (reject asks for a reason and confirms) and a details page.
- **My requests**: my own requests with a step-by-step status and a Cancel button while pending.
- **All requests** (HR only): every request with filters (status, type, search) and pagination. The tab does not exist for Finance, and asking for it by URL falls back to To approve.
- **Request details** (`/modules/approvals/<id>`): steps, who decided, comments and times in IST. Only the requester, Admin, HR and the request's approvers can open it; everyone else gets "not found". Staff who open an old Approvals link are sent to the leave, work-from-home or regularisation page.

The sidebar badge and the bell show what is waiting.

### Try it without leave or WFH: the sample request

On **All requests**, an **Admin** sees **Create sample approval request** (demo only). It creates a request of the built-in `sample` type
(handler in `src/modules/approvals/sample-handler.ts`, which does nothing when decided) with one step (HR), two (HR, then Finance) or, when the Admin has an employee record, the requester's reporting manager then HR. Sign in as HR and Finance with the test
accounts to approve or reject it, then check the bell, the email outbox and the audit trail. It has no business effect. It is Admin-only on the server, not just hidden.

### Reading approvals from your own screens

```ts
import { get, listMine } from "@/modules/approvals/service";
const detail = await get(approvalId, { id: user.id, role: user.role });   // null if the viewer may not see it
const mine = await listMine({ id: user.id, role: user.role }, { page: 1 });
```

Every query is scoped to the viewer you pass, so you cannot accidentally leak other people's requests.

---

## 3. Testing your integration

- **Unit tests** (no database): `npm test`. The pure rules are in `src/modules/approvals/rules.ts` and have their own tests; copy that style for your handler logic (keep it free of `server-only` imports so `tsx --test` can load it).
- **Engine integration test** (local database, create/delete rows): `npm run test:engines`. It refuses to run unless `DATABASE_URL` points at your own computer.
- **Click-through**: create a sample request as Admin, approve and reject it as HR, watch the bell. Then do the same for your own request type.
