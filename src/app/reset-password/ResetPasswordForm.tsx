"use client";

import { useActionState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { resetPasswordAction, type ResetPasswordState } from "./actions";

const initial: ResetPasswordState = {};

export default function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(resetPasswordAction, initial);

  return (
    <Box component="form" action={formAction} noValidate>
      <Stack spacing={2.5}>
        {state.error && (
          <Alert severity="error" role="alert">
            {state.error}
          </Alert>
        )}
        <input type="hidden" name="token" value={token} />
        <TextField
          name="newPassword"
          label="New password"
          type="password"
          autoComplete="new-password"
          helperText="At least 10 characters, with upper-case, lower-case and a number."
          autoFocus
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
