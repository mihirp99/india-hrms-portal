"use client";

import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import { retryEmailAction, type NotificationActionResult } from "@/modules/notifications/actions";

export default function OutboxRowActions({ emailId }: { emailId: string }) {
  const [busy, startTransition] = useTransition();
  const [result, setResult] = useState<NotificationActionResult | null>(null);
  return (
    <>
      <Button size="small" variant="outlined" color="secondary" disabled={busy} onClick={() => startTransition(async () => setResult(await retryEmailAction(emailId)))}>
        {busy ? "Sending..." : "Retry"}
      </Button>
      <Snackbar open={result !== null} autoHideDuration={6000} onClose={() => setResult(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {result ? (
          <Alert severity={result.error ? "error" : "success"} variant="filled" onClose={() => setResult(null)} sx={{ maxWidth: 560 }}>
            {result.error ?? result.message}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}
