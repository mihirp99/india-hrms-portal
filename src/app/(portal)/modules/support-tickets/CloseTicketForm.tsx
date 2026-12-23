"use client";

import { useActionState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import { closeTicketAction, type TicketActionResult } from "@/modules/support-tickets/actions";

const initial: TicketActionResult = {};

export default function CloseTicketForm({ ticketId }: { ticketId: string }) {
  const [state, formAction, pending] = useActionState(closeTicketAction, initial);
  return (
    <Stack component="form" action={formAction} spacing={1.5}>
      <input type="hidden" name="ticketId" value={ticketId} />
      {state.error && <Alert severity="error">{state.error}</Alert>}
      {state.ok && <Alert severity="success">{state.message}</Alert>}
      <TextField name="note" label="Closing note" fullWidth multiline minRows={2} helperText="Optional. The person who raised the ticket can read this." />
      <Button type="submit" variant="contained" disabled={pending || state.ok} sx={{ alignSelf: "flex-start" }}>
        {pending ? "Closing..." : "Close ticket"}
      </Button>
    </Stack>
  );
}
