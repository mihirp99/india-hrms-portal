# HR document library

Module key: `documents`. Owner: **Vaibhav**. Roles: everyone may open it; only **Admin** and **HR** may upload, edit, hide or delete.

## What it does

- HR uploads a form or HR file with a title, optional description, category and a simple access rule.
- Everyone downloads the files their access rule allows.
- Hidden files stay visible to Admin and HR so they can show them again. Staff and Finance cannot download a hidden file.
- Replacing a file keeps the same title and access rule.

## Access rules

| Rule | Who can download an active file |
|---|---|
| Everyone | Admin, HR, Finance, Staff |
| Admin and HR only | Admin, HR |
| Admin, HR and Finance | Admin, HR, Finance |

## Screens

| Path | Who | What |
|---|---|---|
| `/modules/documents` | all | Searchable list, Forms tab, download; Admin/HR upload and manage |
| `/api/documents/<id>/file` | all (if the access rule allows) | Downloads the file (never under `public/`) |

## Storage

Files live on disk under `<UPLOADS_DIR or ./uploads>/documents/<id>.<ext>` (gitignored). Allowed types: PDF, `.doc`, `.docx`, `.xls`, `.xlsx`. Maximum **10 MB**. The authenticated file route is the only way to read them.

On the Hetzner host, set `UPLOADS_DIR=/usr/home/solidin/hrms-portal/uploads` in the app `.env` (outside the `app/` folder that deploy replaces).

## Notifications

On upload, the module calls `notify()` with type `document.uploaded` for every ACTIVE user who can download that file (in-portal bell only).

## Audit

`document.created`, `document.updated`, `document.file.replaced`, `document.activated`, `document.deactivated`, `document.deleted`. Detail holds ids, titles, category and visibility — never file bytes.

## Assumptions to confirm

1. Allowed files are PDF, Word and Excel (typical HR forms), not images or arbitrary zip files.
2. One current file per document; replacing overwrites it (no version history like policies).
3. Categories are Form, Handbook, Letter and Other.
4. Files stay on the app server filesystem, same as policies.
