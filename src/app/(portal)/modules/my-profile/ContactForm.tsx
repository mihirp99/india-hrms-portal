"use client";

import { useActionState, useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { updateOwnContactAction, type ProfileActionResult } from "@/modules/my-profile/actions";

interface Props {
  personalEmail: string;
  phone: string;
  address: string;
  emergencyContactName: string;
  emergencyContactPhone: string;
}

const initial: ProfileActionResult = {};

export default function ContactForm({ personalEmail, phone, address, emergencyContactName, emergencyContactPhone }: Props) {
  const [state, action, pending] = useActionState(updateOwnContactAction, initial);
  const [personalEmailValue, setPersonalEmailValue] = useState(personalEmail);
  const [phoneValue, setPhoneValue] = useState(phone);
  const [addressValue, setAddressValue] = useState(address);
  const [emergencyName, setEmergencyName] = useState(emergencyContactName);
  const [emergencyPhone, setEmergencyPhone] = useState(emergencyContactPhone);

  return (
    <Stack component="form" action={action} spacing={2}>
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
      <TextField name="personalEmail" label="Personal email" type="email" value={personalEmailValue} onChange={(e) => setPersonalEmailValue(e.target.value)} disabled={pending} fullWidth />
      <TextField name="phone" label="Mobile number" value={phoneValue} onChange={(e) => setPhoneValue(e.target.value)} disabled={pending} fullWidth helperText="10-digit Indian mobile. +91 is optional." />
      <TextField name="address" label="Address" value={addressValue} onChange={(e) => setAddressValue(e.target.value)} disabled={pending} fullWidth multiline minRows={2} slotProps={{ htmlInput: { maxLength: 500 } }} />
      <TextField name="emergencyContactName" label="Emergency contact name" value={emergencyName} onChange={(e) => setEmergencyName(e.target.value)} disabled={pending} fullWidth />
      <TextField name="emergencyContactPhone" label="Emergency contact phone" value={emergencyPhone} onChange={(e) => setEmergencyPhone(e.target.value)} disabled={pending} fullWidth />
      <Button type="submit" variant="contained" disabled={pending} sx={{ alignSelf: "flex-start" }}>
        {pending ? "Saving..." : "Save contact details"}
      </Button>
    </Stack>
  );
}
