"use client";

import { startTransition, useActionState, useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Add from "@mui/icons-material/Add";
import { createTemplateAction, type ActionResult } from "@/modules/onboarding/actions";

const empty: ActionResult = {};

export default function NewTemplateButton() {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(createTemplateAction, empty);
  const errors = state.fieldErrors ?? {};

  return (
    <>
      <Button variant="contained" startIcon={<Add />} onClick={() => setOpen(true)}>
        New template
      </Button>
      <Dialog open={open} onClose={() => !pending && setOpen(false)} fullWidth maxWidth="sm" aria-labelledby="new-template-title">
        <Box
          component="form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            startTransition(() => formAction(data));
          }}
        >
          <DialogTitle id="new-template-title">New onboarding template</DialogTitle>
          <DialogContent>
            <Stack spacing={2.5} sx={{ pt: 1 }}>
              {state.error && !state.fieldErrors && (
                <Alert severity="error" role="alert">
                  {state.error}
                </Alert>
              )}
              <TextField name="name" label="Template name" required fullWidth autoFocus error={Boolean(errors.name)} helperText={errors.name ?? "For example: Intern Day-1, or Sales joiner."} />
              <TextField name="description" label="Description" fullWidth multiline minRows={2} error={Boolean(errors.description)} helperText={errors.description ?? "Optional. When should this template be used?"} />
              <Alert severity="info" variant="outlined">
                You add the tasks on the next screen. A template needs at least one task before it can be used for a joiner.
              </Alert>
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setOpen(false)} color="secondary" disabled={pending}>
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={pending}>
              {pending ? "Creating..." : "Create template"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>
    </>
  );
}
