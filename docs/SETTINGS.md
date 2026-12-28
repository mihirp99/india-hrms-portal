# Company settings (`settings`)

Owner: Vaibhav. Screen: `/modules/settings`. Logic: `src/modules/settings/`. Table: `company_settings`.

Super Admin, Admin and Technical Admin (IT) may open the screen and change it. The screen is always open to those roles.

## What can be saved

- Company name, and optionally legal name, address, city, state, PIN code, phone, email and website.
- A logo: PNG, JPG or WebP, 1 MB at most. The file is stored under the uploads folder, not in `public/`. The sign-in page and the top bar show it. Removing the logo brings back the built-in SolidCAM logo.

## What this screen shows and does not change

- Time zone stays India Standard Time (`Asia/Kolkata`). Every portal time is already shown in IST.
- The working week stays the SolidCAM rule: Monday to Friday and the 1st, 3rd and 5th Saturday. Weekly offs are every Sunday and the 2nd and 4th Saturday. Business hours stay 10:00 to 18:00 IST.
- Leave, work from home and attendance keep calling `isWeeklyOff`. This screen does not change how those days are counted.

## Logo

`GET /api/settings/logo` returns the current logo, or 404 when none is saved. The sign-in page needs the image before anyone logs in, so this one route is public. It serves only the logo file.

## Audit

`settings.profile.updated`, `settings.logo.updated`, `settings.logo.removed`. Detail holds field names or the logo content type, never the image bytes.

## Assumptions to confirm

1. Working days and the time zone are shown here and are not editable, so a settings change cannot silently change leave or attendance counts.
2. The uploaded logo replaces the SolidCAM mark on the sign-in page and in the top bar.
3. Company profile details are stored for Admin. Other screens do not read them yet.
