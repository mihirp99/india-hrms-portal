# Announcements (`announcements`)

Owner: Vaibhav. Screen: `/modules/announcements`. Logic: `src/modules/announcements/`. Table: `announcements`.

Every signed-in role may read published notices. Only Admin and HR may post, edit, hide or delete them.

## Behaviour

- A notice has a title and a plain-text body.
- Pinned notices appear first.
- Hidden notices are visible only to Admin and HR, so they can publish them later.
- Publishing a notice (including the first save, if it is visible) sends one in-portal notification to every other active user. Editing an already published notice does not notify again.
- Times are shown in IST.

## Audit

`announcement.created`, `announcement.updated`, `announcement.deleted`. Detail holds pin and published flags, not the notice text.

## Assumptions to confirm

1. Notices are plain text. There is no attachment and no expiry date.
2. HR can pin a notice and save it as hidden until it should go live.
3. The first publish sends one in-portal notification. It does not send email. The person who posted it is not notified.
