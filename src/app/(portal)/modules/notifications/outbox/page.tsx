import type { Metadata } from "next";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireRole } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { OUTBOX_PAGE_SIZE, parseOutboxFilters, EMAIL_STATUSES, type OutboxFilters } from "@/modules/notifications/filters";
import { isEmailConfigured, listOutbox } from "@/modules/notifications/service";
import OutboxRowActions from "./OutboxRowActions";
import SendTestEmailButton from "./SendTestEmailButton";

export const metadata: Metadata = { title: "Email outbox" };

const STATUS_COLOR = { QUEUED: "info", SENT: "success", FAILED: "error", SKIPPED: "default" } as const;
const STATUS_LABEL = { QUEUED: "Waiting", SENT: "Sent", FAILED: "Failed", SKIPPED: "Skipped" } as const;

function href(filters: OutboxFilters, page: number): string {
  const p = new URLSearchParams();
  if (filters.status) p.set("status", filters.status);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return `/modules/notifications/outbox${qs ? `?${qs}` : ""}`;
}

/** Admin-only: every email the portal tried to send, with its outcome. Registered under the notifications module but restricted to Admin. */
export default async function EmailOutboxPage({ searchParams }: PageProps<"/modules/notifications/outbox">) {
  await requireRole("ADMIN", "SUPER_ADMIN");
  const filters = parseOutboxFilters(await searchParams);
  const { rows, total, pages, page, counts } = await listOutbox(filters);
  const configured = isEmailConfigured();

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h4" component="h1">
            Email outbox
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 680 }}>
            Every email the portal has sent or tried to send, newest first. Passwords are never sent by email. Times are in India Standard Time.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
          <LinkButton href="/modules/notifications" variant="outlined" color="secondary">
            Back to notifications
          </LinkButton>
          <SendTestEmailButton />
        </Stack>
      </Box>

      {configured ? (
        <Alert severity="success" variant="outlined">
          Email sending is set up on this server (SMTP settings found). Use &ldquo;Send test email to me&rdquo; to check that delivery works.
        </Alert>
      ) : (
        <Alert severity="info" variant="outlined">
          Email is not set up on this server yet, so emails are recorded here as <strong>Skipped</strong> and nothing is sent. Notifications inside the portal still work. To turn on email, the server needs the SMTP_* settings
          (see docs/ENGINES.md).
        </Alert>
      )}

      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        {EMAIL_STATUSES.map((s) => (
          <Chip key={s} label={`${STATUS_LABEL[s]}: ${counts[s]}`} color={STATUS_COLOR[s]} variant={filters.status === s ? "filled" : "outlined"} />
        ))}
      </Stack>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box component="form" method="get" action="/modules/notifications/outbox" sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center" }}>
          <TextField name="status" label="Status" select defaultValue={filters.status} size="small" sx={{ minWidth: 180 }} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
            <option value="">All statuses</option>
            {EMAIL_STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </TextField>
          <Button type="submit" variant="outlined" color="secondary">
            Filter
          </Button>
          {filters.status && (
            <LinkButton href="/modules/notifications/outbox" variant="text" color="secondary">
              Clear
            </LinkButton>
          )}
        </Box>
      </Paper>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label="Email outbox">
          <TableHead>
            <TableRow>
              <TableCell>When (IST)</TableCell>
              <TableCell>To</TableCell>
              <TableCell>Subject</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Tries</TableCell>
              <TableCell>Note</TableCell>
              <TableCell align="right">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} sx={{ py: 5, textAlign: "center" }}>
                  <Typography sx={{ fontWeight: 600 }}>No emails found.</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {filters.status ? "Try another status, or clear the filter." : "Emails appear here once the portal sends its first message."}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {rows.map((e) => (
              <TableRow key={e.id} hover>
                <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTimeIST(e.createdAt)}</TableCell>
                <TableCell>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {e.toUser?.name ?? "External address"}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {e.toEmail}
                  </Typography>
                </TableCell>
                <TableCell sx={{ maxWidth: 280, overflowWrap: "anywhere" }}>{e.subject}</TableCell>
                <TableCell>
                  <Chip size="small" variant="outlined" color={STATUS_COLOR[e.status]} label={STATUS_LABEL[e.status]} />
                  {e.sentAt && (
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                      {formatDateTimeIST(e.sentAt)}
                    </Typography>
                  )}
                </TableCell>
                <TableCell>{e.attempts}</TableCell>
                <TableCell sx={{ maxWidth: 300, overflowWrap: "anywhere" }}>
                  <Typography variant="caption" color={e.status === "FAILED" ? "error" : "text.secondary"}>
                    {e.lastError ?? ""}
                  </Typography>
                </TableCell>
                <TableCell align="right">{e.status !== "SENT" && <OutboxRowActions emailId={e.id} />}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {total === 0 ? "0 emails" : `Showing ${(page - 1) * OUTBOX_PAGE_SIZE + 1}-${Math.min(page * OUTBOX_PAGE_SIZE, total)} of ${total}`}
        </Typography>
        {pages > 1 && (
          <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
            <LinkButton href={href(filters, page - 1)} disabled={page <= 1} variant="outlined" color="secondary" size="small">
              Newer
            </LinkButton>
            <Typography variant="body2">
              Page {page} of {pages}
            </Typography>
            <LinkButton href={href(filters, page + 1)} disabled={page >= pages} variant="outlined" color="secondary" size="small">
              Older
            </LinkButton>
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
