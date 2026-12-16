"use client";

import { startTransition, useActionState, useState, useTransition } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import FormControlLabel from "@mui/material/FormControlLabel";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Snackbar from "@mui/material/Snackbar";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import Add from "@mui/icons-material/Add";
import ArrowDownward from "@mui/icons-material/ArrowDownward";
import ArrowUpward from "@mui/icons-material/ArrowUpward";
import {
  addTemplateItemAction,
  deleteTemplateAction,
  deleteTemplateItemAction,
  moveTemplateItemAction,
  setDefaultTemplateAction,
  setTemplateActiveAction,
  updateTemplateAction,
  updateTemplateItemAction,
  type ActionResult,
} from "@/modules/onboarding/actions";
import { MAX_OFFSET_DAYS, MIN_OFFSET_DAYS, OWNER_ROLES, OWNER_ROLE_LABELS, offsetLabel, type OwnerRole } from "@/modules/onboarding/rules";
import type { TemplateDetail } from "@/modules/onboarding/queries";

type Item = TemplateDetail["items"][number];

interface Props {
  template: TemplateDetail;
  canEdit: boolean;
}

const empty: ActionResult = {};

export default function TemplateEditor({ template, canEdit }: Props) {
  const [toast, setToast] = useState<{ severity: "success" | "error"; text: string } | null>(null);
  const [itemDialog, setItemDialog] = useState<{ item: Item | null } | null>(null);
  const [removing, setRemoving] = useState<Item | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, startBusy] = useTransition();
  const [state, formAction, saving] = useActionState(updateTemplateAction.bind(null, template.id), empty);
  const errors = state.fieldErrors ?? {};

  function run(task: () => Promise<ActionResult>, after?: () => void) {
    startBusy(async () => {
      const result = await task();
      setToast(result.error ? { severity: "error", text: result.error } : { severity: "success", text: result.message ?? "Saved." });
      if (!result.error) after?.();
    });
  }

  return (
    <>
      <Box>
        <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", flexWrap: "wrap" }}>
          <Typography variant="h4" component="h1" sx={{ overflowWrap: "anywhere" }}>
            {template.name}
          </Typography>
          {template.isDefault && <Chip color="primary" size="small" label="Default" />}
          <Chip size="small" variant="outlined" color={template.isActive ? "success" : "default"} label={template.isActive ? "Active" : "Inactive"} />
        </Box>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          {template.description || "No description."} Used for {template.usedCount} {template.usedCount === 1 ? "onboarding" : "onboardings"}.
        </Typography>
      </Box>

      {canEdit && (
        <Paper variant="outlined" sx={{ p: 2 }} component="section" aria-labelledby="template-details-title">
          <Typography id="template-details-title" variant="h6" component="h2" sx={{ mb: 1.5 }}>
            Template details
          </Typography>
          <Box
            component="form"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              const data = new FormData(event.currentTarget);
              startTransition(() => formAction(data));
            }}
          >
            <Stack spacing={2}>
              {state.error && !state.fieldErrors && (
                <Alert severity="error" role="alert">
                  {state.error}
                </Alert>
              )}
              {state.ok && <Alert severity="success">{state.message}</Alert>}
              <TextField name="name" label="Name" defaultValue={template.name} required fullWidth error={Boolean(errors.name)} helperText={errors.name} />
              <TextField name="description" label="Description" defaultValue={template.description ?? ""} fullWidth multiline minRows={2} error={Boolean(errors.description)} helperText={errors.description} />
              <Stack direction="row" sx={{ gap: 1.5, flexWrap: "wrap" }}>
                <Button type="submit" variant="contained" disabled={saving}>
                  {saving ? "Saving..." : "Save details"}
                </Button>
                {template.isActive ? (
                  <Button variant="outlined" color="secondary" disabled={busy} onClick={() => run(() => setTemplateActiveAction(template.id, false))}>
                    Deactivate
                  </Button>
                ) : (
                  <Button variant="outlined" color="success" disabled={busy} onClick={() => run(() => setTemplateActiveAction(template.id, true))}>
                    Activate
                  </Button>
                )}
                {!template.isDefault && template.isActive && (
                  <Button variant="outlined" color="secondary" disabled={busy} onClick={() => run(() => setDefaultTemplateAction(template.id))}>
                    Make default
                  </Button>
                )}
                <Tooltip title={template.usedCount > 0 ? "Used for onboardings, so it can only be deactivated." : "Delete this template"}>
                  <span>
                    <Button variant="outlined" color="error" disabled={busy || template.usedCount > 0} onClick={() => setDeleting(true)}>
                      Delete
                    </Button>
                  </span>
                </Tooltip>
              </Stack>
              <Typography variant="body2" color="text.secondary">
                Inactive templates are not offered when a joiner is registered. A template that has been used is never deleted, only deactivated.
              </Typography>
            </Stack>
          </Box>
        </Paper>
      )}

      <Box component="section" aria-labelledby="template-items-title">
        <Box sx={{ display: "flex", gap: 2, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", mb: 1.5 }}>
          <Typography id="template-items-title" variant="h5" component="h2">
            Tasks ({template.items.length})
          </Typography>
          {canEdit && (
            <Button variant="contained" startIcon={<Add />} onClick={() => setItemDialog({ item: null })}>
              Add task
            </Button>
          )}
        </Box>
        {template.items.length === 0 ? (
          <Paper variant="outlined" sx={{ py: 5, textAlign: "center" }}>
            <Typography sx={{ fontWeight: 600 }}>This template has no tasks yet.</Typography>
            <Typography variant="body2" color="text.secondary">
              {canEdit ? "Add the first task. A template needs at least one task before it can be used." : "An Admin can add tasks."}
            </Typography>
          </Paper>
        ) : (
          <Stack spacing={1} component="ol" sx={{ listStyle: "none", m: 0, p: 0 }} aria-label="Template tasks in order">
            {template.items.map((item, index) => (
              <Box component="li" key={item.id}>
                <Card variant="outlined" sx={{ p: 1.5 }}>
                  <Box sx={{ display: "flex", gap: 1.5, alignItems: "flex-start" }}>
                    <Box sx={{ width: 28, height: 28, borderRadius: "50%", bgcolor: "secondary.main", color: "secondary.contrastText", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13, flexShrink: 0, mt: 0.25 }} aria-hidden>
                      {index + 1}
                    </Box>
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>{item.title}</Typography>
                      <Stack direction="row" sx={{ gap: 0.75, flexWrap: "wrap", my: 0.5 }}>
                        <Chip size="small" variant="outlined" label={`Owner: ${OWNER_ROLE_LABELS[item.ownerRole]}`} />
                        <Chip size="small" variant="outlined" label={offsetLabel(item.dueOffsetDays)} />
                        <Chip size="small" variant="outlined" color={item.isRequired ? "warning" : "default"} label={item.isRequired ? "Required" : "Optional"} />
                      </Stack>
                      {item.description && (
                        <Typography variant="body2" color="text.secondary">
                          {item.description}
                        </Typography>
                      )}
                      {canEdit && (
                        <Stack direction="row" sx={{ gap: 1, mt: 1, flexWrap: "wrap" }}>
                          <Button size="small" variant="outlined" color="secondary" onClick={() => setItemDialog({ item })}>
                            Edit
                          </Button>
                          <Button size="small" variant="text" color="error" onClick={() => setRemoving(item)}>
                            Remove
                          </Button>
                        </Stack>
                      )}
                    </Box>
                    {canEdit && (
                      <Box sx={{ display: "flex", flexDirection: "column", flexShrink: 0 }}>
                        <IconButton size="small" aria-label={`Move up: ${item.title}`} disabled={busy || index === 0} onClick={() => run(() => moveTemplateItemAction(item.id, "up"))}>
                          <ArrowUpward fontSize="small" />
                        </IconButton>
                        <IconButton size="small" aria-label={`Move down: ${item.title}`} disabled={busy || index === template.items.length - 1} onClick={() => run(() => moveTemplateItemAction(item.id, "down"))}>
                          <ArrowDownward fontSize="small" />
                        </IconButton>
                      </Box>
                    )}
                  </Box>
                </Card>
              </Box>
            ))}
          </Stack>
        )}
      </Box>

      {itemDialog && (
        <ItemDialog
          key={itemDialog.item?.id ?? "new"}
          templateId={template.id}
          item={itemDialog.item}
          onClose={() => setItemDialog(null)}
          onDone={(text) => {
            setItemDialog(null);
            setToast({ severity: "success", text });
          }}
        />
      )}

      <Dialog open={removing !== null} onClose={() => !busy && setRemoving(null)} fullWidth maxWidth="xs">
        <DialogTitle>Remove this task?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            &ldquo;{removing?.title}&rdquo; is removed from the template. Onboardings that already started keep their copy of the task.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="secondary" onClick={() => setRemoving(null)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" color="error" disabled={busy} onClick={() => removing && run(() => deleteTemplateItemAction(removing.id), () => setRemoving(null))}>
            Remove task
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={deleting} onClose={() => !busy && setDeleting(false)} fullWidth maxWidth="xs">
        <DialogTitle>Delete this template?</DialogTitle>
        <DialogContent>
          <DialogContentText>&ldquo;{template.name}&rdquo; and its tasks are deleted. It has never been used for an onboarding.</DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button color="secondary" onClick={() => setDeleting(false)} disabled={busy}>
            Cancel
          </Button>
          <Button variant="contained" color="error" disabled={busy} onClick={() => run(() => deleteTemplateAction(template.id))}>
            Delete template
          </Button>
        </DialogActions>
      </Dialog>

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

function ItemDialog({ templateId, item, onClose, onDone }: { templateId: string; item: Item | null; onClose: () => void; onDone: (text: string) => void }) {
  const [values, setValues] = useState({
    title: item?.title ?? "",
    description: item?.description ?? "",
    ownerRole: (item?.ownerRole ?? "HR") as OwnerRole,
    dueOffsetDays: item ? String(item.dueOffsetDays) : "0",
    isRequired: item?.isRequired ?? true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  function submit() {
    setErrors({});
    setError(null);
    startTransition(async () => {
      const payload = { ...values, isRequired: String(values.isRequired) };
      const result = item ? await updateTemplateItemAction(item.id, payload) : await addTemplateItemAction(templateId, payload);
      if (result.error) {
        setError(result.fieldErrors ? "Check the highlighted fields." : result.error);
        setErrors(result.fieldErrors ?? {});
        return;
      }
      onDone(result.message ?? "Saved.");
    });
  }

  return (
    <Dialog open onClose={() => !busy && onClose()} fullWidth maxWidth="sm" aria-labelledby="item-dialog-title">
      <DialogTitle id="item-dialog-title">{item ? "Edit task" : "Add task"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2.5} sx={{ pt: 1 }}>
          {error && (
            <Alert severity="error" role="alert">
              {error}
            </Alert>
          )}
          <TextField label="Title" value={values.title} onChange={(e) => setValues({ ...values, title: e.target.value })} required fullWidth autoFocus error={Boolean(errors.title)} helperText={errors.title} />
          <TextField label="Description" value={values.description} onChange={(e) => setValues({ ...values, description: e.target.value })} fullWidth multiline minRows={2} error={Boolean(errors.description)} helperText={errors.description ?? "Optional. Instructions for whoever does the task."} />
          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
            <TextField label="Owner" select value={values.ownerRole} onChange={(e) => setValues({ ...values, ownerRole: e.target.value as OwnerRole })} fullWidth slotProps={{ select: { native: true }, inputLabel: { shrink: true } }} error={Boolean(errors.ownerRole)} helperText={errors.ownerRole ?? "Reporting manager = the joiner's manager (HR if there is none)."}>
              {OWNER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {OWNER_ROLE_LABELS[r]}
                </option>
              ))}
            </TextField>
            <TextField
              label="Due (days from joining)"
              type="number"
              value={values.dueOffsetDays}
              onChange={(e) => setValues({ ...values, dueOffsetDays: e.target.value })}
              fullWidth
              required
              error={Boolean(errors.dueOffsetDays)}
              helperText={errors.dueOffsetDays ?? "0 = joining day, -2 = two days before, 7 = a week after. Weekends are not adjusted."}
              slotProps={{ htmlInput: { min: MIN_OFFSET_DAYS, max: MAX_OFFSET_DAYS, step: 1 } }}
            />
          </Box>
          <FormControlLabel control={<Checkbox checked={values.isRequired} onChange={(e) => setValues({ ...values, isRequired: e.target.checked })} />} label="Required (must be done before the onboarding can be completed, and cannot be skipped)" />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} color="secondary" disabled={busy}>
          Cancel
        </Button>
        <Button variant="contained" onClick={submit} disabled={busy}>
          {busy ? "Saving..." : item ? "Save task" : "Add task"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
