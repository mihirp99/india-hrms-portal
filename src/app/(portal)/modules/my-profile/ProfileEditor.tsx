"use client";

import { useActionState, useMemo, useState, type ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Checkbox from "@mui/material/Checkbox";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputLabel from "@mui/material/InputLabel";
import LinearProgress from "@mui/material/LinearProgress";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import BadgeOutlined from "@mui/icons-material/BadgeOutlined";
import CakeOutlined from "@mui/icons-material/CakeOutlined";
import ContactPhoneOutlined from "@mui/icons-material/ContactPhoneOutlined";
import EmailOutlined from "@mui/icons-material/EmailOutlined";
import FamilyRestroomOutlined from "@mui/icons-material/FamilyRestroomOutlined";
import HomeOutlined from "@mui/icons-material/HomeOutlined";
import LocationOnOutlined from "@mui/icons-material/LocationOnOutlined";
import PersonOutlined from "@mui/icons-material/PersonOutlined";
import PhoneOutlined from "@mui/icons-material/PhoneOutlined";
import WcOutlined from "@mui/icons-material/WcOutlined";
import { updateOwnProfileAction, type ProfileActionResult } from "@/modules/my-profile/actions";
import { DOCUMENT_KIND_LABELS, PROFILE_FILE_ACCEPT, formatByteSize, type ProfileDocumentKind } from "@/modules/my-profile/rules";

export interface ProfileEditorData {
  dateOfBirth: string;
  gender: string;
  personalEmail: string;
  workEmail: string;
  canEditWorkEmail: boolean;
  phone: string;
  panNumber: string;
  aadhaarNumber: string;
  uanNumber: string;
  fatherName: string;
  motherName: string;
  hasSpouse: "" | "YES" | "NO";
  spouseName: string;
  spouseRelation: "" | "HUSBAND" | "WIFE";
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
  emergencyContactAddress: string;
  permanentLine1: string;
  permanentLine2: string;
  permanentCountry: string;
  permanentState: string;
  permanentCity: string;
  permanentPin: string;
  currentSameAsPermanent: boolean;
  currentLine1: string;
  currentLine2: string;
  currentCountry: string;
  currentState: string;
  currentCity: string;
  currentPin: string;
  masks: { panNumber?: string; aadhaarLast4?: string; uanNumber?: string };
  documents: { id: string; kind: ProfileDocumentKind; originalName: string; contentType: string; byteSize: number }[];
  legacyAddress: string;
  canEdit: boolean;
  /** Super Admin must not see PAN, Aadhaar or UAN, including on their own profile. */
  hideStatutory?: boolean;
}

const initial: ProfileActionResult = {};

function Section({ title, icon, children }: { title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <Stack spacing={1.5}>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
        <Box sx={{ color: "primary.main", display: "flex" }}>{icon}</Box>
        <Typography variant="h6" component="h2">
          {title}
        </Typography>
      </Stack>
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))" } }}>{children}</Box>
    </Stack>
  );
}

function InfoCard({ icon, label, value, hint }: { icon: ReactNode; label: string; value: string; hint?: string }) {
  return (
    <Card variant="outlined" sx={{ p: 1.5, minHeight: 88 }}>
      <Stack direction="row" spacing={1.25} sx={{ alignItems: "flex-start" }}>
        <Box sx={{ color: "text.secondary", display: "flex", mt: 0.25 }}>{icon}</Box>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary">
            {label}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>
            {value || "-"}
          </Typography>
          {hint && (
            <Typography variant="caption" color="text.secondary">
              {hint}
            </Typography>
          )}
        </Box>
      </Stack>
    </Card>
  );
}

function DocumentRow({ kind, documents, canEdit }: { kind: ProfileDocumentKind; documents: ProfileEditorData["documents"]; canEdit: boolean }) {
  const doc = documents.find((item) => item.kind === kind);
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function upload(file: File) {
    setError(null);
    setMessage(null);
    setProgress(0);
    const body = new FormData();
    body.set("kind", kind);
    body.set("file", file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/my-profile/documents");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) setProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      setProgress(null);
      let payload: { error?: string; message?: string } = {};
      try {
        payload = JSON.parse(xhr.responseText) as { error?: string; message?: string };
      } catch {
        payload = { error: "The upload did not finish. Try again." };
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        setMessage(payload.message ?? "The document was saved.");
        window.location.reload();
      } else {
        setError(payload.error ?? "The upload failed. Try again.");
      }
    };
    xhr.onerror = () => {
      setProgress(null);
      setError("The upload failed. Check your connection and try again.");
    };
    xhr.send(body);
  }

  return (
    <Card variant="outlined" sx={{ p: 1.5, gridColumn: { lg: "span 1" } }}>
      <Typography variant="caption" color="text.secondary">
        {DOCUMENT_KIND_LABELS[kind]} document
      </Typography>
      {doc ? (
        <Stack spacing={0.75} sx={{ mt: 0.5 }}>
          <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>
            {doc.originalName}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {doc.contentType} · {formatByteSize(doc.byteSize)} · Uploaded
          </Typography>
          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
            <Button href={`/api/my-profile/documents/${doc.id}/file`} target="_blank" size="small" variant="outlined" color="secondary">
              Preview
            </Button>
            <Button href={`/api/my-profile/documents/${doc.id}/file?download=1`} size="small" variant="outlined" color="secondary">
              Download
            </Button>
          </Stack>
        </Stack>
      ) : (
        <Typography variant="body2" sx={{ mt: 0.5 }}>
          No file uploaded yet.
        </Typography>
      )}
      {canEdit && (
        <Button component="label" size="small" variant="contained" sx={{ mt: 1 }} disabled={progress !== null}>
          {doc ? "Replace file" : "Upload file"}
          <input
            hidden
            type="file"
            accept={PROFILE_FILE_ACCEPT}
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) upload(file);
              event.target.value = "";
            }}
          />
        </Button>
      )}
      {progress !== null && <LinearProgress variant="determinate" value={progress} sx={{ mt: 1 }} aria-label={`${DOCUMENT_KIND_LABELS[kind]} upload progress`} />}
      {error && (
        <Alert severity="error" sx={{ mt: 1 }}>
          {error}
        </Alert>
      )}
      {message && (
        <Alert severity="success" sx={{ mt: 1 }}>
          {message}
        </Alert>
      )}
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
        PDF, JPG, JPEG or PNG, up to 10 MB.
      </Typography>
    </Card>
  );
}

export default function ProfileEditor({ data }: { data: ProfileEditorData }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(updateOwnProfileAction, initial);
  const [form, setForm] = useState(data);
  const [confirmSame, setConfirmSame] = useState(false);

  const currentDiffers = useMemo(() => {
    return (
      form.currentLine1 !== form.permanentLine1 ||
      form.currentLine2 !== form.permanentLine2 ||
      form.currentCountry !== form.permanentCountry ||
      form.currentState !== form.permanentState ||
      form.currentCity !== form.permanentCity ||
      form.currentPin !== form.permanentPin
    );
  }, [form]);

  function set<K extends keyof ProfileEditorData>(key: K, value: ProfileEditorData[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function copyPermanent() {
    setForm((prev) => ({
      ...prev,
      currentSameAsPermanent: true,
      currentLine1: prev.permanentLine1,
      currentLine2: prev.permanentLine2,
      currentCountry: prev.permanentCountry,
      currentState: prev.permanentState,
      currentCity: prev.permanentCity,
      currentPin: prev.permanentPin,
    }));
    setConfirmSame(false);
  }

  if (!editing) {
    return (
      <Stack spacing={3}>
        {data.canEdit && (
          <Button
            variant="contained"
            onClick={() => {
              setForm({ ...data, panNumber: "", aadhaarNumber: "", uanNumber: "" });
              setEditing(true);
            }}
            sx={{ alignSelf: "flex-start" }}
          >
            Edit profile
          </Button>
        )}
        <Section title="Personal information" icon={<PersonOutlined fontSize="small" />}>
          <InfoCard icon={<CakeOutlined fontSize="small" />} label="Date of birth" value={data.dateOfBirth} hint="Read-only" />
          <InfoCard icon={<PersonOutlined fontSize="small" />} label="Gender" value={data.gender} hint="Read-only" />
          <InfoCard icon={<EmailOutlined fontSize="small" />} label="Company email" value={data.workEmail} hint={data.canEditWorkEmail ? "You can edit this while onboarding is open" : "Ask HR if this needs to change"} />
          <InfoCard icon={<EmailOutlined fontSize="small" />} label="Personal email" value={data.personalEmail} hint="You can edit this" />
          <InfoCard icon={<PhoneOutlined fontSize="small" />} label="Mobile number" value={data.phone} hint="You can edit this" />
          <InfoCard icon={<PersonOutlined fontSize="small" />} label="Father's name" value={data.fatherName} hint="You can edit this" />
          <InfoCard icon={<PersonOutlined fontSize="small" />} label="Mother's name" value={data.motherName} hint="You can edit this" />
        </Section>
        <Section title="Family information" icon={<FamilyRestroomOutlined fontSize="small" />}>
          <InfoCard icon={<FamilyRestroomOutlined fontSize="small" />} label="Spouse" value={data.hasSpouse === "YES" ? "Yes" : data.hasSpouse === "NO" ? "No" : "Not answered"} />
          {data.hasSpouse === "YES" && <InfoCard icon={<PersonOutlined fontSize="small" />} label="Spouse name" value={data.spouseName} />}
          {data.hasSpouse === "YES" && <InfoCard icon={<WcOutlined fontSize="small" />} label="Relation" value={data.spouseRelation === "HUSBAND" ? "Husband" : data.spouseRelation === "WIFE" ? "Wife" : ""} />}
        </Section>
        <Section title="Address information" icon={<HomeOutlined fontSize="small" />}>
          <InfoCard icon={<HomeOutlined fontSize="small" />} label="Permanent address" value={[data.permanentLine1, data.permanentLine2, data.permanentCity, data.permanentState, data.permanentPin, data.permanentCountry].filter(Boolean).join(", ") || data.legacyAddress} />
          <InfoCard icon={<LocationOnOutlined fontSize="small" />} label="Current address" value={data.currentSameAsPermanent ? "Same as permanent address" : [data.currentLine1, data.currentLine2, data.currentCity, data.currentState, data.currentPin, data.currentCountry].filter(Boolean).join(", ")} />
        </Section>
        {!data.hideStatutory && (
        <Section title="Statutory and identity" icon={<BadgeOutlined fontSize="small" />}>
          <InfoCard icon={<BadgeOutlined fontSize="small" />} label="PAN" value={data.masks.panNumber ?? "Not on file"} hint="Shown masked" />
          <InfoCard icon={<BadgeOutlined fontSize="small" />} label="Aadhaar" value={data.masks.aadhaarLast4 ?? "Not on file"} hint="Only the last 4 digits are stored" />
          <InfoCard icon={<BadgeOutlined fontSize="small" />} label="UAN" value={data.masks.uanNumber ?? "Not on file"} hint="Shown masked" />
          <DocumentRow kind="PAN" documents={data.documents} canEdit={data.canEdit} />
          <DocumentRow kind="AADHAAR" documents={data.documents} canEdit={data.canEdit} />
          <DocumentRow kind="UAN" documents={data.documents} canEdit={data.canEdit} />
        </Section>
        )}
        <Section title="Emergency contact" icon={<ContactPhoneOutlined fontSize="small" />}>
          <InfoCard icon={<PersonOutlined fontSize="small" />} label="Name" value={data.emergencyContactName} />
          <InfoCard icon={<FamilyRestroomOutlined fontSize="small" />} label="Relationship" value={data.emergencyContactRelation} />
          <InfoCard icon={<PhoneOutlined fontSize="small" />} label="Mobile number" value={data.emergencyContactPhone} />
          <InfoCard icon={<HomeOutlined fontSize="small" />} label="Address" value={data.emergencyContactAddress} />
        </Section>
      </Stack>
    );
  }

  return (
    <Stack component="form" action={action} spacing={3}>
      {state.error && (
        <Alert severity="error" role="alert">
          {state.error}
        </Alert>
      )}
      {state.ok && state.message && (
        <Alert severity="success" role="status">
          {state.message}
        </Alert>
      )}
      <Section title="Personal information" icon={<PersonOutlined fontSize="small" />}>
        <InfoCard icon={<CakeOutlined fontSize="small" />} label="Date of birth" value={data.dateOfBirth} hint="Read-only" />
        <InfoCard icon={<PersonOutlined fontSize="small" />} label="Gender" value={data.gender} hint="Read-only" />
        {form.canEditWorkEmail ? (
          <TextField name="workEmail" label="Company email" value={form.workEmail} onChange={(e) => set("workEmail", e.target.value)} disabled={pending} fullWidth helperText="This is also your portal sign-in while onboarding is open." />
        ) : (
          <input type="hidden" name="workEmail" value={form.workEmail} />
        )}
        <TextField name="personalEmail" label="Personal email" value={form.personalEmail} onChange={(e) => set("personalEmail", e.target.value)} disabled={pending} fullWidth />
        <TextField name="phone" label="Mobile number" value={form.phone} onChange={(e) => set("phone", e.target.value)} disabled={pending} fullWidth />
        <TextField name="fatherName" label="Father's name" value={form.fatherName} onChange={(e) => set("fatherName", e.target.value)} disabled={pending} fullWidth />
        <TextField name="motherName" label="Mother's name" value={form.motherName} onChange={(e) => set("motherName", e.target.value)} disabled={pending} fullWidth />
      </Section>
      <Section title="Family information" icon={<FamilyRestroomOutlined fontSize="small" />}>
        <FormControl fullWidth>
          <InputLabel id="spouse-label">Spouse</InputLabel>
          <Select labelId="spouse-label" name="hasSpouse" label="Spouse" value={form.hasSpouse || "NO"} onChange={(e) => set("hasSpouse", e.target.value as "YES" | "NO")} disabled={pending}>
            <MenuItem value="YES">Yes</MenuItem>
            <MenuItem value="NO">No</MenuItem>
          </Select>
        </FormControl>
        {(form.hasSpouse || "NO") === "YES" && (
          <>
            <TextField name="spouseName" label="Spouse name" value={form.spouseName} onChange={(e) => set("spouseName", e.target.value)} disabled={pending} required fullWidth />
            <FormControl fullWidth required>
              <InputLabel id="relation-label">Relation</InputLabel>
              <Select labelId="relation-label" name="spouseRelation" label="Relation" value={form.spouseRelation} onChange={(e) => set("spouseRelation", e.target.value as "HUSBAND" | "WIFE")} disabled={pending}>
                <MenuItem value="HUSBAND">Husband</MenuItem>
                <MenuItem value="WIFE">Wife</MenuItem>
              </Select>
            </FormControl>
          </>
        )}
      </Section>
      <Section title="Permanent address" icon={<HomeOutlined fontSize="small" />}>
        <TextField name="permanentLine1" label="Address line 1" value={form.permanentLine1} onChange={(e) => set("permanentLine1", e.target.value)} disabled={pending} fullWidth />
        <TextField name="permanentLine2" label="Address line 2" value={form.permanentLine2} onChange={(e) => set("permanentLine2", e.target.value)} disabled={pending} fullWidth />
        <TextField name="permanentCountry" label="Country" value={form.permanentCountry} onChange={(e) => set("permanentCountry", e.target.value)} disabled={pending} fullWidth />
        <TextField name="permanentState" label="State" value={form.permanentState} onChange={(e) => set("permanentState", e.target.value)} disabled={pending} fullWidth />
        <TextField name="permanentCity" label="City" value={form.permanentCity} onChange={(e) => set("permanentCity", e.target.value)} disabled={pending} fullWidth />
        <TextField name="permanentPin" label="PIN / ZIP code" value={form.permanentPin} onChange={(e) => set("permanentPin", e.target.value)} disabled={pending} fullWidth />
      </Section>
      <Section title="Current address" icon={<LocationOnOutlined fontSize="small" />}>
        <FormControlLabel
          control={
            <Checkbox
              checked={form.currentSameAsPermanent}
              onChange={(e) => {
                if (!e.target.checked) {
                  set("currentSameAsPermanent", false);
                  return;
                }
                const hasCurrent = Boolean(form.currentLine1 || form.currentCity || form.currentPin);
                if (hasCurrent && currentDiffers) setConfirmSame(true);
                else copyPermanent();
              }}
              disabled={pending}
            />
          }
          label="Same as permanent address"
        />
        <input type="hidden" name="currentSameAsPermanent" value={form.currentSameAsPermanent ? "true" : "false"} />
        <TextField name="currentLine1" label="Address line 1" value={form.currentLine1} onChange={(e) => set("currentLine1", e.target.value)} disabled={pending} slotProps={{ htmlInput: { readOnly: form.currentSameAsPermanent } }} fullWidth />
        <TextField name="currentLine2" label="Address line 2" value={form.currentLine2} onChange={(e) => set("currentLine2", e.target.value)} disabled={pending} slotProps={{ htmlInput: { readOnly: form.currentSameAsPermanent } }} fullWidth />
        <TextField name="currentCountry" label="Country" value={form.currentCountry} onChange={(e) => set("currentCountry", e.target.value)} disabled={pending} slotProps={{ htmlInput: { readOnly: form.currentSameAsPermanent } }} fullWidth />
        <TextField name="currentState" label="State" value={form.currentState} onChange={(e) => set("currentState", e.target.value)} disabled={pending} slotProps={{ htmlInput: { readOnly: form.currentSameAsPermanent } }} fullWidth />
        <TextField name="currentCity" label="City" value={form.currentCity} onChange={(e) => set("currentCity", e.target.value)} disabled={pending} slotProps={{ htmlInput: { readOnly: form.currentSameAsPermanent } }} fullWidth />
        <TextField name="currentPin" label="PIN / ZIP code" value={form.currentPin} onChange={(e) => set("currentPin", e.target.value)} disabled={pending} slotProps={{ htmlInput: { readOnly: form.currentSameAsPermanent } }} fullWidth />
      </Section>
      {!data.hideStatutory && (
      <Section title="Statutory and identity" icon={<BadgeOutlined fontSize="small" />}>
        <TextField name="panNumber" label="PAN number" value={form.panNumber} onChange={(e) => set("panNumber", e.target.value)} helperText={form.masks.panNumber ? `Saved as ${form.masks.panNumber}. Leave blank to keep it.` : "For example ABCDE1234F."} disabled={pending} fullWidth autoComplete="off" />
        <TextField name="aadhaarNumber" label="Aadhaar number" value={form.aadhaarNumber} onChange={(e) => set("aadhaarNumber", e.target.value)} helperText={form.masks.aadhaarLast4 ? `Saved as ${form.masks.aadhaarLast4}. Only the last 4 digits are stored. Leave blank to keep it.` : "12 digits. Only the last 4 digits are stored."} disabled={pending} fullWidth autoComplete="off" />
        <TextField name="uanNumber" label="UAN" value={form.uanNumber} onChange={(e) => set("uanNumber", e.target.value)} helperText={form.masks.uanNumber ? `Saved as ${form.masks.uanNumber}. Leave blank to keep it.` : "12 digits."} disabled={pending} fullWidth autoComplete="off" />
      </Section>
      )}
      <Section title="Emergency contact" icon={<ContactPhoneOutlined fontSize="small" />}>
        <TextField name="emergencyContactName" label="Emergency contact name" value={form.emergencyContactName} onChange={(e) => set("emergencyContactName", e.target.value)} disabled={pending} fullWidth />
        <TextField name="emergencyContactRelation" label="Relationship" value={form.emergencyContactRelation} onChange={(e) => set("emergencyContactRelation", e.target.value)} disabled={pending} fullWidth />
        <TextField name="emergencyContactPhone" label="Emergency contact mobile" value={form.emergencyContactPhone} onChange={(e) => set("emergencyContactPhone", e.target.value)} disabled={pending} fullWidth />
        <TextField name="emergencyContactAddress" label="Emergency contact address" value={form.emergencyContactAddress} onChange={(e) => set("emergencyContactAddress", e.target.value)} disabled={pending} fullWidth />
      </Section>
      <Stack direction="row" spacing={1}>
        <Button type="submit" variant="contained" disabled={pending}>
          {pending ? "Saving..." : "Save profile"}
        </Button>
        <Button
          type="button"
          variant="outlined"
          color="secondary"
          disabled={pending}
          onClick={() => {
            setForm({ ...data, panNumber: "", aadhaarNumber: "", uanNumber: "" });
            setEditing(false);
          }}
        >
          {state.ok ? "Back to profile" : "Cancel"}
        </Button>
      </Stack>
      <Dialog open={confirmSame} onClose={() => setConfirmSame(false)}>
        <DialogTitle>Replace the current address?</DialogTitle>
        <DialogContent>
          <Typography>The current address is different from the permanent address. Copying will replace the current address you entered.</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmSame(false)} color="secondary">
            Keep current address
          </Button>
          <Button onClick={copyPermanent} variant="contained">
            Use permanent address
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

export function ReadOnlyFact({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return <InfoCard icon={icon} label={label} value={value} hint="Read-only" />;
}
