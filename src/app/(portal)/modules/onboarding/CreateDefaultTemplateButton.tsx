"use client";

import { useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Snackbar from "@mui/material/Snackbar";
import PlaylistAddCheck from "@mui/icons-material/PlaylistAddCheck";
import { createDefaultTemplateAction } from "@/modules/onboarding/actions";

export default function CreateDefaultTemplateButton({ variant = "contained" }: { variant?: "contained" | "outlined" }) {
  const [busy, startTransition] = useTransition();
  const [toast, setToast] = useState<{ severity: "success" | "error"; text: string } | null>(null);

  return (
    <>
      <Button
        variant={variant}
        startIcon={<PlaylistAddCheck />}
        disabled={busy}
        onClick={() =>
          startTransition(async () => {
            const result = await createDefaultTemplateAction();
            setToast(result.error ? { severity: "error", text: result.error } : { severity: "success", text: result.message ?? "Done." });
          })
        }
      >
        {busy ? "Creating..." : "Create default Day-1 template"}
      </Button>
      <Snackbar open={toast !== null} autoHideDuration={6000} onClose={() => setToast(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {toast ? (
          <Alert severity={toast.severity} variant="filled" onClose={() => setToast(null)}>
            {toast.text}
          </Alert>
        ) : undefined}
      </Snackbar>
    </>
  );
}
