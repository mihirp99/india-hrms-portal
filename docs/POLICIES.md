# Policies & acknowledgment

Module key: `policies`. Owner: **Vaibhav**. Roles: everyone may open it; only **Admin** and **HR** may create, upload, publish or deactivate.

## What it does

- HR creates a policy (title and optional short description).
- HR uploads a **PDF** as a new **version**. New versions start as **drafts** (visible only to Admin and HR).
- Publishing a draft makes it the **latest published version**. Every **ACTIVE** portal user must open the PDF and press **I have read and acknowledge**.
- A newer published version means people must acknowledge again. Older acknowledgment rows stay for history.
- Deactivating a policy removes it from the “needs acknowledgment” list; Admin and HR can still open it for history.

## Screens

| Path | Who | What |
|---|---|---|
| `/modules/policies` | all | List with filters: Needs acknowledgment, All, Manage (Admin/HR) |
| `/modules/policies/<id>` | all | Details, PDF open/download, acknowledge; Admin/HR manage actions |
| `/api/policies/<versionId>/file` | all (drafts: Admin/HR) | Streams the PDF (never under `public/`) |

## Storage

PDF files live on disk under `<UPLOADS_DIR or ./uploads>/policies/<policyId>/<versionId>.pdf` (gitignored). Only PDF, maximum **10 MB**. The authenticated file route is the only way to read them.

On the Hetzner host, set `UPLOADS_DIR=/usr/home/solidin/hrms-portal/uploads` in the app `.env` (outside the `app/` folder that deploy replaces). Locally the default `./uploads` is fine.

## Notifications

On publish, the module calls `notify()` with type `policy.published` for every ACTIVE user (in-portal bell only; email stays off until SMTP is configured).

## Audit

`policy.created`, `policy.updated`, `policy.activated`, `policy.deactivated`, `policy.version.uploaded`, `policy.version.published`, `policy.acknowledged`. Detail holds ids, titles and version numbers — never file bytes.

## Assumptions to confirm

1. **PDF only** for v1 (no Word/HTML body in the portal).
2. **Every ACTIVE login** must acknowledge, including Admin and HR.
3. Files stay on the app server filesystem (fine for local and Hetzner webhosting); object storage can come later if needed.
4. Publishing does not delete older published versions; “latest” is the highest published version number.
