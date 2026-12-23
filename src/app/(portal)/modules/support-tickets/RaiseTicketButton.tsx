"use client";

import { useActionState, useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import MenuItem from "@mui/material/MenuItem";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Add from "@mui/icons-material/Add";
import { raiseTicketAction, type TicketActionResult } from "@/modules/support-tickets/actions";

const initial: TicketActionResult = {};

export default function RaiseTicketButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="contained" startIcon={<Add />} onClick={() => setOpen(true)}>
        Raise a ticket
      </Button>
      {open && <RaiseDialog onClose={() => setOpen(false)} />}
    </>
  );
}

function RaiseDialog({ onClose }: { onClose: () => void }) {
  const [state, formAction, pending] = useActionState(raiseTicketAction, initial);
  if (state.ok) {
    return (
      <Dialog open onClose={onClose} fullWidth maxWidth="sm">
        <DialogTitle>Ticket raised</DialogTitle>
        <DialogContent>
          <Alert severity="success">{state.message}</Alert>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} variant="contained">
            Done
          </Button>
        </DialogActions>
      </Dialog>
    );
  }
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" aria-labelledby="raise-ticket-title">
      <form action={formAction} noValidate>
        <DialogTitle id="raise-ticket-title">Raise a support ticket</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            {state.error && <Alert severity="error">{state.error}</Alert>}
            <TextField name="kind" label="Type" select defaultValue="PROBLEM" fullWidth>
              <MenuItem value="REQUEST">Request</MenuItem>
              <MenuItem value="PROBLEM">Problem</MenuItem>
            </TextField>
            <TextField name="title" label="Title" required fullWidth />
            <TextField name="details" label="What do you need?" required fullWidth multiline minRows={4} helperText="Do not include PAN, Aadhaar or passwords." />
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose} color="secondary">
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={pending}>
            {pending ? "Sending..." : "Send ticket"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
