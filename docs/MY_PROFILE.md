# My profile (`my-profile`)

Owner: Vaibhav. Screen: `/modules/my-profile`. Logic: `src/modules/my-profile/`.

Every signed-in role may open it. The page shows only the employee record linked to the signed-in login. It never shows PAN, Aadhaar, bank details or UAN.

## What the employee can change

Personal email, mobile number, address, emergency contact name and emergency contact phone.

Name, work email, date of birth, gender, job details, department, designation, location, manager, joining date and status are shown read-only. HR changes those in Employee master.

An employee who has exited can still see the profile, but cannot edit it.

A login with no linked employee sees a message asking them to contact HR.

## Validation

The same Indian mobile and email rules as Employee master. Personal email must differ from work email. Emergency contact name and phone must be filled in together. Empty fields clear the stored value.

## Audit

`profile.contact_updated` records the employee id and the names of the fields that changed. Values are not written to the audit log.
