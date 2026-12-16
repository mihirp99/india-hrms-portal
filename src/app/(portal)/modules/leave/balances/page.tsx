import type { Metadata } from "next";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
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
import { requireLeaveManager } from "@/modules/leave/access";
import { getBalanceOverview } from "@/modules/leave/queries";
import { formatDays, formatNumber, istToday, yearOf } from "@/modules/leave/rules";
import { ensureBalancesForEmployeeIds } from "@/modules/leave/service";
import { AdjustBalanceButton, GrantControls } from "../BalanceActions";
import LeaveTabs from "../LeaveTabs";

export const metadata: Metadata = { title: "Balances - Leave" };

function href(year: number, q: string, page: number) {
  const p = new URLSearchParams();
  p.set("year", String(year));
  if (q) p.set("q", q);
  if (page > 1) p.set("page", String(page));
  return `/modules/leave/balances?${p.toString()}`;
}

export default async function BalancesPage({ searchParams }: PageProps<"/modules/leave/balances">) {
  await requireLeaveManager();
  const params = await searchParams;
  const one = (k: string) => {
    const v = params[k];
    return (Array.isArray(v) ? v[0] : v) ?? "";
  };
  const thisYear = yearOf(istToday());
  const yearParam = Number.parseInt(one("year"), 10);
  const year = Number.isInteger(yearParam) && yearParam >= 2000 && yearParam <= thisYear + 1 ? yearParam : thisYear;
  const q = one("q").replace(/\s+/g, " ").trim().slice(0, 100);
  const pageParam = Number.parseInt(one("page"), 10);
  const requested = Number.isFinite(pageParam) && pageParam > 0 ? Math.min(pageParam, 10_000) : 1;
  const first = await getBalanceOverview(year, q, requested);
  await ensureBalancesForEmployeeIds(first.rows.map((r) => r.employeeId), [year]);
  const overview = await getBalanceOverview(year, q, requested);
  const page = Math.min(requested, overview.pages);

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Leave
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720 }}>
          Balance of every employee for each leave type with a yearly balance (event leave such as marriage or maternity has no balance). The balance is the sum of the ledger: yearly grants, monthly accruals, carry-forward, adjustments and approved leave. Days still waiting for approval are shown in brackets. A dash means the leave type does not apply to that person.
        </Typography>
      </Box>
      <LeaveTabs showManage />

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box component="form" method="get" action="/modules/leave/balances" aria-label="Filter balances" sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 2fr auto" }, alignItems: "end" }}>
          <TextField name="year" label="Leave year" type="number" defaultValue={year} size="small" slotProps={{ htmlInput: { min: 2000, max: thisYear + 1 }, inputLabel: { shrink: true } }} />
          <TextField name="q" label="Search employee name or code" defaultValue={q} size="small" />
          <Button type="submit" variant="contained">
            Show
          </Button>
        </Box>
      </Paper>

      <GrantControls year={year} />

      {overview.ungranted > 0 && (
        <Alert severity="info" variant="outlined">
          {overview.ungranted} employee{overview.ungranted === 1 ? " has" : "s have"} no {year} grant yet. Upfront leave is granted automatically when they first open their leave page, or you can grant everyone now with the first button above.
        </Alert>
      )}

      {overview.types.length === 0 ? (
        <Alert severity="info" variant="outlined" action={<LinkButton href="/modules/leave/types" color="inherit" size="small">Set up leave types</LinkButton>}>
          There are no active leave types yet, so there are no balances to show.
        </Alert>
      ) : overview.rows.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>{q ? "No employees match this search." : "There are no employees yet."}</Typography>
          <Typography variant="body2" color="text.secondary">
            {q ? "Try a different name or code." : "Add people in Employee master. Their balances appear here."}
          </Typography>
        </Paper>
      ) : (
        <>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small" aria-label={`Leave balances for ${year}`} sx={{ minWidth: 560 }}>
              <TableHead>
                <TableRow>
                  <TableCell>Employee</TableCell>
                  {overview.types.map((t) => (
                    <TableCell key={t.id} align="right" title={t.name}>
                      {t.name}
                    </TableCell>
                  ))}
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {overview.rows.map((row) => (
                  <TableRow key={row.employeeId} hover>
                    <TableCell sx={{ fontWeight: 600 }}>
                      {row.name}
                      <Typography variant="caption" color="text.secondary" component="div">
                        {row.employeeCode}
                        {row.status === "ON_NOTICE" ? " · on notice" : ""}
                      </Typography>
                    </TableCell>
                    {overview.types.map((t) => {
                      const cell = row.cells[t.id];
                      if (!cell.applies && cell.balance === 0) {
                        return (
                          <TableCell key={t.id} align="right" sx={{ color: "text.disabled" }} aria-label="Not applicable">
                            -
                          </TableCell>
                        );
                      }
                      return (
                        <TableCell key={t.id} align="right" sx={{ color: cell.balance < 0 ? "error.main" : undefined }}>
                          {formatNumber(cell.balance)}
                          {cell.pending > 0 && (
                            <Typography component="span" variant="caption" color="text.secondary">
                              {" "}
                              ({formatDays(cell.pending).replace(/ days?$/, "")})
                            </Typography>
                          )}
                        </TableCell>
                      );
                    })}
                    <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                      <LinkButton href={`/modules/leave/balances/${row.employeeId}?year=${year}`} size="small" variant="text">
                        Ledger
                      </LinkButton>
                      <AdjustBalanceButton
                        employeeId={row.employeeId}
                        employeeName={row.name}
                        year={year}
                        types={overview.types.map((t) => ({ id: t.id, name: t.name, balance: row.cells[t.id].balance }))}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
            <Typography variant="body2" color="text.secondary" aria-live="polite">
              {overview.total} employee{overview.total === 1 ? "" : "s"}, page {page} of {overview.pages}
            </Typography>
            {overview.pages > 1 && (
              <Stack direction="row" spacing={1}>
                <LinkButton href={href(year, q, page - 1)} disabled={page <= 1} variant="outlined" color="secondary" size="small">
                  Previous
                </LinkButton>
                <LinkButton href={href(year, q, page + 1)} disabled={page >= overview.pages} variant="outlined" color="secondary" size="small">
                  Next
                </LinkButton>
              </Stack>
            )}
          </Box>
        </>
      )}
    </Stack>
  );
}
