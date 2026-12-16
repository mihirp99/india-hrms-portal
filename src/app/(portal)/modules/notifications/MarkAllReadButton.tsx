"use client";

import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import DoneAll from "@mui/icons-material/DoneAll";
import { markAllNotificationsReadAction } from "@/modules/notifications/actions";

export default function MarkAllReadButton({ disabled }: { disabled: boolean }) {
  const [busy, startTransition] = useTransition();
  const [toast, setToast] = useState<string | null>(null);
  return (
    <>
      <Button
        variant="outlined"
        color="secondary"
        startIcon={<DoneAll />}
        disabled={disabled || busy}
        onClick={() =>
          startTransition(async () => {
            const result = await markAllNotificationsReadAction();
            setToast(result.error ?? result.message ?? "Done.");
          })
        }
      >
        Mark all read
      </Button>
      <Snackbar open={toast !== null} autoHideDuration={4000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert severity="success" variant="filled" onClose={() => setToast(null)}>
          {toast}
        </Alert>
      </Snackbar>
    </>
  );
}
