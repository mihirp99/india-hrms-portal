import type { Metadata } from "next";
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
import { requireModule } from "@/lib/auth/dal";
import { formatDateTimeSecondsIST } from "@/lib/format";
import { AUDIT_CATEGORIES, parseAuditFilters, type AuditFilters } from "@/modules/audit/filters";
import { AUDIT_PAGE_SIZE, listAuditEvents } from "@/modules/audit/queries";

export const metadata: Metadata = { title: "Audit trail" };

function href(filters: AuditFilters, page: number): string {
  const p = new URLSearchParams();
  if (filters.category) p.set("category", filters.category);
  if (filters.user) p.set("user", filters.user);
  if (filters.from) p.set("from", filters.from);
  if (filters.to) p.set("to", filters.to);
  if (page > 1) p.set("page", String(page));
  const qs = p.toString();
  return `/modules/audit${qs ? `?${qs}` : ""}`;
}

function actionColor(action: string): "default" | "error" | "warning" | "success" | "info" {
  if (action.includes("failed") || action.includes("denied") || action.includes("locked") || action.includes("blocked")) return action.includes("denied") ? "error" : "warning";
  if (action.endsWith("success") || action.endsWith("created") || action.endsWith("activated")) return "success";
  if (action.startsWith("user.")) return "info";
  return "default";
}

function summarize(detail: unknown): string {
  if (detail === null || detail === undefined) return "";
  const text = JSON.stringify(detail);
  return text.length > 140 ? `${text.slice(0, 140)}...` : text;
}

export default async function AuditPage({ searchParams }: PageProps<"/modules/audit">) {
  await requireModule("audit");
  const filters = parseAuditFilters(await searchParams);
  const { rows, total, pages } = await listAuditEvents(filters);
  const page = Math.min(filters.page, pages);
  const filtered = Boolean(filters.category || filters.user || filters.from || filters.to);

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Audit trail
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 680 }}>
          A permanent record of sign-ins, password changes, access that was denied, every change Admins make to accounts, and approval decisions. Newest first. Times are in India Standard Time.
        </Typography>
      </Box>

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box component="form" method="get" action="/modules/audit" sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center" }}>
          <TextField name="category" label="Type of event" select defaultValue={filters.category} size="small" sx={{ minWidth: 210 }} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
            {AUDIT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </TextField>
          <TextField name="user" label="Person (name or email)" defaultValue={filters.user} size="small" sx={{ minWidth: 220, flex: "1 1 220px" }} />
          <TextField name="from" label="From" type="date" defaultValue={filters.from} size="small" slotProps={{ inputLabel: { shrink: true } }} />
          <TextField name="to" label="To" type="date" defaultValue={filters.to} size="small" slotProps={{ inputLabel: { shrink: true } }} />
          <Button type="submit" variant="outlined" color="secondary">
            Filter
          </Button>
          {filtered && (
            <LinkButton href="/modules/audit" variant="text" color="secondary">
              Clear
            </LinkButton>
          )}
        </Box>
      </Paper>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label="Audit trail">
          <TableHead>
            <TableRow>
              <TableCell>When (IST)</TableCell>
              <TableCell>Person</TableCell>
              <TableCell>Event</TableCell>
              <TableCell>About</TableCell>
              <TableCell>Details</TableCell>
              <TableCell>IP</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} sx={{ py: 5, textAlign: "center" }}>
                  <Typography sx={{ fontWeight: 600 }}>No events found.</Typography>
                  <Typography variant="body2" color="text.secondary">
                    Try a wider date range or clear the filters.
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {rows.map((e) => (
              <TableRow key={e.id} hover>
                <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTimeSecondsIST(e.createdAt)}</TableCell>
                <TableCell>
                  {e.user ? (
                    <>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {e.user.name}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {e.user.email}
                      </Typography>
                    </>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      Not signed in
                    </Typography>
                  )}
                </TableCell>
                <TableCell>
                  <Chip size="small" variant="outlined" color={actionColor(e.action)} label={e.action} />
                </TableCell>
                <TableCell>{e.entity ? `${e.entity}${e.entityId ? ` ${e.entityId.slice(0, 8)}` : ""}` : ""}</TableCell>
                <TableCell sx={{ maxWidth: 320, wordBreak: "break-word" }}>
                  <Typography variant="caption" sx={{ fontFamily: "ui-monospace, Menlo, Consolas, monospace" }}>
                    {summarize(e.detail)}
                  </Typography>
                </TableCell>
                <TableCell sx={{ whiteSpace: "nowrap" }}>{e.ip ?? ""}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {total === 0 ? "0 events" : `Showing ${(page - 1) * AUDIT_PAGE_SIZE + 1}-${Math.min(page * AUDIT_PAGE_SIZE, total)} of ${total}`}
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
