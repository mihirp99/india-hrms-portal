import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { currentStepOf } from "@/modules/approvals/rules";
import { get as getApproval } from "@/modules/approvals/service";
import { isDirectReportOf } from "@/modules/employees/queries";
import { getRequestDetail } from "@/modules/wfh/queries";
import { canManageWfh, checkCancel, formatDateRange, formatWfhDays, istToday } from "@/modules/wfh/rules";
import { DecisionButtons } from "../../approvals/DecisionButtons";
import { StepTimeline } from "../../approvals/ApprovalParts";
import CancelWfhButton from "../CancelWfhButton";
import { WfhStatusChip } from "../WfhParts";

export const metadata: Metadata = { title: "Work-from-home request" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "180px 1fr" }, gap: 0.5 }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography variant="body2" sx={{ overflowWrap: "anywhere" }}>
        {children}
      </Typography>
    </Box>
  );
}

export default async function WfhDetailPage({ params }: PageProps<"/modules/wfh/[id]">) {
  const user = await requireModule("wfh");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const row = await getRequestDetail(id);
  if (!row) notFound();

  const isOwner = row.ownerUserId === user.id;
  const manage = canManageWfh(user.role);
  const approval = row.approvalRequestId ? await getApproval(row.approvalRequestId, user) : null;
  const teamView = !isOwner && !manage && (await isDirectReportOf(user.id, row.employeeId));
  if (!isOwner && !manage && !approval && !teamView) notFound();

  const today = istToday();
  const range = formatDateRange(row.startDate, row.endDate);
  const cancel = checkCancel({ status: row.status, startDate: row.startDate, today, actorIsOwner: isOwner, actorRole: user.role, reason: "x" });
  const waiting = approval ? currentStepOf({ status: approval.status, currentStep: approval.currentStep }, approval.steps) : null;

  return (
    <Stack spacing={3} sx={{ maxWidth: 860 }}>
      <Box>
        <LinkButton href={teamView ? "/modules/wfh/requests" : "/modules/wfh"} variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
          &larr; Back to work from home
        </LinkButton>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
          <Typography variant="h4" component="h1" sx={{ overflowWrap: "anywhere" }}>
            Work from home: {range}
          </Typography>
          <WfhStatusChip status={row.status} />
        </Box>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          {isOwner ? "Your request" : `Request from ${row.employeeName}`} · {formatWfhDays(row.days)}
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
            <DecisionButtons requestId={approval.id} title={approval.title} isOverride={approval.viewerIsOverride} size="medium" />
          </CardContent>
        </Card>
      )}

      {row.status === "PENDING" && approval && !approval.viewerCanDecide && (
        <Alert severity="info" variant="outlined">
          Waiting for {waiting?.approverLabel ?? "an approver"}
          {approval.totalSteps > 1 ? ` (step ${approval.currentStep} of ${approval.totalSteps})` : ""}.
          {isOwner ? " You will get a notification when it is decided." : ""}
        </Alert>
      )}

      <Card>
        <CardContent>
          <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
            Request
          </Typography>
          <Stack spacing={1.25}>
            <Row label="Employee">
              {row.employeeName} ({row.employeeCode})
            </Row>
            <Row label="Dates">{range}</Row>
            <Row label="Working days">{formatWfhDays(row.days)}</Row>
            <Row label="Reason">{row.reason}</Row>
            {row.appliedByOther && row.appliedByName && <Row label="Requested by">{row.appliedByName}, on the employee&apos;s behalf</Row>}
            <Row label="Requested on">{formatDateTimeIST(row.createdAt)} IST</Row>
            {row.decidedAt && <Row label="Decided on">{formatDateTimeIST(row.decidedAt)} IST</Row>}
            {row.cancelledAt && <Row label="Cancelled on">{formatDateTimeIST(row.cancelledAt)} IST</Row>}
            {row.cancelReason && <Row label="Cancellation reason">{row.cancelReason}</Row>}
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

      {cancel.ok && (
        <Box>
          <CancelWfhButton requestId={row.id} label={range} reasonRequired={!isOwner || row.startDate <= today} size="medium" />
        </Box>
      )}
      {!cancel.ok && row.status === "APPROVED" && isOwner && (
        <Typography variant="body2" color="text.secondary">
          {cancel.error}
        </Typography>
      )}
    </Stack>
  );
}
