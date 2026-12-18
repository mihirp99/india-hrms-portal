# Employee directory (`directory`)

Owner: Vaibhav. Screen: `/modules/directory`. Logic: `src/modules/directory/`.

Every signed-in role may open it. The list is read-only.

## Who is listed

Employees whose status is Active or On notice. People who have exited are not listed.

## What is shown

Name, employee code, department, designation, location and work email.

Not shown: phone, personal email, address, date of birth, gender, reporting line, portal role, PAN, Aadhaar, bank details or UAN. The employee record has one phone field, and My profile treats it as a personal mobile, so the directory does not publish it.

## Search

Search matches name, employee code, work email or department. A department filter narrows the list. Results are paged, 20 at a time.

## Assumptions to confirm

Work email is the work contact. Phone numbers stay off this list unless HR asks to show them.
