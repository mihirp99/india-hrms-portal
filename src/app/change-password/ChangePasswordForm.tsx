"use client";

import { useActionState, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { changePasswordAction, type ChangePasswordState } from "./actions";

const initialState: ChangePasswordState = {};

export default function ChangePasswordForm({ forced }: { forced: boolean }) {
  const [state, formAction, pending] = useActionState(changePasswordAction, initialState);
  const [current, setCurrent] = useState("");

  return (
    <Box component="form" action={formAction} noValidate>
      <Stack spacing={2.5}>
        {state.error && (
          <Alert severity="error" role="alert">
            {state.error}
          </Alert>
        )}
        <TextField
          name="currentPassword"
          label={forced ? "Temporary password" : "Current password"}
          type="password"
          autoComplete="current-password"
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          autoFocus
          required
          fullWidth
        />
        <TextField
          name="newPassword"
          label="New password"
          type="password"
          autoComplete="new-password"
          helperText="At least 10 characters, with upper-case, lower-case and a number."
          required
          fullWidth
        />
        <TextField name="confirmPassword" label="Repeat new password" type="password" autoComplete="new-password" required fullWidth />
        <Button type="submit" variant="contained" size="large" disabled={pending} fullWidth>
          {pending ? "Saving..." : "Save new password"}
        </Button>
      </Stack>
    </Box>
  );
}
