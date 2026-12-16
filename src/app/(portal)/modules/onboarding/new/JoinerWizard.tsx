"use client";

import { startTransition, useActionState, useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { registerJoinerAction, type JoinerActionResult } from "@/modules/onboarding/actions";
import EmployeeForm, { Section, type FormOption } from "../../employees/EmployeeForm";
import TempPasswordDialog from "../../users/TempPasswordDialog";

interface Props {
  departments: FormOption[];
  designations: FormOption[];
  locations: FormOption[];
  managers: FormOption[];
  templates: { id: string; label: string; isDefault: boolean }[];
  eligible: { id: string; label: string; hasLogin: boolean }[];
  loginRoles: { value: string; label: string }[];
  encryptionConfigured: boolean;
}

type Mode = "new" | "existing";
const emptyState: JoinerActionResult = {};

export default function JoinerWizard(props: Props) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("new");
  const [credentials, setCredentials] = useState<JoinerActionResult | null>(null);

  const finish = useCallback((result: JoinerActionResult) => router.push(`/modules/onboarding/${result.onboardingId}?created=1`), [router]);

  /** Wraps the server action so the one-time temporary password is shown BEFORE leaving the page. */
  const submit = useCallback(
    async (prev: JoinerActionResult, formData: FormData): Promise<JoinerActionResult> => {
      const result = await registerJoinerAction(prev, formData);
      if (result.tempPassword) setCredentials(result);
      else if (result.ok && result.onboardingId) finish(result);
      return result;
    },
    [finish],
  );

  return (
    <>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography id="joiner-mode-label" variant="subtitle2" sx={{ mb: 1 }}>
          Who is joining?
        </Typography>
        <ToggleButtonGroup exclusive value={mode} onChange={(_, value: Mode | null) => value && setMode(value)} aria-labelledby="joiner-mode-label" color="primary" size="small" fullWidth sx={{ maxWidth: 560 }}>
          <ToggleButton value="new">New employee</ToggleButton>
          <ToggleButton value="existing">Existing employee record ({props.eligible.length})</ToggleButton>
        </ToggleButtonGroup>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {mode === "new" ? "Enter the joiner's details. The employee record is created with the same rules as in the Employee master." : "Pick an active employee who has no onboarding yet, for example someone you added in the Employee master earlier."}
        </Typography>
      </Paper>

      {mode === "new" ? (
        <NewEmployeeFlow {...props} submit={submit} />
      ) : (
        <ExistingEmployeeFlow {...props} submit={submit} />
      )}

      {credentials?.tempPassword && credentials.userName && credentials.userEmail && (
        <TempPasswordDialog
          title="Portal login created"
          name={credentials.userName}
          email={credentials.userEmail}
          password={credentials.tempPassword}
          onClose={() => {
            const result = credentials;
            setCredentials(null);
            if (result.onboardingId) finish(result);
          }}
        />
      )}
    </>
  );
}

type Submit = (prev: JoinerActionResult, formData: FormData) => Promise<JoinerActionResult>;

function NewEmployeeFlow({ submit, ...props }: Props & { submit: Submit }) {
  return (
    <EmployeeForm
      mode="create"
      action={submit}
      departments={props.departments}
      designations={props.designations}
      locations={props.locations}
      managers={props.managers}
      encryptionConfigured={props.encryptionConfigured}
      cancelHref="/modules/onboarding"
      submitLabel="Register joiner and start onboarding"
      extraSections={
        <Section id="onboarding" step={5} title="Onboarding" description="Which checklist to use, and whether to create the portal login now.">
          <input type="hidden" name="mode" value="new" />
          <OnboardingOptions templates={props.templates} loginRoles={props.loginRoles} hasLogin={false} />
        </Section>
      }
    />
  );
}

function ExistingEmployeeFlow({ submit, ...props }: Props & { submit: Submit }) {
  const [state, formAction, pending] = useActionState(submit, emptyState);
  const [employeeId, setEmployeeId] = useState("");
  const errors = state.fieldErrors ?? {};
  const selected = props.eligible.find((e) => e.id === employeeId);

  return (
    <Box
      component="form"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
    >
      <Stack spacing={3}>
        {state.error && (
          <Alert severity="error" role="alert">
            {state.error}
          </Alert>
        )}
        <Section id="existing" step={1} title="Employee" description="Active employees who do not have an onboarding yet.">
          <input type="hidden" name="mode" value="existing" />
          <Box sx={{ gridColumn: { md: "1 / -1" } }}>
            {props.eligible.length === 0 ? (
              <Alert severity="info" variant="outlined" action={<LinkButton href="/modules/employees/new" color="inherit" size="small">Add employee</LinkButton>}>
                Every active employee already has an onboarding. Register a new employee instead.
              </Alert>
            ) : (
              <TextField
                name="employeeId"
                label="Employee"
                select
                required
                fullWidth
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                error={Boolean(errors.employeeId)}
                helperText={errors.employeeId}
                slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
              >
                <option value="">Choose an employee...</option>
                {props.eligible.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </TextField>
            )}
          </Box>
        </Section>
        <Section id="onboarding" step={2} title="Onboarding" description="Which checklist to use, and whether to create the portal login now.">
          <OnboardingOptions templates={props.templates} loginRoles={props.loginRoles} hasLogin={selected?.hasLogin ?? false} errors={errors} />
        </Section>
        <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", position: "sticky", bottom: 0, py: 1.5, bgcolor: "background.default", zIndex: 1 }}>
          <Button type="submit" variant="contained" size="large" disabled={pending || props.eligible.length === 0}>
            {pending ? "Starting..." : "Start onboarding"}
          </Button>
          <LinkButton href="/modules/onboarding" variant="outlined" color="secondary" size="large">
            Cancel
          </LinkButton>
        </Box>
      </Stack>
    </Box>
  );
}

function OnboardingOptions({ templates, loginRoles, hasLogin, errors = {} }: { templates: Props["templates"]; loginRoles: Props["loginRoles"]; hasLogin: boolean; errors?: Record<string, string> }) {
  const defaultTemplate = templates.find((t) => t.isDefault) ?? templates[0];
  const [createLogin, setCreateLogin] = useState(true);
  const loginOn = createLogin && !hasLogin;

  return (
    <>
      <Box sx={{ gridColumn: { md: "1 / -1" } }}>
        <TextField
          name="templateId"
          label="Onboarding template"
          select
          required
          fullWidth
          defaultValue={defaultTemplate?.id ?? ""}
          key={defaultTemplate?.id ?? "none"}
          error={Boolean(errors.templateId)}
          helperText={errors.templateId ?? "The tasks are copied from this template, with due dates counted from the joining date."}
          slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
        >
          {templates.length === 0 && <option value="">No active template</option>}
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </TextField>
      </Box>
      <Box sx={{ gridColumn: { md: "1 / -1" } }}>
        <FormControlLabel
          control={<Checkbox name="createLogin" checked={loginOn} disabled={hasLogin} onChange={(e) => setCreateLogin(e.target.checked)} />}
          label={hasLogin ? "This employee already has a portal login" : "Create the portal login now (the work email is the login)"}
        />
        {loginOn && (
          <Stack spacing={2} sx={{ pl: { sm: 4 }, mt: 1 }}>
            {loginRoles.length > 1 ? (
              <TextField name="loginRole" label="Login role" select defaultValue="STAFF" fullWidth slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
                {loginRoles.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </TextField>
            ) : (
              <input type="hidden" name="loginRole" value="STAFF" />
            )}
            <Alert severity="info" variant="outlined">
              A one-time temporary password is shown to you on the next screen. Share it privately; the person must choose their own password at first sign-in.
            </Alert>
            <FormControlLabel control={<Checkbox name="sendWelcome" defaultChecked />} label="Send a welcome message (in the portal and by email). It never contains the password: it says HR will share it separately." />
          </Stack>
        )}
      </Box>
    </>
  );
}
