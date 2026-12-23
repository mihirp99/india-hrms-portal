import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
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
import { formatDateTimeIST } from "@/lib/format";
import { APPROVALS_PAGE_SIZE, STATUS_FILTERS, approvalsHref, parseApprovalFilters, type ApprovalFilters } from "@/modules/approvals/filters";
import { canViewAll, STATUS_LABELS } from "@/modules/approvals/rules";
import { listAll, listMine, listPendingFor, type ApprovalListItem } from "@/modules/approvals/service";
import { StatusChip, StepChips } from "./ApprovalParts";
import ApprovalsTabs from "./ApprovalsTabs";
import CreateSampleButton from "./CreateSampleButton";
import { CancelRequestButton, DecisionButtons } from "./DecisionButtons";
import type { Role } from "@/lib/rbac/roles";

export const metadata: Metadata = { title: "Approvals" };

export default async function ApprovalsPage({ searchParams }: PageProps<"/modules/approvals">) {
  const user = await requireModule("approvals");
  const showAll = canViewAll(user.role);
  const filters = parseApprovalFilters(await searchParams, { canViewAll: showAll });

  // The To approve tab is always loaded: its count sits on the tab itself.
  const pending = await listPendingFor(user);

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h4" component="h1">
            Approvals
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 680 }}>
            Decide requests that are waiting for you, and follow the progress of your own. Every decision is recorded and the people involved are told. Times are in India Standard Time.
          </Typography>
        </Box>
        {(user.role === "ADMIN" || user.role === "SUPER_ADMIN") && filters.tab === "all" && <CreateSampleButton />}
      </Box>

      <ApprovalsTabs active={filters.tab} pendingCount={pending.length} showAll={showAll} />

      {filters.tab === "todo" && <ToApprove items={pending} />}
      {filters.tab === "mine" && <MyRequests userId={user.id} role={user.role} page={filters.page} />}
      {filters.tab === "all" && showAll && <AllRequests viewer={user} filters={filters} />}
    </Stack>
  );
}

function EmptyState({ title, text, action }: { title: string; text: string; action?: React.ReactNode }) {
  return (
    <Card sx={{ p: 5, textAlign: "center" }}>
      <Typography sx={{ fontWeight: 700 }}>{title}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
        {text}
      </Typography>
      {action && <Box sx={{ mt: 2 }}>{action}</Box>}
    </Card>
  );
}

function ToApprove({ items }: { items: ApprovalListItem[] }) {
  if (items.length === 0) {
    return <EmptyState title="Nothing is waiting for your approval." text="When someone sends a request to you, it appears here and you get a notification." />;
  }
  return (
    <Stack spacing={1.5} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }} aria-label="Requests waiting for your approval">
      {items.map((item) => (
        <Box component="li" key={item.id}>
          <Card sx={{ p: 2 }}>
            <Box sx={{ display: "flex", gap: 2, flexDirection: { xs: "column", md: "row" }, justifyContent: "space-between" }}>
              <Box sx={{ minWidth: 0 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                  <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>
                    {item.title}
                  </Typography>
                  <Chip size="small" variant="outlined" label={item.typeLabel} />
                  {item.totalSteps > 1 && <Chip size="small" variant="outlined" color="info" label={`Step ${item.currentStep} of ${item.totalSteps}`} />}
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                  From {item.requesterName} on {formatDateTimeIST(item.createdAt)}
                </Typography>
                <Typography variant="body2" sx={{ mt: 1, overflowWrap: "anywhere" }}>
                  {item.summary}
                </Typography>
              </Box>
              <Stack spacing={1} sx={{ alignItems: { xs: "flex-start", md: "flex-end" }, flexShrink: 0 }}>
                <DecisionButtons requestId={item.id} title={item.title} />
                <LinkButton href={`/modules/approvals/${item.id}`} size="small" variant="text" color="secondary">
                  View details
                </LinkButton>
              </Stack>
            </Box>
          </Card>
        </Box>
      ))}
    </Stack>
  );
}

function Pager({ page, pages, total, hrefFor }: { page: number; pages: number; total: number; hrefFor: (page: number) => string }) {
  return (
    <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
      <Typography variant="body2" color="text.secondary">
        {total === 0 ? "0 requests" : `Showing ${(page - 1) * APPROVALS_PAGE_SIZE + 1}-${Math.min(page * APPROVALS_PAGE_SIZE, total)} of ${total}`}
      </Typography>
      {pages > 1 && (
        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
          <LinkButton href={hrefFor(page - 1)} disabled={page <= 1} variant="outlined" color="secondary" size="small">
            Newer
          </LinkButton>
          <Typography variant="body2">
            Page {page} of {pages}
          </Typography>
          <LinkButton href={hrefFor(page + 1)} disabled={page >= pages} variant="outlined" color="secondary" size="small">
            Older
          </LinkButton>
        </Stack>
      )}
    </Box>
  );
}

async function MyRequests({ userId, role, page }: { userId: string; role: Role; page: number }) {
  const { rows, total, pages, page: current } = await listMine({ id: userId, role }, { page });
  return (
    <Stack spacing={2}>
      {rows.length === 0 ? (
        <EmptyState title="You have not made any requests yet." text="Requests you make, such as leave or work from home once those modules arrive, are listed here with their progress." />
      ) : (
        <Stack spacing={1.5} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }} aria-label="Your requests">
          {rows.map((item) => (
            <Box component="li" key={item.id}>
              <Card sx={{ p: 2 }}>
                <Box sx={{ display: "flex", gap: 2, flexDirection: { xs: "column", md: "row" }, justifyContent: "space-between" }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                      <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>
                        {item.title}
                      </Typography>
                      <Chip size="small" variant="outlined" label={item.typeLabel} />
                      <StatusChip status={item.status} />
                    </Box>
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                      Sent on {formatDateTimeIST(item.createdAt)}
                      {item.decidedAt ? `, closed on ${formatDateTimeIST(item.decidedAt)}` : ""}
                    </Typography>
                    <Box sx={{ mt: 1.25 }}>
                      <StepChips steps={item.steps} requestStatus={item.status} currentStep={item.currentStep} />
                    </Box>
                  </Box>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "flex-start", flexShrink: 0 }}>
                    {item.status === "PENDING" && <CancelRequestButton requestId={item.id} title={item.title} />}
                    <LinkButton href={`/modules/approvals/${item.id}`} size="small" variant="outlined" color="secondary">
                      View details
                    </LinkButton>
                  </Stack>
                </Box>
              </Card>
            </Box>
          ))}
        </Stack>
      )}
      <Pager page={current} pages={pages} total={total} hrefFor={(p) => approvalsHref({ tab: "mine" }, p)} />
    </Stack>
  );
}

async function AllRequests({ viewer, filters }: { viewer: { id: string; role: Role }; filters: ApprovalFilters }) {
  const { rows, total, pages, page, types } = await listAll(viewer, { status: filters.status, type: filters.type, q: filters.q, page: filters.page });
  const filtered = Boolean(filters.status || filters.type || filters.q);

  return (
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box component="form" method="get" action="/modules/approvals" sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center" }}>
          <input type="hidden" name="tab" value="all" />
          <TextField name="q" label="Search title, summary or person" defaultValue={filters.q} size="small" sx={{ minWidth: 240, flex: "1 1 240px" }} />
          <TextField name="status" label="Status" select defaultValue={filters.status} size="small" sx={{ minWidth: 160 }} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
            <option value="">All statuses</option>
            {STATUS_FILTERS.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABELS[s]}
              </option>
            ))}
          </TextField>
          <TextField name="type" label="Type" select defaultValue={filters.type} size="small" sx={{ minWidth: 180 }} slotProps={{ select: { native: true }, inputLabel: { shrink: true } }}>
            <option value="">All types</option>
            {types.map((t) => (
              <option key={t.typeKey} value={t.typeKey}>
                {t.label}
              </option>
            ))}
          </TextField>
          <Button type="submit" variant="outlined" color="secondary">
            Filter
          </Button>
          {filtered && (
            <LinkButton href="/modules/approvals?tab=all" variant="text" color="secondary">
              Clear
            </LinkButton>
          )}
        </Box>
      </Paper>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label="All approval requests">
          <TableHead>
            <TableRow>
              <TableCell>Request</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>From</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Progress</TableCell>
              <TableCell>Sent (IST)</TableCell>
              <TableCell align="right">Details</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} sx={{ py: 5, textAlign: "center" }}>
                  <Typography sx={{ fontWeight: 600 }}>{filtered ? "No requests match these filters." : "No approval requests yet."}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {filtered ? "Try a different search, or clear the filters." : viewer.role === "ADMIN" ? "Use \u201cCreate sample approval request\u201d to try the flow." : "Requests from leave, work from home and attendance corrections will appear here."}
                  </Typography>
                </TableCell>
              </TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell sx={{ maxWidth: 280, overflowWrap: "anywhere" }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {r.title}
                  </Typography>
                </TableCell>
                <TableCell>{r.typeLabel}</TableCell>
                <TableCell>{r.requesterName}</TableCell>
                <TableCell>
                  <StatusChip status={r.status} />
                </TableCell>
                <TableCell sx={{ minWidth: 220 }}>
                  <StepChips steps={r.steps} requestStatus={r.status} currentStep={r.currentStep} />
                </TableCell>
                <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTimeIST(r.createdAt)}</TableCell>
                <TableCell align="right">
                  <LinkButton href={`/modules/approvals/${r.id}`} size="small" variant="outlined" color="secondary">
                    Open
                  </LinkButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Pager page={page} pages={pages} total={total} hrefFor={(p) => approvalsHref(filters, p)} />
    </Stack>
  );
}
