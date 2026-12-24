"use client";

import { useActionState, useRef } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import MuiLink from "@mui/material/Link";
import PasswordField from "@/components/PasswordField";
import { loginAction, type LoginState } from "./actions";

export interface QuickLogin {
  label: string;
  email: string;
  password: string;
}

const initialState: LoginState = {};

export default function LoginForm({ quickLogins }: { quickLogins: QuickLogin[] }) {
  const [state, formAction, pending] = useActionState(loginAction, initialState);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  function fill(q: QuickLogin) {
    if (emailRef.current) emailRef.current.value = q.email;
    if (passwordRef.current) passwordRef.current.value = q.password;
  }

  return (
    <Box component="form" action={formAction} noValidate>
      <Stack spacing={2.5}>
        {state.error && (
          <Alert severity="error" role="alert">
            {state.error}
          </Alert>
        )}
        <TextField
          inputRef={emailRef}
          name="email"
          label="Work email"
          type="email"
          autoComplete="username"
          defaultValue={state.email}
          autoFocus
          required
          fullWidth
        />
        <PasswordField
          inputRef={passwordRef}
          name="password"
          label="Password"
          autoComplete="current-password"
          required
          fullWidth
        />
        <Box sx={{ textAlign: "right", mt: -1 }}>
          <MuiLink component={Link} href="/forgot-password" variant="body2" underline="hover">
            Forgot password?
          </MuiLink>
        </Box>
        <Button type="submit" variant="contained" size="large" disabled={pending} fullWidth>
          {pending ? "Signing in..." : "Sign in"}
        </Button>

        {quickLogins.length > 0 && (
          <Box sx={{ pt: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: "block" }}>
              Development only - click a role to fill the test login, then press Sign in:
            </Typography>
            <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
              {quickLogins.map((q) => (
                <Chip key={q.email} label={q.label} onClick={() => fill(q)} variant="outlined" clickable />
              ))}
            </Stack>
          </Box>
        )}
      </Stack>
    </Box>
  );
}
