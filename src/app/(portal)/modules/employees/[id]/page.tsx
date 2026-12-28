import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Edit from "@mui/icons-material/Edit";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { ROLE_LABELS, type Role } from "@/lib/rbac/roles";
import { describeActivity } from "@/modules/employees/activity";
import { ACTIVITY_LIMIT, getEmployee, listEmployeeActivity, listEmployeeBriefs, listLinkableUsers, listManagerOptions, loadManagerMap, type EmployeeDetail } from "@/modules/employees/queries";
import { assignableLoginRoles, canManageEmployees, canRevealSensitive, canViewPersonalDetails, canViewSensitive, fullName, managerChain } from "@/modules/employees/rules";
import { EMPLOYMENT_TYPE_LABELS, GENDER_LABELS, WORK_MODE_LABELS, formatCalendarDate, formatIndianMobile, idSchema } from "@/modules/employees/schema";
import { isEncryptionConfigured, readSensitiveView, storedFields } from "@/modules/employees/sensitive";
import { getProfileDetails } from "@/modules/my-profile/queries";
import { DOCUMENT_KIND_LABELS, formatByteSize } from "@/modules/my-profile/rules";
import { SENSITIVE_FIELDS, SENSITIVE_LABELS } from "@/modules/employees/sensitive-fields";
import ChangeManagerButton from "../ChangeManagerButton";
import EmployeeTabs from "../EmployeeTabs";
import { EMPLOYEE_TABS, employeeTabsFor, type EmployeeTab } from "../tabs";
import { Field, PersonAvatar, StatusChip } from "../EmployeeParts";
import PortalAccessActions from "../PortalAccessActions";
import SensitivePanel, { type SensitiveRow } from "../SensitivePanel";
import StatusChangeButton from "../StatusChangeButton";

export async function generateMetadata({ params }: PageProps<"/modules/employees/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return { title: "Employee" };
  const employee = await getEmployee(id).catch(() => null);
  return { title: employee ? fullName(employee) : "Employee" };
}

function PanelCard({ title, children, action }: { title?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <Card variant="outlined">
      <CardContent>
        {(title || action) && (
          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 2, flexWrap: "wrap", mb: 1 }}>
            {title && (
              <Typography variant="h6" component="h2">
                {title}
              </Typography>
            )}
            {action}
          </Box>
        )}
        {children}
      </CardContent>
    </Card>
  );
}

function EmployeeLink({ e }: { e: { id: string; firstName: string; lastName: string; employeeCode: string } }) {
  return (
    <Link href={`/modules/employees/${e.id}`} style={{ color: "inherit", fontWeight: 600 }}>
      {fullName(e)} ({e.employeeCode})
    </Link>
  );
}

const dash = <Typography component="span" variant="body2" color="text.secondary">-</Typography>;

export default async function EmployeeDetailPage({ params, searchParams }: PageProps<"/modules/employees/[id]">) {
  const viewer = await requireModule("employees");
  const canManage = canManageEmployees(viewer.role);
  const canViewPersonal = canViewPersonalDetails(viewer.role);
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const employee = await getEmployee(id);
  if (!employee) notFound();

  const query = await searchParams;
  const one = (key: string) => (Array.isArray(query[key]) ? query[key]?.[0] : (query[key] as string | undefined));
  const requested: EmployeeTab = EMPLOYEE_TABS.some((t) => t.value === one("tab")) ? (one("tab") as EmployeeTab) : "overview";
  const allowedTabs = employeeTabsFor({ personal: canViewPersonal, sensitive: true });
  const tab: EmployeeTab = allowedTabs.some((t) => t.value === requested) ? requested : "overview";
  const name = fullName(employee);

  return (
    <Stack spacing={3} sx={{ maxWidth: 980 }}>
      <Box>
        <LinkButton href="/modules/employees" variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
          &larr; Back to employees
        </LinkButton>
        <Box sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
          <Box sx={{ display: "flex", gap: 2, alignItems: "center", minWidth: 0 }}>
            <PersonAvatar firstName={employee.firstName} lastName={employee.lastName} size={56} />
            <Box sx={{ minWidth: 0 }}>
              <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", flexWrap: "wrap" }}>
                <Typography variant="h4" component="h1" sx={{ overflowWrap: "anywhere" }}>
                  {name}
                </Typography>
                <StatusChip status={employee.status} size="medium" />
              </Box>
              <Typography color="text.secondary">
                {employee.employeeCode} - {employee.designation.name}, {employee.department.name}
              </Typography>
            </Box>
          </Box>
          {canManage && (
            <Stack direction="row" spacing={1.5} sx={{ flexWrap: "wrap", gap: 1.5 }}>
              <LinkButton href={`/modules/employees/${employee.id}/edit`} variant="contained">
                <Edit fontSize="small" sx={{ mr: 1 }} />
                Edit
              </LinkButton>
              {employee.onboarding && (
                <LinkButton href={`/modules/onboarding/${employee.onboarding.id}`} variant="outlined" color="secondary">
                  Onboarding
                </LinkButton>
              )}
              <StatusChangeButton employeeId={employee.id} name={name} status={employee.status} hasActiveLogin={employee.user?.status === "ACTIVE"} />
            </Stack>
          )}
        </Box>
      </Box>

      {one("created") === "1" && (
        <Alert severity="success" variant="outlined">
          {name} was added as {employee.employeeCode}. An Employee portal login was created so they can sign in and choose their own password. PAN, Aadhaar and UAN are added by the employee in My profile.
          {one("login") === "failed" ? " The portal login could not be created. Use the Portal access tab to create or link one." : ""}
          {one("welcome") === "sent" ? " The welcome email was sent." : one("welcome") === "failed" ? " The welcome email could not be sent. You can send it again from New joiner." : ""}
        </Alert>
      )}
      {one("saved") === "1" && (
        <Alert severity="success" variant="outlined">
          Changes saved.
        </Alert>
      )}

      <EmployeeTabs employeeId={employee.id} active={tab} hideSensitive={!canViewSensitive(viewer.role)} hidePersonal={!canViewPersonal} />

      {tab === "overview" && <Overview employee={employee} showPersonal={canViewPersonal} />}
      {tab === "employment" && <EmploymentTab employee={employee} />}
      {tab === "contact" && <ContactTab employee={employee} />}
      {tab === "sensitive" && (canViewSensitive(viewer.role) ? <SensitiveTab employee={employee} canReveal={canRevealSensitive(viewer.role)} /> : (
        <Alert severity="info" variant="outlined">
          Sensitive employee details, including PAN and Aadhaar, are hidden for the Super Admin role.
        </Alert>
      ))}
      {tab === "access" && <AccessTab employee={employee} actorRole={viewer.role} canManage={canManage} />}
      {tab === "reporting" && <ReportingTab employee={employee} canManage={canManage} />}
      {tab === "activity" && <ActivityTab employeeId={employee.id} />}
    </Stack>
  );
}

function Overview({ employee: e, showPersonal }: { employee: EmployeeDetail; showPersonal: boolean }) {
  return (
    <PanelCard title="Overview">
      <Field label="Employee code">{e.employeeCode}</Field>
      <Field label="Work email">{e.workEmail}</Field>
      {showPersonal && <Field label="Mobile">{formatIndianMobile(e.phone)}</Field>}
      <Field label="Department">{e.department.name}</Field>
      <Field label="Designation">{e.designation.name}</Field>
      <Field label="Location">{e.location.name}</Field>
      <Field label="Employment type">{EMPLOYMENT_TYPE_LABELS[e.employmentType]}</Field>
      <Field label="Date of joining">{formatCalendarDate(e.dateOfJoining)}</Field>
      <Field label="Reports to">{e.reportingManager ? <EmployeeLink e={e.reportingManager} /> : dash}</Field>
      {showPersonal && <Field label="Portal login">{e.user ? <Chip size="small" color="success" variant="outlined" label={`${e.user.email} (${ROLE_LABELS[e.user.role]})`} /> : <Chip size="small" variant="outlined" label="No login linked" />}</Field>}
      <Field label="Record created">{formatDateTimeIST(e.createdAt)}{e.createdBy ? ` by ${e.createdBy.name}` : ""}</Field>
    </PanelCard>
  );
}

function EmploymentTab({ employee: e }: { employee: EmployeeDetail }) {
  return (
    <PanelCard title="Employment">
      <Field label="Status">
        <StatusChip status={e.status} />
      </Field>
      <Field label="Department">{e.department.name} ({e.department.code})</Field>
      <Field label="Designation">{e.designation.name} ({e.designation.code})</Field>
      <Field label="Location">{e.location.name}</Field>
      <Field label="Employment type">{EMPLOYMENT_TYPE_LABELS[e.employmentType]}</Field>
      <Field label="Work mode">{e.workMode ? WORK_MODE_LABELS[e.workMode] : dash}</Field>
      <Field label="Date of joining">{formatCalendarDate(e.dateOfJoining)}</Field>
      <Field label={e.status === "ON_NOTICE" ? "Expected last working day" : "Last working day"}>{e.dateOfLeaving ? formatCalendarDate(e.dateOfLeaving) : dash}</Field>
      <Field label="Reports to">{e.reportingManager ? <EmployeeLink e={e.reportingManager} /> : dash}</Field>
    </PanelCard>
  );
}

async function ContactTab({ employee: e }: { employee: EmployeeDetail }) {
  const details = await getProfileDetails(e.id);
  return (
    <Stack spacing={2}>
      <PanelCard title="Contact">
        <Field label="Work email">{e.workEmail}</Field>
        <Field label="Personal email">{e.personalEmail ?? dash}</Field>
        <Field label="Mobile">{formatIndianMobile(e.phone)}</Field>
        <Field label="Date of birth">{e.dateOfBirth ? formatCalendarDate(e.dateOfBirth) : dash}</Field>
        <Field label="Gender">{e.gender ? GENDER_LABELS[e.gender] : dash}</Field>
        <Field label="Father's name">{details.fatherName ?? dash}</Field>
        <Field label="Mother's name">{details.motherName ?? dash}</Field>
        <Field label="Spouse">{details.hasSpouse === true ? `${details.spouseName ?? ""} (${details.spouseRelation === "HUSBAND" ? "Husband" : details.spouseRelation === "WIFE" ? "Wife" : "relation not set"})` : details.hasSpouse === false ? "No" : dash}</Field>
        <Field label="Emergency contact">{e.emergencyContactName ? `${e.emergencyContactName} - ${formatIndianMobile(e.emergencyContactPhone)}` : dash}</Field>
        <Field label="Emergency relationship">{details.emergencyContactRelation ?? dash}</Field>
        <Field label="Emergency address">{details.emergencyContactAddress ?? dash}</Field>
        <Field label="Permanent address">{details.permanentText ?? e.address ?? dash}</Field>
        <Field label="Current address">{details.currentSameAsPermanent ? "Same as permanent address" : (details.currentText ?? dash)}</Field>
      </PanelCard>
    </Stack>
  );
}

async function SensitiveTab({ employee: e, canReveal }: { employee: EmployeeDetail; canReveal: boolean }) {
  const view = await readSensitiveView(e.id);
  const stored = storedFields(e.sensitive);
  const rows: SensitiveRow[] = SENSITIVE_FIELDS.map((field) => ({
    field,
    label: SENSITIVE_LABELS[field],
    mask: view.state === "ok" ? (view.masks[field] ?? null) : stored.includes(field) ? "Stored (hidden)" : null,
  }));

  return (
    <PanelCard title="Sensitive details">
      <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
        These details are view only. The employee adds or updates PAN, Aadhaar and UAN in My profile.
      </Alert>
      {!isEncryptionConfigured() && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          The encryption key (FIELD_ENCRYPTION_KEY) is not configured on this server, so sensitive details cannot be saved or revealed. Ask the administrator to set it (see .env.example).
        </Alert>
      )}
      {view.state === "unavailable" && (
        <Alert severity="error" role="alert" sx={{ mb: 2 }}>
          {view.message}
        </Alert>
      )}
      {view.state === "none" && <Typography color="text.secondary" sx={{ mb: 2 }}>No sensitive details are on file for {fullName(e)} yet.</Typography>}
      <SensitivePanel employeeId={e.id} rows={rows} canReveal={canReveal && view.state === "ok"} />
      <ProfileDocuments employeeId={e.id} />
    </PanelCard>
  );
}

async function ProfileDocuments({ employeeId }: { employeeId: string }) {
  const details = await getProfileDetails(employeeId);
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle1" component="h3" sx={{ mb: 1 }}>
        Statutory documents
      </Typography>
      {details.documents.length === 0 ? (
        <Typography color="text.secondary">No PAN, Aadhaar or UAN file has been uploaded yet.</Typography>
      ) : (
        <Stack spacing={1}>
          {details.documents.map((doc) => (
            <Box key={doc.id} sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center" }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {DOCUMENT_KIND_LABELS[doc.kind]}: {doc.originalName}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {formatByteSize(doc.byteSize)}
              </Typography>
              <LinkButton href={`/api/my-profile/documents/${doc.id}/file`} size="small" variant="outlined" color="secondary">
                Preview
              </LinkButton>
              <LinkButton href={`/api/my-profile/documents/${doc.id}/file?download=1`} size="small" variant="outlined" color="secondary">
                Download
              </LinkButton>
            </Box>
          ))}
        </Stack>
      )}
    </Box>
  );
}

async function AccessTab({ employee: e, actorRole, canManage }: { employee: EmployeeDetail; actorRole: Role; canManage: boolean }) {
  const linkable = canManage && !e.user ? await listLinkableUsers() : [];
  return (
    <PanelCard title="Portal access">
      {e.user ? (
        <Box sx={{ mb: canManage ? 2 : 0 }}>
          <Field label="Login email">{e.user.email}</Field>
          <Field label="Portal role">{ROLE_LABELS[e.user.role]}</Field>
          <Field label="Login status">
            <Stack direction="row" sx={{ gap: 0.5, flexWrap: "wrap" }}>
              <Chip size="small" variant="outlined" color={e.user.status === "ACTIVE" ? "success" : "default"} label={e.user.status === "ACTIVE" ? "Active" : e.user.status === "LOCKED" ? "Locked" : e.user.status === "DELETED" ? "Deleted" : "Deactivated"} />
              {e.user.mustChangePassword && <Chip size="small" variant="outlined" color="info" label="Temporary password not changed yet" />}
            </Stack>
          </Field>
          <Field label="Last sign-in (IST)">{formatDateTimeIST(e.user.lastLoginAt)}</Field>
        </Box>
      ) : (
        <Alert severity="info" variant="outlined" sx={{ mb: canManage ? 2 : 0 }}>
          {canManage
            ? `${fullName(e)} has no portal login yet. Create one with their work email, or link a login that already exists. Without a login they cannot sign in or approve requests.`
            : `${fullName(e)} has no portal login yet.`}
        </Alert>
      )}
      {canManage && (
        <PortalAccessActions
          employeeId={e.id}
          name={fullName(e)}
          workEmail={e.workEmail}
          hasLogin={Boolean(e.user)}
          exited={e.status === "EXITED"}
          assignableRoles={[...assignableLoginRoles(actorRole)]}
          linkable={linkable.map((u) => ({ id: u.id, label: `${u.name} - ${u.email} (${ROLE_LABELS[u.role]})` }))}
        />
      )}
    </PanelCard>
  );
}

async function ReportingTab({ employee: e, canManage }: { employee: EmployeeDetail; canManage: boolean }) {
  const [managerMap, options] = canManage ? await Promise.all([loadManagerMap(), listManagerOptions(e.id)]) : [await loadManagerMap(), []];
  const chainIds = managerChain(e.id, managerMap);
  const chain = await listEmployeeBriefs(chainIds);

  return (
    <Stack spacing={2}>
      <PanelCard title="Reports to" action={canManage ? <ChangeManagerButton employeeId={e.id} name={fullName(e)} currentManagerId={e.reportingManager?.id ?? null} options={options} /> : undefined}>
        {e.reportingManager ? (
          <Box>
            <Typography sx={{ fontWeight: 600 }}>
              <EmployeeLink e={e.reportingManager} /> <StatusChip status={e.reportingManager.status} />
            </Typography>
            {!e.reportingManager.userId && (
              <Alert severity="warning" variant="outlined" sx={{ mt: 1.5 }}>
                {canManage
                  ? `This manager has no portal login, so approval requests from ${e.firstName} go straight to HR. Create a login on the manager's Portal access tab so they can approve.`
                  : `This manager has no portal login, so approval requests from ${e.firstName} go straight to HR.`}
              </Alert>
            )}
            {chain.length > 1 && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                Reporting line above: {chain.map((c) => fullName(c)).join(" > ")}
              </Typography>
            )}
          </Box>
        ) : (
          <Typography color="text.secondary">No reporting manager. Approval requests from this employee go to HR.</Typography>
        )}
      </PanelCard>
      <PanelCard title={`Direct reports (${e.directReports.length})`}>
        {e.directReports.length === 0 ? (
          <Typography color="text.secondary">Nobody reports to {fullName(e)}.</Typography>
        ) : (
          <Stack component="ul" spacing={1} sx={{ listStyle: "none", p: 0, m: 0 }}>
            {e.directReports.map((r) => (
              <Box component="li" key={r.id} sx={{ display: "flex", gap: 1.5, alignItems: "center", flexWrap: "wrap" }}>
                <PersonAvatar firstName={r.firstName} lastName={r.lastName} size={30} />
                <EmployeeLink e={r} />
                <Typography variant="body2" color="text.secondary">
                  {r.designation.name}
                </Typography>
                <StatusChip status={r.status} />
              </Box>
            ))}
          </Stack>
        )}
      </PanelCard>
    </Stack>
  );
}

async function ActivityTab({ employeeId }: { employeeId: string }) {
  const events = await listEmployeeActivity(employeeId);
  return (
    <PanelCard title="Activity">
      {events.length === 0 ? (
        <Typography color="text.secondary">Nothing recorded yet.</Typography>
      ) : (
        <Stack component="ol" spacing={0} sx={{ listStyle: "none", p: 0, m: 0 }} aria-label="Activity log">
          {events.map((ev) => (
            <Box component="li" key={ev.id} sx={{ py: 1.25, borderBottom: 1, borderColor: "divider", "&:last-child": { borderBottom: 0 } }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {describeActivity(ev.action, ev.detail)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {formatDateTimeIST(ev.createdAt)} (IST) by {ev.user?.name ?? "the system"}
              </Typography>
            </Box>
          ))}
        </Stack>
      )}
      {events.length >= ACTIVITY_LIMIT && (
        <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
          Showing the latest {ACTIVITY_LIMIT} events. The full history is in the Audit trail.
        </Typography>
      )}
    </PanelCard>
  );
}
