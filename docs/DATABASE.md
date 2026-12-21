# Database reference

PostgreSQL, accessed with Prisma. The tables are defined in `prisma/schema/*.prisma` (one file per module) and created by the
migrations in `prisma/migrations/`. This page describes every table that exists today. It is updated whenever a module adds tables
(see the checklist at the end).

Conventions: table names are plural snake_case; ids are `uuid`; times are `timestamptz` (stored in UTC, shown in India Standard Time by the app);
columns that point at users are `uuid` foreign keys; passwords are never stored, only a bcrypt hash.

## Entity relationship diagram

```mermaid
erDiagram
    users ||--o{ audit_logs : "writes (user_id, set null on delete)"
    users ||--o{ notifications : "receives (user_id, cascade)"
    users |o--o{ email_outbox : "addressed to (to_user_id, set null)"
    users ||--o{ approval_requests : "requests (requester_id, cascade)"
    users |o--o{ approval_steps : "named approver (approver_user_id, set null)"
    users |o--o{ approval_steps : "decided by (decided_by_id, set null)"
    approval_requests ||--|{ approval_steps : "has steps (request_id, cascade)"
    users |o--o| employees : "portal login of (employees.user_id, unique, set null)"
    users |o--o{ employees : "created (created_by_id, set null)"
    users |o--o{ employee_sensitive : "last updated (updated_by_id, set null)"
    users |o--o{ employee_profile_documents : "uploaded (uploaded_by_id, set null)"
    departments ||--o{ employees : "works in (department_id, restrict)"
    designations ||--o{ employees : "holds (designation_id, restrict)"
    locations ||--o{ employees : "based at (location_id, restrict)"
    employees |o--o{ employees : "reports to (reporting_manager_id, set null)"
    employees ||--o| employee_sensitive : "has (employee_id, cascade)"
    employees ||--o| employee_profile_details : "profile details (employee_id, cascade)"
    employees ||--o{ employee_profile_documents : "statutory files (employee_id, cascade)"
    employees ||--o| onboardings : "is onboarded by (employee_id, unique, cascade)"
    onboarding_templates ||--o{ onboarding_template_items : "has tasks (template_id, cascade)"
    onboarding_templates |o--o{ onboardings : "generated from (template_id, set null)"
    onboardings ||--o{ onboarding_tasks : "has tasks (onboarding_id, cascade)"
    users |o--o{ onboarding_templates : "created (created_by_id, set null)"
    users |o--o{ onboardings : "started (created_by_id, set null)"
    users |o--o{ onboarding_tasks : "manager assigned (assignee_user_id, set null)"
    users |o--o{ onboarding_tasks : "completed by (completed_by_id, set null)"

    employees ||--o{ leave_balance_entries : "ledger of (employee_id, restrict)"
    employees ||--o{ leave_requests : "applies (employee_id, restrict)"
    leave_types ||--o{ leave_balance_entries : "kind of leave (leave_type_id, restrict)"
    leave_types ||--o{ leave_requests : "kind of leave (leave_type_id, restrict)"
    leave_requests |o--o{ leave_balance_entries : "debits and reversals (leave_request_id, restrict)"
    approval_requests |o--o| leave_requests : "decides (approval_request_id, unique, set null)"
    users |o--o{ leave_balance_entries : "written by (created_by_id, set null)"
    users ||--o{ hr_documents : "uploaded (created_by_id, restrict)"
    users |o--o{ hr_documents : "last updated (updated_by_id, set null)"
    employees ||--o{ wfh_requests : "requests (employee_id, restrict)"
    approval_requests |o--o| wfh_requests : "decides (approval_request_id, unique, set null)"
    users |o--o{ wfh_requests : "applied on behalf (applied_by_id, set null)"
    users ||--o{ announcements : "posted (created_by_id, restrict)"
    users |o--o{ announcements : "last updated (updated_by_id, set null)"
    users |o--o{ company_settings : "last updated (updated_by_id, set null)"

    users {
        uuid id PK
        text email UK
        text name
        text password_hash
        boolean must_change_password
        Role role
        UserStatus status
        int failed_login_count
        timestamptz locked_until
        timestamptz last_login_at
        timestamptz created_at
        timestamptz updated_at
    }
    audit_logs {
        uuid id PK
        uuid user_id FK
        text action
        text entity
        text entity_id
        jsonb detail
        text ip
        text user_agent
        timestamptz created_at
    }
    notifications {
        uuid id PK
        uuid user_id FK
        text type
        text title
        text body
        text link_path
        timestamptz read_at
        timestamptz created_at
    }
    email_outbox {
        uuid id PK
        uuid to_user_id FK
        text to_email
        text subject
        text body_text
        text body_html
        EmailStatus status
        int attempts
        text last_error
        timestamptz created_at
        timestamptz sent_at
    }
    approval_requests {
        uuid id PK
        text type_key
        text subject_type
        text subject_id
        uuid requester_id FK
        text title
        text summary
        jsonb payload
        ApprovalStatus status
        int current_step
        timestamptz created_at
        timestamptz decided_at
    }
    approval_steps {
        uuid id PK
        uuid request_id FK
        int step_order
        uuid approver_user_id FK
        Role approver_role
        ApprovalStepStatus status
        uuid decided_by_id FK
        timestamptz decided_at
        text comment
        boolean is_override
    }
    departments {
        uuid id PK
        text name UK
        text code UK
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    designations {
        uuid id PK
        text name UK
        text code UK
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }
    locations {
        uuid id PK
        text name UK
        boolean is_active
        text address
        timestamptz created_at
        timestamptz updated_at
    }
    employees {
        uuid id PK
        text employee_code UK
        uuid user_id FK "unique"
        text first_name
        text last_name
        text work_email UK
        text personal_email
        text phone
        date date_of_birth
        Gender gender
        date date_of_joining
        date date_of_leaving
        EmploymentType employment_type
        EmployeeStatus status
        WorkMode work_mode
        uuid department_id FK
        uuid designation_id FK
        uuid location_id FK
        uuid reporting_manager_id FK
        text emergency_contact_name
        text emergency_contact_phone
        text address
        uuid created_by_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    employee_sensitive {
        uuid id PK
        uuid employee_id FK "unique"
        text pan_number_enc
        text aadhaar_last4_enc
        text bank_account_number_enc
        text bank_ifsc_enc
        text bank_name_enc
        text uan_number_enc
        uuid updated_by_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    onboarding_templates {
        uuid id PK
        text name UK
        text description
        boolean is_default
        boolean is_active
        uuid created_by_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    onboarding_template_items {
        uuid id PK
        uuid template_id FK
        int sort_order
        text title
        text description
        OnboardingOwnerRole owner_role
        int due_offset_days
        boolean is_required
    }
    onboardings {
        uuid id PK
        uuid employee_id FK "unique"
        uuid template_id FK
        OnboardingStatus status
        timestamptz started_at
        timestamptz completed_at
        timestamptz cancelled_at
        text cancel_reason
        uuid created_by_id FK
        timestamptz created_at
        timestamptz updated_at
    }
    leave_types {
        uuid id PK
        text name UK
        text code UK
        numeric annual_quota
        boolean is_paid
        boolean allow_half_day
        numeric carry_forward_limit
        boolean allow_negative_balance
        int max_consecutive_days
        int min_notice_days
        boolean requires_reason_always
        int attachment_required_after_days
        boolean count_weekends_and_holidays
        Gender applicable_gender
        LeaveAccrualMode accrual_mode
        numeric accrual_per_month
        numeric max_accumulation
        numeric advance_days_allowed
        boolean allow_clubbing
        int lifetime_limit_count
        EmploymentType_array applicable_employment_types
        boolean allow_backdated
        text_array required_fields
        numeric entitlement_days_per_event
        int valid_within_days_of_event
        int earliest_start_days_before_event
        text proof_note
        boolean blocked_during_notice
        text prerequisite_type_code
        boolean pro_rata_first_year
        boolean is_active
        int sort_order
        timestamptz created_at
        timestamptz updated_at
    }
    leave_requests {
        uuid id PK
        uuid employee_id FK
        uuid leave_type_id FK
        date start_date
        date end_date
        LeaveHalf start_half
        LeaveHalf end_half
        numeric days
        jsonb days_by_year
        text reason
        LeaveRequestStatus status
        uuid approval_request_id FK
        timestamptz created_at
        timestamptz decided_at
        timestamptz cancelled_at
        text cancel_reason
        date event_date
        date expected_delivery_date
        text relationship
        boolean proof_declared
        text override_reason
        uuid applied_by_id FK
    }
    leave_balance_entries {
        uuid id PK
        uuid employee_id FK
        uuid leave_type_id FK
        int year
        LeaveEntryKind kind
        numeric days
        uuid leave_request_id FK
        text note
        text idempotency_key UK
        uuid created_by_id FK
        timestamptz created_at
    }
    holidays {
        uuid id PK
        date date UK
        text name
        boolean is_optional
        timestamptz created_at
        timestamptz updated_at
    }
    onboarding_tasks {
        uuid id PK
        uuid onboarding_id FK
        int sort_order
        text title
        text description
        OnboardingOwnerRole owner_role
        uuid assignee_user_id FK
        date due_date
        boolean is_required
        OnboardingTaskStatus status
        uuid completed_by_id FK
        timestamptz completed_at
        text note
        timestamptz due_notified_at
    }
```

## Enums

| Enum | Values | Used by |
|---|---|---|
| `Role` | `ADMIN`, `HR`, `FINANCE`, `STAFF` | `users.role`, `approval_steps.approver_role` |
| `UserStatus` | `ACTIVE`, `LOCKED`, `DEACTIVATED` | `users.status` |
| `EmailStatus` | `QUEUED`, `SENT`, `FAILED`, `SKIPPED` | `email_outbox.status` |
| `ApprovalStatus` | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` | `approval_requests.status` |
| `ApprovalStepStatus` | `PENDING`, `APPROVED`, `REJECTED`, `SKIPPED` | `approval_steps.status` |
| `EmploymentType` | `FULL_TIME`, `PART_TIME`, `CONTRACT`, `INTERN` | `employees.employment_type` |
| `EmployeeStatus` | `ACTIVE`, `ON_NOTICE`, `EXITED` | `employees.status` |
| `Gender` | `FEMALE`, `MALE`, `OTHER`, `PREFER_NOT_TO_SAY` | `employees.gender` |
| `WorkMode` | `OFFICE`, `HYBRID`, `REMOTE` | `employees.work_mode` |
| `OnboardingOwnerRole` | `ADMIN`, `HR`, `FINANCE`, `MANAGER` | `onboarding_template_items.owner_role`, `onboarding_tasks.owner_role` |
| `OnboardingStatus` | `NOT_STARTED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED` | `onboardings.status` |
| `OnboardingTaskStatus` | `PENDING`, `DONE`, `SKIPPED` | `onboarding_tasks.status` |
| `LeaveEntryKind` | `GRANT`, `DEBIT`, `REVERSAL`, `ADJUSTMENT`, `CARRY_FORWARD`, `EXPIRE`, `ACCRUAL` | `leave_balance_entries.kind` |
| `LeaveAccrualMode` | `UPFRONT`, `MONTHLY`, `EVENT` | `leave_types.accrual_mode` |
| `LeaveRequestStatus` | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` | `leave_requests.status` |
| `LeaveHalf` | `FULL`, `FIRST_HALF`, `SECOND_HALF` | `leave_requests.start_half`, `end_half` |
| `WfhRequestStatus` | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` | `wfh_requests.status` |

---

## Identity (`prisma/schema/identity.prisma`, owner Mihir)

### `users`

Everybody who can sign in. A person who works at the company is an `employees` row; the optional `employees.user_id` link connects the two. A user does not need an employee record (for example the first Admin).

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `email` | text | no | | Unique, stored lower case |
| `name` | text | no | | |
| `password_hash` | text | no | | bcrypt hash. Never returned by any query or API |
| `must_change_password` | boolean | no | `false` | True after an Admin creates the account or resets the password |
| `role` | `Role` | no | `STAFF` | |
| `status` | `UserStatus` | no | `ACTIVE` | |
| `failed_login_count` | int | no | `0` | 5 wrong passwords lock the account for 15 minutes |
| `locked_until` | timestamptz | yes | | |
| `last_login_at` | timestamptz | yes | | |
| `created_at` / `updated_at` | timestamptz | no | now | |

### `audit_logs`

Append-only record of sensitive actions. Never contains passwords, tokens or comment text.

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `user_id` | uuid | yes | Who did it. FK `users.id`, **set null** if that user is deleted. Null for anonymous events (failed sign-in) |
| `action` | text | no | Dotted name, for example `auth.login.success`, `user.created`, `approval.approved`, `email.test_sent` |
| `entity` | text | yes | What it is about (`user`, `approval`, `email`, `module`, `api`) |
| `entity_id` | text | yes | Id of that thing |
| `detail` | jsonb | yes | Small structured facts (no secrets, no personal data) |
| `ip`, `user_agent` | text | yes | From the request, when there is one |
| `created_at` | timestamptz | no | |

Indexes: `user_id`, `action`, `created_at`.

---

## Notifications (`prisma/schema/notifications.prisma`, owner Mihir)

### `notifications`

One row per person per alert (the bell and `/modules/notifications`). A user can only ever read and mark read their own rows.

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `user_id` | uuid | no | Recipient. FK `users.id`, **cascade** on delete |
| `type` | text | no | Machine key such as `approval.requested`, `approval.approved` |
| `title` | text | no | Max 160 characters (enforced by the API) |
| `body` | text | no | Plain text, max 2000 |
| `link_path` | text | yes | Internal portal path only (validated: starts with one `/`, no scheme or host) |
| `read_at` | timestamptz | yes | Null = unread |
| `created_at` | timestamptz | no | |

Indexes: `(user_id, read_at)` for the unread badge, `(user_id, created_at)` for the list.

### `email_outbox`

Every email the portal sent or tried to send, with its outcome. Visible to Admin at `/modules/notifications/outbox`.

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `to_user_id` | uuid | yes | Recipient when it is a portal user. FK `users.id`, **set null** on delete |
| `to_email` | text | no | Address the mail goes to |
| `subject` | text | no | One line, max 200 |
| `body_text` | text | no | Plain-text version |
| `body_html` | text | yes | Branded HTML version |
| `status` | `EmailStatus` | no | `QUEUED` (waiting), `SENT`, `FAILED`, `SKIPPED` (SMTP not configured or invalid address) |
| `attempts` | int | no | Number of send attempts |
| `last_error` | text | yes | Short error text, never contains credentials |
| `created_at` | timestamptz | no | |
| `sent_at` | timestamptz | yes | Set when `SENT` |

Indexes: `(status, created_at)`, `created_at`, `to_user_id`.

---

## Approvals (`prisma/schema/approvals.prisma`, owner Mihir)

### `approval_requests`

One request to be approved (a leave application, a WFH day, ...). The owning module keeps its own record and points at it with `subject_type` + `subject_id`.

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `type_key` | text | no | Which handler applies: `leave`, `wfh`, `regularisation`, `sample`, ... |
| `subject_type` | text | no | Kind of the owning record, for example `leave_request` |
| `subject_id` | text | no | Id of the owning record (text so any module's id fits) |
| `requester_id` | uuid | no | FK `users.id`, **cascade** on delete. The requester can never approve their own request |
| `title` | text | no | Shown in lists and notifications |
| `summary` | text | no | One-paragraph description |
| `payload` | jsonb | yes | Type-specific data for the handler. No secrets |
| `status` | `ApprovalStatus` | no | `PENDING` until finally approved, rejected or cancelled. Immutable afterwards |
| `current_step` | int | no | `step_order` of the step waiting for a decision (stays on the last step once decided) |
| `created_at` | timestamptz | no | |
| `decided_at` | timestamptz | yes | When the request reached its final status |

Indexes: `(requester_id, created_at)`, `(status, created_at)`, `(type_key, status)`, `(subject_type, subject_id)`.
At most one `PENDING` request per `(type_key, subject_type, subject_id)` is allowed (enforced by the engine).

### `approval_steps`

The chain of approvers of a request, decided in `step_order`.

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `request_id` | uuid | no | FK `approval_requests.id`, **cascade** on delete |
| `step_order` | int | no | 1, 2, 3 ... Unique together with `request_id` |
| `approver_user_id` | uuid | yes | A named approver. FK `users.id`, set null on delete |
| `approver_role` | `Role` | yes | Or anyone holding this role. Exactly one of the two is set |
| `status` | `ApprovalStepStatus` | no | `PENDING`, `APPROVED`, `REJECTED`, `SKIPPED` (not needed any more after a rejection or cancel) |
| `decided_by_id` | uuid | yes | Who actually decided. FK `users.id`, set null on delete |
| `decided_at` | timestamptz | yes | |
| `comment` | text | yes | Required when rejecting |
| `is_override` | boolean | no | `true` when an Admin decided a step that was not assigned to them |

Constraints and indexes: unique `(request_id, step_order)`; indexes on `(approver_user_id, status)` and `(approver_role, status)` for the "To approve" list.

---

## Organisation masters (`prisma/schema/org-masters.prisma`, owner Vaibhav, interim version seeded by Mihir)

Simple lists the Employee master points at. Names and codes are unique. A row is deactivated (`is_active = false`) instead of deleted once it has been used;
the screen only offers delete while no employee refers to it, and the foreign keys use `ON DELETE RESTRICT` as a second line of defence.
See [HANDOFF_ORG_MASTERS.md](HANDOFF_ORG_MASTERS.md): keep these model and table names stable.

### `departments` and `designations`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `name` | text | no | | Unique (the screen also refuses a name that differs only by case) |
| `code` | text | no | | Unique short code such as `ENG`, stored upper case |
| `is_active` | boolean | no | `true` | Inactive values are hidden from the employee form but stay on existing employees |
| `created_at` / `updated_at` | timestamptz | no | now | |

### `locations`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `name` | text | no | | Unique |
| `is_active` | boolean | no | `true` | |
| `address` | text | yes | | |
| `created_at` / `updated_at` | timestamptz | no | now | |

---

## Employees (`prisma/schema/employees.prisma`, owner Mihir)

### `employees`

One row per person who works, or worked, at the company. Only Admin and HR can read or change these rows.

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `employee_code` | text | no | | Unique, generated as `SCI-0001`, `SCI-0002`, ... (prefix is the constant `EMPLOYEE_CODE_PREFIX` in `src/modules/employees/rules.ts`) |
| `user_id` | uuid | yes | | The person's portal login. Unique (one employee per login). FK `users.id`, set null on delete |
| `first_name` / `last_name` | text | no | | |
| `work_email` | text | no | | Unique, stored lower case. Used as the portal login email when a login is created from the employee |
| `personal_email` | text | yes | | |
| `phone` | text | yes | | Normalised to `+91XXXXXXXXXX` |
| `date_of_birth` | date | yes | | Not in the future, at least 16 years ago |
| `gender` | `Gender` | yes | | |
| `date_of_joining` | date | no | | Calendar date (no time zone) |
| `date_of_leaving` | date | yes | | Required when the status becomes `EXITED`; optional expected last day for `ON_NOTICE` |
| `employment_type` | `EmploymentType` | no | | |
| `status` | `EmployeeStatus` | no | `ACTIVE` | `ACTIVE` <-> `ON_NOTICE`, either -> `EXITED`, `EXITED` -> `ACTIVE` (reinstate) |
| `work_mode` | `WorkMode` | yes | | |
| `department_id` / `designation_id` / `location_id` | uuid | no | | FKs to the org masters, `ON DELETE RESTRICT` |
| `reporting_manager_id` | uuid | yes | | FK `employees.id`, set null on delete. Never the employee themselves and never a loop (checked in `rules.ts`) |
| `emergency_contact_name` / `emergency_contact_phone` | text | yes | | Both or neither |
| `address` | text | yes | | |
| `created_by_id` | uuid | yes | | FK `users.id`, set null on delete |
| `created_at` / `updated_at` | timestamptz | no | now | |

Indexes: `status`, `department_id`, `designation_id`, `location_id`, `reporting_manager_id`, `(last_name, first_name)`.

### `employee_sensitive`

One optional row per employee with identity and bank details. **Every `*_enc` column holds an AES-256-GCM token, never a plain value**:
`enc:v1:<key id>:<iv>:<tag>:<ciphertext>`. The key is `FIELD_ENCRYPTION_KEY` (see [README](../README.md#sensitive-employee-data-field-encryption)); the
employee id and the field name are bound into each token, so a value copied to another row or column fails verification.

| Column | Type | Null | Notes |
|---|---|---|---|
| `id` | uuid | no | Primary key |
| `employee_id` | uuid | no | Unique. FK `employees.id`, cascade on delete |
| `pan_number_enc` | text | yes | PAN, `ABCDE1234F` |
| `aadhaar_last4_enc` | text | yes | Only the **last 4 digits** of the Aadhaar number are ever stored |
| `bank_account_number_enc` | text | yes | |
| `bank_ifsc_enc` | text | yes | |
| `bank_name_enc` | text | yes | |
| `uan_number_enc` | text | yes | Provident fund UAN |
| `updated_by_id` | uuid | yes | FK `users.id`, set null on delete |
| `created_at` / `updated_at` | timestamptz | no | now | |

Revealing a value writes an `employee.sensitive_viewed` audit row (field name only, never the value).

### `employee_profile_details`

Optional extra details the employee maintains on My profile: parents' names, spouse, emergency relationship and address, and separate permanent and current addresses. Job details stay on `employees`.

### `employee_profile_documents`

The current PAN, Aadhaar or UAN file for an employee. One row per employee and kind. The file bytes are stored outside `public/`. `uploaded_by_id` points at `users.id`.

---

## Onboarding (`prisma/schema/onboarding.prisma`, owner Mihir)

Reusable Day-1 checklists and the checklists generated for each joiner. Tasks are **copied** from the template when the onboarding is created,
so editing a template never changes an onboarding that already started. Due dates are calendar days (no time zone): joining date + `due_offset_days`,
weekends and holidays are not adjusted.

### `onboarding_templates`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `name` | text | no | | Unique. The built-in one is "Standard Day-1 onboarding" |
| `description` | text | yes | | |
| `is_default` | boolean | no | `false` | Pre-selected in the New joiner wizard. At most one template is the default |
| `is_active` | boolean | no | `true` | Only active templates can be chosen for a joiner. A template with no tasks cannot be active |
| `created_by_id` | uuid | yes | | FK `users.id`, set null on delete |
| `created_at` / `updated_at` | timestamptz | no | now | |

A template that was ever used cannot be deleted, only deactivated (`onboardings.template_id` keeps the history).

### `onboarding_template_items`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `template_id` | uuid | no | | FK `onboarding_templates.id`, cascade on delete |
| `sort_order` | int | no | | 1, 2, 3 ... renumbered after every move or delete |
| `title` | text | no | | |
| `description` | text | yes | | Instructions for whoever does the task |
| `owner_role` | `OnboardingOwnerRole` | no | | `MANAGER` = the joiner's reporting manager (HR when there is none with a login) |
| `due_offset_days` | int | no | | 0 = joining day, negative = before, positive = after |
| `is_required` | boolean | no | `true` | Required tasks cannot be skipped and must be done before the onboarding can be completed |

### `onboardings`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `employee_id` | uuid | no | | Unique (one onboarding per employee). FK `employees.id`, cascade on delete |
| `template_id` | uuid | yes | | FK `onboarding_templates.id`, set null. Information only |
| `status` | `OnboardingStatus` | no | `NOT_STARTED` | `NOT_STARTED` -> `IN_PROGRESS` (first task resolved) -> `COMPLETED` (all required tasks done). `CANCELLED` needs a reason and can be reopened |
| `started_at` / `completed_at` / `cancelled_at` | timestamptz | yes | | |
| `cancel_reason` | text | yes | | |
| `created_by_id` | uuid | yes | | FK `users.id`, set null |
| `created_at` / `updated_at` | timestamptz | no | now | |

### `onboarding_tasks`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `onboarding_id` | uuid | no | | FK `onboardings.id`, cascade on delete |
| `sort_order` | int | no | | |
| `title` / `description` | text | no / yes | | Copied from the template item |
| `owner_role` | `OnboardingOwnerRole` | no | | The role that owns it now. A manager task with no usable manager is stored as `HR` |
| `assignee_user_id` | uuid | yes | | For manager tasks: the reporting manager's portal login. FK `users.id`, set null |
| `due_date` | date | no | | Joining date + offset |
| `is_required` | boolean | no | `true` | |
| `status` | `OnboardingTaskStatus` | no | `PENDING` | `DONE`, or `SKIPPED` (optional tasks only, with a note). Either can be reopened while the onboarding is open |
| `completed_by_id` / `completed_at` | uuid / timestamptz | yes | | Who closed it and when |
| `note` | text | yes | | Free text from the person who closed the task. **Never written to the audit log** |
| `due_notified_at` | timestamptz | yes | | Set when the task was announced on its due day, so the reminder goes out once |

Indexes: `(onboarding_id, sort_order)`, `(status, due_date)` for the dashboard and reminders, `(assignee_user_id, status)` for My tasks.

---

## Leave (`prisma/schema/leave.prisma`, owner Mihir) and holidays (`prisma/schema/holidays.prisma`, owner Vaibhav, interim version by Mihir)

How the module works is in [LEAVE.md](LEAVE.md). Leave types are **data**: no migration or seed inserts any; the Admin/HR button "Load SolidCAM policy leave types" creates the policy set. Dates are calendar days (`date`, no time zone). Request days are numeric with one decimal (half days); ledger days have three decimals (1.25 and 0.625 accruals).

### `leave_types`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `name` / `code` | text | no | | Both unique (case-insensitively checked by the screen). Example: Casual leave / CL |
| `annual_quota` | numeric(5,1) | no | `0` | Days granted at the start of each leave year. 0 = HR adds days manually (comp-off) |
| `is_paid` | boolean | no | `true` | Information for payroll later |
| `allow_half_day` | boolean | no | `true` | |
| `carry_forward_limit` | numeric(5,1) | no | `0` | Most days carried into the next year by the carry-forward job. 0 = unused days lapse |
| `allow_negative_balance` | boolean | no | `false` | For unpaid leave and similar |
| `max_consecutive_days` | int | yes | | Longest stretch of counted leave days per request. Null = no limit |
| `min_notice_days` | int | no | `0` | |
| `requires_reason_always` | boolean | no | `true` | |
| `attachment_required_after_days` | int | yes | | Only produces a warning today (no uploads yet) |
| `count_weekends_and_holidays` | boolean | no | `false` | When true, weekly offs and holidays inside the leave are counted |
| `applicable_gender` | `Gender` | yes | | Null = everyone |
| `accrual_mode` | `LeaveAccrualMode` | no | `UPFRONT` | `UPFRONT` yearly quota on 1 Jan; `MONTHLY` `accrual_per_month` at each month end; `EVENT` no balance, `entitlement_days_per_event` per event |
| `accrual_per_month` | numeric(6,3) | no | `0` | MONTHLY types, for example 1.25 |
| `max_accumulation` | numeric(5,1) | yes | | The balance never grows beyond this (Annual Leave 20). Null = no ceiling |
| `advance_days_allowed` | numeric(5,1) | no | `0` | How far below zero the balance may go (Annual Leave 5) |
| `allow_clubbing` | boolean | no | `true` | false: cannot touch or sit right next to leave of another type |
| `lifetime_limit_count` | int | yes | | Times in a whole career (distinct events) |
| `applicable_employment_types` | `EmploymentType[]` | yes | `{}` | Empty = every employment type (Intern Leave: only `INTERN`) |
| `allow_backdated` | boolean | no | `true` | false: must start today or later (HR can make an exception) |
| `required_fields` | text[] | yes | `{}` | Extra questions on the Apply form: `eventDate`, `expectedDeliveryDate`, `relationship`, `proofDeclaration` |
| `entitlement_days_per_event` | numeric(6,1) | yes | | EVENT types: days per event, summed over all requests for the same event |
| `valid_within_days_of_event` | int | yes | | Must start within N days after the event date (paternity 60) |
| `earliest_start_days_before_event` | int | yes | | May start at most N days before the expected delivery date (maternity 56) |
| `proof_note` | text | yes | | What the employee declares to hold, for example "the marriage invitation card" |
| `blocked_during_notice` | boolean | no | `false` | Not available while the employee is `ON_NOTICE` |
| `prerequisite_type_code` | text | yes | | Only after an approved request of this type (by code) has ended (critical illness: `MAT`) |
| `pro_rata_first_year` | boolean | no | `true` | false: joiners get the whole upfront quota |
| `is_active` | boolean | no | `true` | Inactive types cannot be applied for; history is kept |
| `sort_order` | int | no | `0` | |
| `created_at` / `updated_at` | timestamptz | no | now | |

`max_consecutive_days` is the policy's "max days per request" (Casual Leave 3). A type that has balances or requests is never deleted (foreign keys are `RESTRICT`); deactivate it.

### `leave_requests`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `employee_id` | uuid | no | | FK `employees.id`, restrict |
| `leave_type_id` | uuid | no | | FK `leave_types.id`, restrict |
| `start_date` / `end_date` | date | no | | Inclusive |
| `start_half` / `end_half` | `LeaveHalf` | no | `FULL` | First day may be a second half, last day a first half; a single day uses `start_half` |
| `days` | numeric(5,1) | no | | Counted leave days (weekly offs and holidays excluded unless the type counts them) |
| `days_by_year` | jsonb | no | | `[{"year":2026,"days":2}]`, how the days split over leave years |
| `reason` | text | yes | | |
| `status` | `LeaveRequestStatus` | no | `PENDING` | `PENDING` -> `APPROVED` / `REJECTED` / `CANCELLED`; `APPROVED` -> `CANCELLED` |
| `approval_request_id` | uuid | yes | | Unique. FK `approval_requests.id`, set null. The engine request that decides it |
| `created_at` | timestamptz | no | now | |
| `decided_at` / `cancelled_at` | timestamptz | yes | | |
| `cancel_reason` | text | yes | | |
| `event_date` | date | yes | | The event (birth, adoption, death ...) when the type asks for it |
| `expected_delivery_date` | date | yes | | Maternity and critical illness |
| `relationship` | text | yes | | Bereavement: `FATHER`, `FATHER_IN_LAW`, `MOTHER`, `MOTHER_IN_LAW`, `SPOUSE`, `CHILD` |
| `proof_declared` | boolean | no | `false` | The employee ticked that they hold the proof (invitation card, medical certificate). HR verifies it |
| `override_reason` | text | yes | | Set only when HR/Admin applied on behalf with an exception: the mandatory reason |
| `applied_by_id` | uuid | yes | | FK `users.id`, set null. Who applied when HR applied on behalf |

### `leave_balance_entries` (the ledger)

Append-only: the app never updates or deletes a row. A balance = the sum of `days` for an employee, type and year.

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `employee_id` | uuid | no | | FK `employees.id`, restrict |
| `leave_type_id` | uuid | no | | FK `leave_types.id`, restrict |
| `year` | int | no | | The leave year (calendar year) the entry belongs to |
| `kind` | `LeaveEntryKind` | no | | See [LEAVE.md](LEAVE.md) |
| `days` | numeric(7,3) | no | | Signed: grants, accruals, reversals and carry-forward are positive, debits negative. Three decimals for 1.25 / 0.625 |
| `leave_request_id` | uuid | yes | | FK `leave_requests.id`, restrict. Set on `DEBIT` and `REVERSAL` |
| `note` | text | yes | | For adjustments: the mandatory reason |
| `idempotency_key` | text | yes | | Unique. `grant:<employee>:<type>:<year>`, `accrual:<employee>:<type>:<yyyy-mm>`, `carry:...`, `debit:<request>:<year>`, `reversal:<request>:<year>` so a repeated job writes nothing |
| `created_by_id` | uuid | yes | | FK `users.id`, set null. Null for automatic grants |
| `created_at` | timestamptz | no | now | |

### `holidays`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `date` | date | no | | Unique |
| `name` | text | no | | |
| `is_optional` | boolean | no | `false` | Restricted holiday: shown, but not a day off for everybody |
| `created_at` / `updated_at` | timestamptz | no | now | |

## Rules for changing the schema

- Each module keeps its tables in its own `prisma/schema/<module>.prisma`. The only shared edit is one back-link line per table on `User` in `identity.prisma`.
- Migrations are **additive** (new tables, new nullable or defaulted columns). Never edit a migration that was already applied; create a new one. Never run `migrate dev` against the shared or live database.
- When you add or change tables, update this page (the table section **and** the Mermaid diagram) in the same pull request.


## Policies & acknowledgment (Vaibhav)

Tables: `policies`, `policy_versions`, `policy_acknowledgments`. PDF binaries are stored on disk under `uploads/policies/` (not in the database). See [POLICIES.md](POLICIES.md).

```mermaid
erDiagram
  User ||--o{ Policy : creates
  User ||--o{ PolicyVersion : publishes
  User ||--o{ PolicyAcknowledgment : acknowledges
  Policy ||--o{ PolicyVersion : has
  PolicyVersion ||--o{ PolicyAcknowledgment : has
  Policy {
    uuid id PK
    string title
    string description
    boolean is_active
    uuid created_by_id FK
  }
  PolicyVersion {
    uuid id PK
    uuid policy_id FK
    int version
    string original_file_name
    string stored_file_name
    string content_type
    int byte_size
    enum status
    timestamptz published_at
    uuid published_by_id FK
  }
  PolicyAcknowledgment {
    uuid id PK
    uuid policy_version_id FK
    uuid user_id FK
    timestamptz acknowledged_at
  }
```

## Attendance (Mihir)

Tables: `employee_attendance_profiles`, `attendance_days`, `attendance_punches`, `attendance_cycle_settlements`. See [ATTENDANCE.md](ATTENDANCE.md).

```mermaid
erDiagram
  Employee ||--o| EmployeeAttendanceProfile : has
  Employee ||--o{ AttendanceDay : has
  Employee ||--o{ AttendancePunch : punches
  Employee ||--o{ AttendanceCycleSettlement : settles
  AttendanceDay ||--o{ AttendancePunch : records
  User |o--o{ EmployeeAttendanceProfile : updates
  User |o--o{ AttendancePunch : creates
  User ||--o{ AttendanceCycleSettlement : settles
  EmployeeAttendanceProfile {
    uuid employee_id PK
    enum schedule_kind
    int expected_minutes_per_day
  }
  AttendanceDay {
    uuid id PK
    uuid employee_id FK
    date date
    enum status
    int worked_minutes
    int deficit_minutes
  }
  AttendancePunch {
    uuid id PK
    uuid day_id FK
    enum kind
    timestamptz punched_at
    enum source
  }
  AttendanceCycleSettlement {
    uuid id PK
    uuid employee_id FK
    string cycle_key
    int deficit_minutes
    decimal leave_days_charged
    string idempotency_key UK
  }
```

| Table | Purpose |
|---|---|
| `employee_attendance_profiles` | Per-employee schedule (`STANDARD` / `ROTATIONAL`) and expected minutes |
| `attendance_days` | One row per employee per IST day; derived status and totals |
| `attendance_punches` | Append-only punch events linked to a day |
| `attendance_cycle_settlements` | Idempotent 25th–24th cycle close → Annual Leave charge |

## Attendance regularisation (`prisma/schema/regularisation.prisma`, owner Mihir)

How the module works is in [REGULARISATION.md](REGULARISATION.md). Approved requests insert rows into `attendance_punches` with `source = REGULARISATION`.

### `regularisation_requests`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `employee_id` | uuid | no | | FK `employees.id`, restrict |
| `date` | date | no | | IST calendar day being corrected |
| `reason` | text | no | | |
| `punches` | jsonb | no | | `[{ kind, punchedAt }]` ISO timestamps |
| `status` | `RegularisationStatus` | no | `PENDING` | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` |
| `approval_request_id` | uuid | yes | | FK `approval_requests.id`, unique, set null |
| `applied_by_id` | uuid | no | | FK `users.id`, restrict |
| `decided_at` / `cancelled_at` | timestamptz | yes | | |
| `cancel_reason` | text | yes | | |
| `created_at` / `updated_at` | timestamptz | no | now | |

## HR document library (`prisma/schema/documents.prisma`, owner Vaibhav)

How the module works is in [DOCUMENTS.md](DOCUMENTS.md). File bytes are stored on disk under `uploads/documents/`, not in the database.

### `hr_documents`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key; also used in the on-disk file name |
| `title` | text | no | | |
| `description` | text | yes | | Short summary for the list |
| `category` | `DocumentCategory` | no | `OTHER` | `FORM`, `HANDBOOK`, `LETTER`, `OTHER` |
| `visibility` | `DocumentVisibility` | no | `EVERYONE` | Who may download an active file |
| `is_active` | boolean | no | `true` | Hidden files are Admin/HR only |
| `original_file_name` | text | no | | Name the uploader chose |
| `stored_file_name` | text | no | | `<id>.<ext>` under `uploads/documents/` |
| `content_type` | text | no | | MIME type from the file extension |
| `byte_size` | int | no | | Size in bytes (max 10 MB enforced in the app) |
| `created_by_id` | uuid | no | | FK `users.id`, restrict |
| `updated_by_id` | uuid | yes | | FK `users.id`, set null |
| `created_at` / `updated_at` | timestamptz | no | now | |

## Work from home (`prisma/schema/wfh.prisma`, owner Vaibhav)

How the module works is in [WFH.md](WFH.md).

### `wfh_requests`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `employee_id` | uuid | no | | FK `employees.id`, restrict |
| `start_date` / `end_date` | date | no | | Inclusive |
| `days` | int | no | | Working days counted by the server |
| `reason` | text | no | | Required |
| `status` | `WfhRequestStatus` | no | `PENDING` | |
| `approval_request_id` | uuid | yes | | Unique. FK `approval_requests.id`, set null |
| `applied_by_id` | uuid | yes | | FK `users.id`, set null. Who submitted the request |
| `created_at` | timestamptz | no | now | |
| `decided_at` / `cancelled_at` | timestamptz | yes | | |
| `cancel_reason` | text | yes | | |

## Announcements (`prisma/schema/announcements.prisma`, owner Vaibhav)

How the module works is in [ANNOUNCEMENTS.md](ANNOUNCEMENTS.md).

### `announcements`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | generated | Primary key |
| `title` | text | no | | |
| `body` | text | no | | Plain text |
| `is_pinned` | boolean | no | `false` | Pinned notices are listed first |
| `is_published` | boolean | no | `true` | Hidden notices are Admin and HR only |
| `published_at` | timestamptz | yes | | Set when the notice is published. Refreshed if a hidden notice is published again |
| `created_by_id` | uuid | no | | FK `users.id`, restrict |
| `updated_by_id` | uuid | yes | | FK `users.id`, set null |
| `created_at` / `updated_at` | timestamptz | no | now | |

## Company settings (`prisma/schema/settings.prisma`, owner Vaibhav)

How the module works is in [SETTINGS.md](SETTINGS.md). There is one row.

### `company_settings`

| Column | Type | Null | Default | Notes |
|---|---|---|---|---|
| `id` | uuid | no | | Fixed id of the single row |
| `company_name` | text | no | | |
| `legal_name` | text | yes | | |
| `address` / `city` / `state` / `pin_code` | text | yes | | |
| `phone` / `email` / `website` | text | yes | | |
| `time_zone` | text | no | `Asia/Kolkata` | Portal times stay in IST |
| `logo_stored_name` | text | yes | | File name under the uploads folder |
| `logo_content_type` | text | yes | | |
| `updated_by_id` | uuid | yes | | FK `users.id`, set null |
| `created_at` / `updated_at` | timestamptz | no | now | |
