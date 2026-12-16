import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import Link from "next/link";
import { LinkButton } from "@/components/LinkButton";
import { formatDateTimeIST } from "@/lib/format";
import { requireLeaveManager } from "@/modules/leave/access";
import { loadApplyContext } from "@/modules/leave/apply-context";
import { getBalanceCards, getEmployeeById, getLedger } from "@/modules/leave/queries";
import { ENTRY_KIND_LABELS, formatNumber, istToday, yearOf } from "@/modules/leave/rules";
import ApplyLeaveDialog from "../../ApplyLeaveDialog";
import { AdjustBalanceButton } from "../../BalanceActions";
import LeaveTabs from "../../LeaveTabs";
import { BalanceCard } from "../../LeaveParts";

export const metadata: Metadata = { title: "Leave ledger" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function LedgerPage({ params, searchParams }: PageProps<"/modules/leave/balances/[employeeId]">) {
  await requireLeaveManager();
  const { employeeId } = await params;
  if (!UUID.test(employeeId)) notFound();
  const employee = await getEmployeeById(employeeId);
  if (!employee) notFound();
  const today = istToday();

  const query = await searchParams;
  const thisYear = yearOf(today);
  const raw = Number.parseInt((Array.isArray(query.year) ? query.year[0] : query.year) ?? "", 10);
  const year = Number.isInteger(raw) && raw >= 2000 && raw <= thisYear + 1 ? raw : thisYear;
  const context = await loadApplyContext(employee, today);
  const [cards, entries] = await Promise.all([getBalanceCards(employeeId, year, employee), getLedger(employeeId, year)]);

  return (
    <Stack spacing={3}>
      <Box>
        <LinkButton href={`/modules/leave/balances?year=${year}`} variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
          &larr; All balances
        </LinkButton>
        <Typography variant="h4" component="h1" sx={{ overflowWrap: "anywhere" }}>
          {employee.name}: leave ledger {year}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          {employee.employeeCode}. Every change to this person&apos;s balance, newest first. Entries are permanent: a mistake is corrected with a new adjustment, never by editing.
        </Typography>
      </Box>
      <LeaveTabs showManage />

      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        <LinkButton href={`/modules/leave/balances/${employeeId}?year=${year - 1}`} variant="outlined" color="secondary" size="small">
          &larr; {year - 1}
        </LinkButton>
        {year < thisYear + 1 && (
          <LinkButton href={`/modules/leave/balances/${employeeId}?year=${year + 1}`} variant="outlined" color="secondary" size="small">
            {year + 1} &rarr;
          </LinkButton>
        )}
        <AdjustBalanceButton
          employeeId={employee.id}
          employeeName={employee.name}
          year={year}
          size="medium"
          types={cards.filter((c) => c.isActive && c.accrualMode !== "EVENT").map((c) => ({ id: c.leaveTypeId, name: c.name, balance: c.summary.balance }))}
        />
        <ApplyLeaveDialog
          context={context}
          onBehalf={{ employeeId: employee.id, name: employee.name }}
          disabledReason={!employee.userId ? "This employee has no portal login linked yet, so a request cannot be routed for approval." : employee.status === "EXITED" ? "This employee has left." : undefined}
        />
      </Stack>

      {cards.length > 0 && (
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "repeat(3, 1fr)" } }}>
          {cards.map((card) => (
            <BalanceCard key={card.leaveTypeId} card={card} year={year} />
          ))}
        </Box>
      )}

      {entries.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 5, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>No ledger entries for {year}.</Typography>
          <Typography variant="body2" color="text.secondary">
            Yearly quotas and monthly accruals are added automatically when someone opens this page, and by the buttons on the Balances tab.
          </Typography>
        </Paper>
      ) : (
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label={`Ledger entries for ${employee.name} in ${year}`} sx={{ minWidth: 560 }}>
            <TableHead>
              <TableRow>
                <TableCell>When</TableCell>
                <TableCell>Leave type</TableCell>
                <TableCell>Entry</TableCell>
                <TableCell align="right">Days</TableCell>
                <TableCell>Note</TableCell>
                <TableCell>By</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {entries.map((e) => (
                <TableRow key={e.id}>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTimeIST(e.createdAt)}</TableCell>
                  <TableCell>{e.typeName}</TableCell>
                  <TableCell>{e.leaveRequestId ? <Link href={`/modules/leave/${e.leaveRequestId}`}>{ENTRY_KIND_LABELS[e.kind]}</Link> : ENTRY_KIND_LABELS[e.kind]}</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 600, color: e.days < 0 ? "error.main" : "success.main" }}>
                    {e.days > 0 ? "+" : ""}
                    {formatNumber(e.days)}
                  </TableCell>
                  <TableCell sx={{ maxWidth: 320, overflowWrap: "anywhere" }}>{e.note ?? "-"}</TableCell>
                  <TableCell>{e.createdByName ?? "System"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Stack>
  );
}
