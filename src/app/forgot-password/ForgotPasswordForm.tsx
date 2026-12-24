"use client";

import { useActionState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Link from "next/link";
import MuiLink from "@mui/material/Link";
import { forgotPasswordAction, type ForgotPasswordState } from "./actions";

const initial: ForgotPasswordState = {};

export default function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(forgotPasswordAction, initial);

  return (
    <Box component="form" action={formAction} noValidate>
      <Stack spacing={2.5}>
        {state.error && (
          <Alert severity="error" role="alert">
            {state.error}
          </Alert>
        )}
        {state.message && (
          <Alert severity="success" role="status">
            {state.message}
          </Alert>
        )}
        {state.devResetPath && (
          <Alert severity="info">
            Development only: mail is not configured, so use this reset link:{" "}
            <MuiLink component={Link} href={state.devResetPath}>
              Open reset page
            </MuiLink>
          </Alert>
        )}
        {!state.message && (
          <TextField name="email" label="Work email" type="email" autoComplete="username" defaultValue={state.email} autoFocus required fullWidth />
        )}
        {!state.message && (
          <Button type="submit" variant="contained" size="large" disabled={pending} fullWidth>
            {pending ? "Sending..." : "Send reset link"}
          </Button>
        )}
        <MuiLink component={Link} href="/login" variant="body2" underline="hover">
          Back to sign in
        </MuiLink>
      </Stack>
    </Box>
  );
}
