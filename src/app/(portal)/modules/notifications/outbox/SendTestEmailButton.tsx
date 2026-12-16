"use client";

import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import Email from "@mui/icons-material/Email";
import { sendTestEmailAction, type NotificationActionResult } from "@/modules/notifications/actions";

export default function SendTestEmailButton() {
  const [busy, startTransition] = useTransition();
  const [result, setResult] = useState<NotificationActionResult | null>(null);
  return (
    <>
      <Button variant="contained" startIcon={<Email />} disabled={busy} onClick={() => startTransition(async () => setResult(await sendTestEmailAction()))}>
        {busy ? "Sending..." : "Send test email to me"}
      </Button>
      <Snackbar open={result !== null} autoHideDuration={8000} onClose={() => setResult(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {result ? (
          <Alert severity={result.error ? "error" : "success"} variant="filled" onClose={() => setResult(null)} sx={{ maxWidth: 560 }}>
            {result.error ?? result.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}
