# My profile (`my-profile`)

Owner: Vaibhav. Screen: `/modules/my-profile`. Logic: `src/modules/my-profile/`.

Every signed-in role may open it. The page shows only the employee record linked to the signed-in login.

## What the employee can change

Personal email, mobile number, father's name, mother's name, spouse details, permanent and current address, emergency contact, and their own PAN, Aadhaar and UAN.

Name, work email, date of birth, gender, job details, department, designation, location, manager, joining date and status are shown read-only. HR changes those in Employee master.

An employee who has exited can still see the profile, but cannot edit it or upload documents.

A login with no linked employee sees a message asking them to contact HR.

A profile photo is not stored. The page shows initials instead.

## Spouse

The employee answers Yes or No. Yes requires a spouse name and Husband or Wife. No clears the stored spouse name and relation.

## Addresses

Permanent and current addresses are stored separately. "Same as permanent address" copies the permanent address into the current address when the profile is saved. If a different current address is already entered, the page asks before replacing it.

The older single `employees.address` value is kept. Until a permanent address is saved, that older value is shown as the permanent address. Saving writes the permanent address back to `employees.address` so Employee master still has one address line.

## Statutory details

PAN and UAN are encrypted with the existing employee sensitive-field encryption. The page shows them masked.

The Aadhaar field accepts the 12-digit number, and only the last 4 digits are stored. The full number is not kept.

Bank details are not part of My profile.

Employees can upload one PDF, JPG, JPEG or PNG file for PAN, Aadhaar and UAN, up to 10 MB. Files are stored under `uploads/profile-documents` (or `UPLOADS_DIR`), never under `public/`. Preview and download go through `/api/my-profile/documents/[id]/file` after an access check.

The employee can open only their own file. Admin, HR and Finance can open any employee's statutory file. Other people get a 404.

Admin and HR review another employee's details and documents on the Employee master contact and sensitive tabs. Finance reviews the sensitive tab only. Those sensitive details are view only: the employee adds or updates PAN, Aadhaar and UAN in My profile. Super Admin can open Employee master but cannot see PAN, Aadhaar, UAN or the statutory files.

## Validation

The same Indian mobile and email rules as Employee master. Personal email must differ from work email. Emergency contact name and phone must be filled in together. PIN codes are 6 digits. Empty optional fields clear the stored value. A blank PAN, Aadhaar or UAN field leaves the stored value unchanged.

## Audit

`profile.details_updated` records the employee id and the names of the fields the form can save. Document upload, replace, preview and download are recorded with the document kind only. Values and file contents are not written to the audit log.

## Assumptions to confirm

- Finance can open Employee master to review another employee's employment details and statutory documents, and can reveal PAN, Aadhaar and UAN. Personal, family and address details stay with HR and Admin. Finance cannot add or edit an employee, change status or manager, or manage a portal login.
- Employees can see their own PAN, Aadhaar and UAN in masked form, and can replace them. They do not see another employee's numbers.
- Super Admin cannot see PAN, Aadhaar or UAN, including on their own profile.
