"use client";

import { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Typography from "@mui/material/Typography";
import ContentCopy from "@mui/icons-material/ContentCopy";

interface Props {
  title: string;
  name: string;
  email: string;
  password: string;
  onClose: () => void;
}

/** Shows a temporary password exactly once. Only a hash is stored, so it cannot be shown again. */
export default function TempPasswordDialog({ title, name, email, password, onClose }: Props) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const text = `India HRMS portal login\nName: ${name}\nEmail: ${email}\nTemporary password: ${password}\nYou will be asked to choose your own password at first sign-in.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="temp-password-title">
      <DialogTitle id="temp-password-title">{title}</DialogTitle>
      <DialogContent>
        <Alert severity="warning" sx={{ mb: 2 }}>
          This password is shown <strong>only once</strong>. Share it privately (not in a group chat). {name.split(" ")[0]} must choose a personal password at first sign-in.
        </Alert>
        <Box sx={{ display: "grid", gridTemplateColumns: "auto 1fr", gap: 1, alignItems: "baseline" }}>
          <Typography variant="body2" color="text.secondary">
            Email
          </Typography>
          <Typography sx={{ fontWeight: 600 }}>{email}</Typography>
          <Typography variant="body2" color="text.secondary">
            Temporary password
          </Typography>
          <Typography data-testid="temp-password" sx={{ fontFamily: "ui-monospace, Menlo, Consolas, monospace", fontSize: 20, fontWeight: 700, letterSpacing: "0.04em", userSelect: "all" }}>
            {password}
          </Typography>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button startIcon={<ContentCopy />} onClick={copy} variant="outlined">
          {copied ? "Copied" : "Copy login details"}
        </Button>
        <Button onClick={onClose} variant="contained">
          Done
        </Button>
      </DialogActions>
    </Dialog>
  );
}
