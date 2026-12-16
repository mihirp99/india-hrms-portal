"use client";

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField, { type TextFieldProps } from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Lock from "@mui/icons-material/Lock";
import { LinkButton } from "@/components/LinkButton";
import type { EmployeeActionResult } from "@/modules/employees/actions";
import { EMPLOYMENT_TYPE_LABELS, EMPLOYMENT_TYPES, GENDER_LABELS, GENDERS, WORK_MODE_LABELS, WORK_MODES } from "@/modules/employees/schema";
import { SENSITIVE_LABELS, type SensitiveField } from "@/modules/employees/sensitive-fields";

export interface FormOption {
  id: string;
  label: string;
}

export type EmployeeFormValues = Partial<
  Record<
    | "firstName"
    | "lastName"
    | "workEmail"
    | "personalEmail"
    | "phone"
    | "dateOfBirth"
    | "gender"
    | "dateOfJoining"
    | "employmentType"
    | "workMode"
    | "departmentId"
    | "designationId"
    | "locationId"
    | "reportingManagerId"
    | "emergencyContactName"
    | "emergencyContactPhone"
    | "address",
    string
  >
>;

interface Props {
  mode: "create" | "edit";
  action: (prev: EmployeeActionResult, formData: FormData) => Promise<EmployeeActionResult>;
  initial?: EmployeeFormValues;
  departments: FormOption[];
  designations: FormOption[];
  locations: FormOption[];
  managers: FormOption[];
  encryptionConfigured: boolean;
  /** Edit only: which sensitive fields already have a stored value (never the value). */
  storedSensitive?: SensitiveField[];
  cancelHref: string;
  /** Other modules (the New joiner wizard) can change the button text and add their own fields before the buttons. */
  submitLabel?: string;
  extraSections?: ReactNode;
}

const emptyState: EmployeeActionResult = {};

export function Section({ id, step, title, description, children }: { id: string; step: number; title: string; description: string; children: ReactNode }) {
  return (
    <Paper variant="outlined" component="section" aria-labelledby={`${id}-title`} id={id} sx={{ p: { xs: 2, sm: 3 }, scrollMarginTop: 88 }}>
      <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start", mb: 2.5 }}>
        <Box sx={{ width: 28, height: 28, borderRadius: "50%", bgcolor: "primary.main", color: "primary.contrastText", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 14, flexShrink: 0 }} aria-hidden>
          {step}
        </Box>
        <Box>
          <Typography id={`${id}-title`} variant="h6" component="h2">
            {title}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
        </Box>
      </Box>
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" } }}>{children}</Box>
    </Paper>
  );
}

export default function EmployeeForm({ mode, action, initial = {}, departments, designations, locations, managers, encryptionConfigured, storedSensitive = [], cancelHref, submitLabel, extraSections }: Props) {
  const [state, formAction, pending] = useActionState(action, emptyState);
  const formRef = useRef<HTMLFormElement>(null);
  const errors = state.fieldErrors ?? {};

  // Move keyboard focus to the first field with a problem so the message is found (and read out by screen readers).
  useEffect(() => {
    if (!state.fieldErrors) return;
    formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [state]);

  const field = (name: keyof EmployeeFormValues | SensitiveField | "clearSensitive", label: string, extra: Partial<TextFieldProps> = {}): TextFieldProps => ({
    name,
    label,
    fullWidth: true,
    ...extra,
    error: Boolean(errors[name]),
    helperText: errors[name] ?? extra.helperText,
  });

  const select = (name: keyof EmployeeFormValues, label: string, options: readonly { value: string; label: string }[], opts: { required?: boolean; blank?: string; helperText?: string } = {}) => (
    <TextField
      {...field(name, label, { required: opts.required, helperText: opts.helperText })}
      select
      defaultValue={initial[name] ?? ""}
      slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}
    >
      <option value="">{opts.blank ?? (opts.required ? "Select..." : "Not specified")}</option>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </TextField>
  );

  const fromOptions = (list: FormOption[]) => list.map((o) => ({ value: o.id, label: o.label }));
  const sensitiveHint = (name: SensitiveField) => (storedSensitive.includes(name) ? "A value is stored. Leave blank to keep it, or type a new one to replace it." : undefined);
  const sensitiveDisabled = !encryptionConfigured;

  return (
    <Box
      component="form"
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => formAction(data));
      }}
      aria-describedby={state.error ? "employee-form-error" : undefined}
    >
      <Stack spacing={3}>
        <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }} component="nav" aria-label="Form sections">
          {[
            ["basic", "1 Basic"],
            ["employment", "2 Employment"],
            ["contact", "3 Contact"],
            ["sensitive", "4 Sensitive"],
          ].map(([id, label]) => (
            <Chip key={id} label={label} component="a" href={`#${id}`} clickable variant="outlined" size="small" />
          ))}
        </Stack>

        {state.error && (
          <Alert severity="error" role="alert" id="employee-form-error">
            {state.error}
          </Alert>
        )}

        <Section id="basic" step={1} title="Basic details" description="Who the person is. First name, last name and work email are required.">
          <TextField {...field("firstName", "First name", { required: true })} defaultValue={initial.firstName} autoComplete="off" autoFocus={mode === "create"} />
          <TextField {...field("lastName", "Last name", { required: true })} defaultValue={initial.lastName} autoComplete="off" />
          <TextField {...field("workEmail", "Work email", { required: true, type: "email", helperText: "Also used as the portal login email. Must be unique." })} defaultValue={initial.workEmail} autoComplete="off" />
          {select("gender", "Gender", GENDERS.map((g) => ({ value: g, label: GENDER_LABELS[g] })))}
          <TextField {...field("dateOfBirth", "Date of birth", { type: "date", helperText: errors.dateOfBirth ?? "Optional. The employee must be at least 16 years old." })} defaultValue={initial.dateOfBirth} slotProps={{ inputLabel: { shrink: true } }} />
        </Section>

        <Section id="employment" step={2} title="Employment" description="Where the person works and who they report to.">
          {select("departmentId", "Department", fromOptions(departments), { required: true, helperText: departments.length === 0 ? "No departments yet. Add one under Organisation masters first." : undefined })}
          {select("designationId", "Designation", fromOptions(designations), { required: true, helperText: designations.length === 0 ? "No designations yet. Add one under Organisation masters first." : undefined })}
          {select("locationId", "Location", fromOptions(locations), { required: true, helperText: locations.length === 0 ? "No locations yet. Add one under Organisation masters first." : undefined })}
          {select("employmentType", "Employment type", EMPLOYMENT_TYPES.map((t) => ({ value: t, label: EMPLOYMENT_TYPE_LABELS[t] })), { required: true })}
          <TextField {...field("dateOfJoining", "Date of joining", { required: true, type: "date" })} defaultValue={initial.dateOfJoining} slotProps={{ inputLabel: { shrink: true } }} />
          {select("workMode", "Work mode", WORK_MODES.map((m) => ({ value: m, label: WORK_MODE_LABELS[m] })))}
          {mode === "create" ? (
            select("reportingManagerId", "Reporting manager", fromOptions(managers), { blank: "No reporting manager", helperText: "Optional. Can be changed later from the Reporting line tab." })
          ) : (
            <Box sx={{ alignSelf: "center" }}>
              <Typography variant="body2" color="text.secondary">
                The reporting manager is changed from the <strong>Reporting line</strong> tab, which checks for reporting loops.
              </Typography>
            </Box>
          )}
        </Section>

        <Section id="contact" step={3} title="Contact" description="How to reach the person and who to call in an emergency.">
          <TextField {...field("phone", "Mobile number", { type: "tel", helperText: errors.phone ?? "10-digit Indian mobile, +91 optional." })} defaultValue={initial.phone} autoComplete="off" />
          <TextField {...field("personalEmail", "Personal email", { type: "email" })} defaultValue={initial.personalEmail} autoComplete="off" />
          <TextField {...field("emergencyContactName", "Emergency contact name")} defaultValue={initial.emergencyContactName} autoComplete="off" />
          <TextField {...field("emergencyContactPhone", "Emergency contact mobile", { type: "tel" })} defaultValue={initial.emergencyContactPhone} autoComplete="off" />
          <Box sx={{ gridColumn: { md: "1 / -1" } }}>
            <TextField {...field("address", "Address", { multiline: true, minRows: 2 })} defaultValue={initial.address} autoComplete="off" />
          </Box>
        </Section>

        <Section id="sensitive" step={4} title="Sensitive details" description="Optional. Identity and bank details are encrypted in the database and only Admin and HR can see them.">
          <Box sx={{ gridColumn: { md: "1 / -1" } }}>
            <Alert severity={encryptionConfigured ? "info" : "warning"} variant="outlined" icon={<Lock fontSize="inherit" />}>
              {encryptionConfigured
                ? "These values are stored encrypted (AES-256-GCM), shown masked such as XXXXXX1234, and every time someone reveals one it is recorded in the audit trail."
                : "Sensitive details are switched off because the encryption key (FIELD_ENCRYPTION_KEY) is not configured on this server. Everything else can still be saved."}
            </Alert>
          </Box>
          <TextField {...field("panNumber", "PAN", { helperText: errors.panNumber ?? sensitiveHint("panNumber") ?? "For example ABCDE1234F.", disabled: sensitiveDisabled })} slotProps={{ htmlInput: { style: { textTransform: "uppercase" }, autoComplete: "off", maxLength: 12 } }} />
          <TextField {...field("aadhaarLast4", "Aadhaar - last 4 digits", { helperText: errors.aadhaarLast4 ?? sensitiveHint("aadhaarLast4") ?? "Only the last 4 digits are stored, never the full number.", disabled: sensitiveDisabled })} slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 4, autoComplete: "off" } }} />
          <TextField {...field("bankName", "Bank name", { helperText: errors.bankName ?? sensitiveHint("bankName"), disabled: sensitiveDisabled })} slotProps={{ htmlInput: { autoComplete: "off" } }} />
          <TextField {...field("bankIfsc", "Bank IFSC", { helperText: errors.bankIfsc ?? sensitiveHint("bankIfsc") ?? "For example HDFC0001234.", disabled: sensitiveDisabled })} slotProps={{ htmlInput: { style: { textTransform: "uppercase" }, autoComplete: "off", maxLength: 11 } }} />
          <TextField {...field("bankAccountNumber", "Bank account number", { helperText: errors.bankAccountNumber ?? sensitiveHint("bankAccountNumber") ?? "9 to 18 digits.", disabled: sensitiveDisabled })} slotProps={{ htmlInput: { inputMode: "numeric", autoComplete: "off" } }} />
          <TextField {...field("uanNumber", "UAN (provident fund)", { helperText: errors.uanNumber ?? sensitiveHint("uanNumber") ?? "12 digits.", disabled: sensitiveDisabled })} slotProps={{ htmlInput: { inputMode: "numeric", autoComplete: "off", maxLength: 14 } }} />
          {mode === "edit" && storedSensitive.length > 0 && (
            <Box sx={{ gridColumn: { md: "1 / -1" } }}>
              <FormControlLabel
                control={<Checkbox name="clearSensitive" value="true" />}
                label={`Remove all stored sensitive details (${storedSensitive.map((f) => SENSITIVE_LABELS[f]).join(", ")})`}
              />
            </Box>
          )}
        </Section>

        {extraSections}

        <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap", position: "sticky", bottom: 0, py: 1.5, bgcolor: "background.default", zIndex: 1 }}>
          <Button type="submit" variant="contained" size="large" disabled={pending}>
            {pending ? "Saving..." : (submitLabel ?? (mode === "create" ? "Add employee" : "Save changes"))}
          </Button>
          <LinkButton href={cancelHref} variant="outlined" color="secondary" size="large">
            Cancel
          </LinkButton>
        </Box>
      </Stack>
    </Box>
  );
}
