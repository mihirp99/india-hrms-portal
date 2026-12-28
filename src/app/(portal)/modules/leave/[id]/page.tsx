import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { currentStepOf } from "@/modules/approvals/rules";
import { get as getApproval } from "@/modules/approvals/service";
import { isDirectReportOf } from "@/modules/employees/queries";
import { getAllTypeBalances, getRequestDetail } from "@/modules/leave/queries";
import { ENTRY_KIND_LABELS, RELATIONSHIPS, canManageLeave, checkCancel, formatDays, formatIsoDate, formatNumber, istToday, yearOf, type RelationshipKey } from "@/modules/leave/rules";
import { DecisionButtons } from "../../approvals/DecisionButtons";
import { StepTimeline } from "../../approvals/ApprovalParts";
import CancelLeaveButton from "../CancelLeaveButton";
import { LeaveStatusChip, Row, describeRange } from "../LeaveParts";

export const metadata: Metadata = { title: "Leave request" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function LeaveDetailPage({ params }: PageProps<"/modules/leave/[id]">) {
  const user = await requireModule("leave");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const leave = await getRequestDetail(id);
  if (!leave) notFound();

  const isOwner = leave.ownerUserId === user.id;
  const manage = canManageLeave(user.role);
  // The approval engine decides whether an approver may see it; owner, HR and the reporting manager always may. Everyone else gets a 404.
  const approval = leave.approvalRequestId ? await getApproval(leave.approvalRequestId, user) : null;
  const teamView = !isOwner && !manage && (await isDirectReportOf(user.id, leave.employeeId));
  if (!isOwner && !manage && !approval && !teamView) notFound();

  const today = istToday();
  const when = describeRange(leave);
  const cancel = checkCancel({ status: leave.status, startDate: leave.startDate, today, actorIsOwner: isOwner, actorRole: user.role, reason: "x" });
  const waiting = approval ? currentStepOf({ status: approval.status, currentStep: approval.currentStep }, approval.steps) : null;
  const showLedger = isOwner || manage;
  const balanceNote =
    !isOwner && leave.status === "PENDING"
      ? (await getAllTypeBalances(leave.employeeId, [yearOf(leave.startDate)]))[leave.leaveTypeId]?.[String(yearOf(leave.startDate))]
      : null;

  return (
    <Stack spacing={3} sx={{ maxWidth: 860 }}>
      <Box>
        <LinkButton href={teamView ? "/modules/leave/requests" : "/modules/leave"} variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
          &larr; Back to leave
        </LinkButton>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
          <Typography variant="h4" component="h1" sx={{ overflowWrap: "anywhere" }}>
            {leave.typeName}: {when.range}
          </Typography>
          <LeaveStatusChip status={leave.status} />
        </Box>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          {isOwner ? "Your leave request" : `Leave request from ${leave.employeeName}`} · {formatDays(leave.days)}
        </Typography>
      </Box>

      {approval?.viewerCanDecide && (
        <Card variant="outlined" sx={{ borderColor: "primary.main" }}>
          <CardContent>
            <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
              Waiting for your decision
            </Typography>
            {approval.viewerIsOverride && (
              <Alert severity="info" variant="outlined" sx={{ mb: 1.5 }}>
                This step is assigned to someone else. As an Admin you can decide it as an override, which is recorded.
              </Alert>
            )}
            {balanceNote && (
              <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                {leave.employeeName} has {formatDays(balanceNote.balance)} of {leave.typeName} in {yearOf(leave.startDate)}
                {balanceNote.pending > 0 ? `, with ${formatDays(balanceNote.pending)} waiting for approval in total` : ""}.
              </Typography>
            )}
            <DecisionButtons requestId={approval.id} title={approval.title} isOverride={approval.viewerIsOverride} size="medium" />
          </CardContent>
        </Card>
      )}

      {leave.status === "PENDING" && approval && !approval.viewerCanDecide && (
        <Alert severity="info" variant="outlined">
          Waiting for {waiting?.approverLabel ?? "an approver"}
          {approval.totalSteps > 1 ? ` (step ${approval.currentStep} of ${approval.totalSteps})` : ""}.{isOwner ? " You will get a notification when it is decided." : ""}
        </Alert>
      )}

      <Card>
        <CardContent>
          <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
            Request
          </Typography>
          <Stack spacing={1.25}>
            <Row label="Employee">
              {leave.employeeName} ({leave.employeeCode})
            </Row>
            <Row label="Leave type">{leave.typeName}</Row>
            <Row label="Dates">
              {when.range}
              {when.note ? ` (${when.note})` : ""}
            </Row>
            <Row label="Leave days counted">
              {formatDays(leave.days)}
              {leave.daysByYear.length > 1 ? ` (${leave.daysByYear.map((p) => `${formatDays(p.days)} in ${p.year}`).join(", ")})` : ""}
            </Row>
            <Row label="Reason">{leave.reason ?? "-"}</Row>
            {leave.eventDate && <Row label="Event date">{formatIsoDate(leave.eventDate)}</Row>}
            {leave.expectedDeliveryDate && <Row label="Expected delivery date">{formatIsoDate(leave.expectedDeliveryDate)}</Row>}
            {leave.relationship && <Row label="Relationship">{RELATIONSHIPS[leave.relationship as RelationshipKey] ?? leave.relationship}</Row>}
            {leave.proofDeclared && <Row label="Proof">The employee declares they hold it. HR verifies it.</Row>}
            {leave.appliedByOther && leave.appliedByName && <Row label="Applied by">{leave.appliedByName}, on the employee&apos;s behalf</Row>}
            {showLedger && leave.overrideReason && <Row label="HR exception">{leave.overrideReason}</Row>}
            <Row label="Requested on">{formatDateTimeIST(leave.createdAt)} IST</Row>
            {leave.decidedAt && <Row label="Decided on">{formatDateTimeIST(leave.decidedAt)} IST</Row>}
            {leave.cancelledAt && <Row label="Cancelled on">{formatDateTimeIST(leave.cancelledAt)} IST</Row>}
            {leave.cancelReason && <Row label="Cancellation reason">{leave.cancelReason}</Row>}
          </Stack>
        </CardContent>
      </Card>

      {approval && (
        <Card>
          <CardContent>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2, flexWrap: "wrap" }}>
              <Typography variant="h6" component="h2">
                Approval steps
              </Typography>
              <Chip size="small" variant="outlined" label={`${approval.totalSteps} step${approval.totalSteps === 1 ? "" : "s"}, one after the other`} />
            </Box>
            <StepTimeline steps={approval.steps} requestStatus={approval.status} currentStep={approval.currentStep} />
          </CardContent>
        </Card>
      )}

      {showLedger && leave.entries.length > 0 && (
        <Box>
          <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
            How the balance was affected
          </Typography>
          <TableContainer component={Paper} variant="outlined">
            <Table size="small" aria-label="Balance entries for this leave">
              <TableHead>
                <TableRow>
                  <TableCell>When</TableCell>
                  <TableCell>Entry</TableCell>
                  <TableCell>Year</TableCell>
                  <TableCell align="right">Days</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {leave.entries.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateTimeIST(e.createdAt)}</TableCell>
                    <TableCell>{ENTRY_KIND_LABELS[e.kind]}</TableCell>
                    <TableCell>{e.year}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 600, color: e.days < 0 ? "error.main" : "success.main" }}>
                      {e.days > 0 ? "+" : ""}
                      {formatNumber(e.days)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Box>
      )}

      {cancel.ok && (
        <Box>
          <CancelLeaveButton requestId={leave.id} label={`${leave.typeName}, ${when.range}`} returnsDays={cancel.reverses} reasonRequired={!isOwner} size="medium" />
        </Box>
      )}
      {!cancel.ok && leave.status === "APPROVED" && isOwner && (
        <Typography variant="body2" color="text.secondary">
          {cancel.error}
        </Typography>
      )}
    </Stack>
  );
}
