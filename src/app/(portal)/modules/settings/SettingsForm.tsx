"use client";

import { useActionState, useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { removeCompanyLogoAction, saveCompanyLogoAction, saveCompanyProfileAction, type SettingsActionResult } from "@/modules/settings/actions";
import type { CompanySettingsView } from "@/modules/settings/queries";
import { LOGO_ACCEPT } from "@/modules/settings/rules";

const initial: SettingsActionResult = {};

export default function SettingsForm({ settings }: { settings: CompanySettingsView }) {
  const [profileState, profileAction, profilePending] = useActionState(saveCompanyProfileAction, initial);
  const [logoState, logoAction, logoPending] = useActionState(saveCompanyLogoAction, initial);
  const [removeMessage, setRemoveMessage] = useState<string | null>(null);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [removing, startRemove] = useTransition();

  const [companyName, setCompanyName] = useState(settings.companyName);
  const [legalName, setLegalName] = useState(settings.legalName);
  const [address, setAddress] = useState(settings.address);
  const [city, setCity] = useState(settings.city);
  const [stateName, setStateName] = useState(settings.state);
  const [pinCode, setPinCode] = useState(settings.pinCode);
  const [phone, setPhone] = useState(settings.phone);
  const [email, setEmail] = useState(settings.email);
  const [website, setWebsite] = useState(settings.website);
  const [logoName, setLogoName] = useState("");

  return (
    <Stack spacing={3}>
      <Card variant="outlined">
        <CardContent>
          <Typography variant="h6" component="h2" sx={{ mb: 2 }}>
            Company profile
          </Typography>
          <Stack component="form" action={profileAction} spacing={2}>
            {profileState.error && (
              <Alert severity="error" role="alert">
                {profileState.error}
              </Alert>
            )}
            {profileState.ok && profileState.message && (
              <Alert severity="success" role="status">
                {profileState.message}
              </Alert>
            )}
            <TextField name="companyName" label="Company name" value={companyName} onChange={(e) => setCompanyName(e.target.value)} required fullWidth disabled={profilePending} />
            <TextField name="legalName" label="Legal name" value={legalName} onChange={(e) => setLegalName(e.target.value)} fullWidth disabled={profilePending} helperText="Optional. Use this if the registered name is different." />
            <TextField name="address" label="Address" value={address} onChange={(e) => setAddress(e.target.value)} fullWidth multiline minRows={2} disabled={profilePending} />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField name="city" label="City" value={city} onChange={(e) => setCity(e.target.value)} fullWidth disabled={profilePending} />
              <TextField name="state" label="State" value={stateName} onChange={(e) => setStateName(e.target.value)} fullWidth disabled={profilePending} />
              <TextField name="pinCode" label="PIN code" value={pinCode} onChange={(e) => setPinCode(e.target.value)} fullWidth disabled={profilePending} slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 6 } }} />
            </Stack>
            <TextField name="phone" label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} fullWidth disabled={profilePending} />
            <TextField name="email" label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} fullWidth disabled={profilePending} />
            <TextField name="website" label="Website" value={website} onChange={(e) => setWebsite(e.target.value)} fullWidth disabled={profilePending} helperText="Start with https://" />
            <Button type="submit" variant="contained" disabled={profilePending} sx={{ alignSelf: "flex-start" }}>
              {profilePending ? "Saving..." : "Save company profile"}
            </Button>
          </Stack>
        </CardContent>
      </Card>

      <Card variant="outlined">
        <CardContent>
          <Typography variant="h6" component="h2">
            Company logo
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, mb: 2 }}>
            PNG, JPG or WebP, up to 1 MB. The sign-in page and the top bar use this logo. If you remove it, the SolidCAM logo comes back.
          </Typography>
          <Box
            component="img"
            src={settings.hasLogo ? `/api/settings/logo?v=${settings.logoVersion}` : "/solidcam-logo.svg"}
            alt={settings.hasLogo ? `${settings.companyName} logo` : "SolidCAM logo"}
            sx={{ display: "block", maxWidth: 220, maxHeight: 72, width: "auto", height: "auto", mb: 2 }}
          />
          <Stack component="form" action={logoAction} spacing={2}>
            {logoState.error && (
              <Alert severity="error" role="alert">
                {logoState.error}
              </Alert>
            )}
            {logoState.ok && logoState.message && (
              <Alert severity="success" role="status">
                {logoState.message}
              </Alert>
            )}
            {removeError && (
              <Alert severity="error" role="alert">
                {removeError}
              </Alert>
            )}
            {removeMessage && (
              <Alert severity="success" role="status">
                {removeMessage}
              </Alert>
            )}
            <Button variant="outlined" component="label" color="secondary" disabled={logoPending || removing} sx={{ alignSelf: "flex-start" }}>
              Choose logo
              <input hidden type="file" name="logo" accept={LOGO_ACCEPT} onChange={(e) => setLogoName(e.target.files?.[0]?.name ?? "")} />
            </Button>
            <Typography variant="body2" color="text.secondary">
              {logoName ? `Selected: ${logoName}` : "No new file selected."}
            </Typography>
            <Button type="submit" variant="contained" disabled={logoPending || removing} sx={{ alignSelf: "flex-start" }}>
              {logoPending ? "Saving..." : "Save logo"}
            </Button>
          </Stack>
          {settings.hasLogo && (
            <Button
              color="secondary"
              disabled={logoPending || removing}
              sx={{ mt: 1 }}
              onClick={() => {
                setRemoveError(null);
                setRemoveMessage(null);
                setConfirmRemove(true);
              }}
            >
              {removing ? "Removing..." : "Remove logo"}
            </Button>
          )}
        </CardContent>
      </Card>

      <Dialog open={confirmRemove} onClose={() => !removing && setConfirmRemove(false)} fullWidth maxWidth="xs">
        <DialogTitle>Remove the company logo?</DialogTitle>
        <DialogContent>
          <DialogContentText>The sign-in page and the top bar will show the SolidCAM logo again.</DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setConfirmRemove(false)} color="secondary" disabled={removing}>
            Keep it
          </Button>
          <Button
            variant="contained"
            color="error"
            disabled={removing}
            onClick={() => {
              startRemove(async () => {
                const result = await removeCompanyLogoAction();
                if (result.error) {
                  setRemoveError(result.error);
                  return;
                }
                setConfirmRemove(false);
                setRemoveMessage(result.message ?? "Company logo removed.");
              });
            }}
          >
            {removing ? "Removing..." : "Remove logo"}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
