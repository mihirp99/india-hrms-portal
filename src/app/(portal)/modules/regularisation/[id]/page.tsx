import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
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
import { canOpenModule } from "@/modules/registry";
import { currentStepOf } from "@/modules/approvals/rules";
import { get as getApproval } from "@/modules/approvals/service";
import { getRequestDetail } from "@/modules/regularisation/queries";
import { canManageRegularisation, checkCancel } from "@/modules/regularisation/rules";
import { DecisionButtons } from "../../approvals/DecisionButtons";
import { StepTimeline } from "../../approvals/ApprovalParts";
import CancelRegularisationButton from "../CancelRegularisationButton";
import { StatusChip } from "../RegularisationParts";

export const metadata: Metadata = { title: "Regularisation request" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function RegularisationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireModule("regularisation");
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const req = await getRequestDetail(id);
  if (!req) notFound();

  const isOwner = req.ownerUserId === user.id || req.appliedById === user.id;
  const manage = canManageRegularisation(user.role);
  const approval = req.approvalRequestId ? await getApproval(req.approvalRequestId, user) : null;
  if (!isOwner && !manage && !approval) notFound();

  const cancel = checkCancel({ status: req.status, actorIsOwner: isOwner, actorRole: user.role });
  const waiting = approval ? currentStepOf({ status: approval.status, currentStep: approval.currentStep }, approval.steps) : null;

  return (
    <Stack spacing={3} sx={{ maxWidth: 860 }}>
      <Box>
        <LinkButton href="/modules/regularisation" variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
          &larr; Back to regularisation
        </LinkButton>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
          <Typography variant="h4" component="h1">
            Regularisation · {req.date}
          </Typography>
          <StatusChip status={req.status} />
        </Box>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          {isOwner && req.ownerUserId === user.id ? "Your request" : `Request for ${req.employeeName} (${req.employeeCode})`}
          {req.appliedById !== req.ownerUserId ? ` · raised by ${req.appliedByName}` : ""}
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

      {req.status === "PENDING" && approval && !approval.viewerCanDecide && (
        <Alert severity="info" variant="outlined">
          Waiting for {waiting?.approverLabel ?? "an approver"}
          {approval.totalSteps > 1 ? ` (step ${approval.currentStep} of ${approval.totalSteps})` : ""}.
        </Alert>
      )}

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
          Details
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Submitted {req.createdAt}
          {req.decidedAt ? ` · Decided ${req.decidedAt}` : ""}
          {req.cancelledAt ? ` · Cancelled ${req.cancelledAt}` : ""}
        </Typography>
        <Typography sx={{ mt: 1.5 }}>
          <strong>Reason:</strong> {req.reason}
        </Typography>
        {req.cancelReason && (
          <Typography sx={{ mt: 1 }}>
            <strong>Cancel reason:</strong> {req.cancelReason}
          </Typography>
        )}
        {cancel.ok && (
          <Box sx={{ mt: 2 }}>
            <CancelRegularisationButton requestId={req.id} />
          </Box>
        )}
      </Paper>

      <TableContainer component={Paper} variant="outlined">
        <Table size="small" aria-label="Requested punches">
          <TableHead>
            <TableRow>
              <TableCell>Punch</TableCell>
              <TableCell>Time (IST)</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {req.punches.map((p, i) => (
              <TableRow key={`${p.kind}-${i}`}>
                <TableCell>{p.kindLabel}</TableCell>
                <TableCell>{p.atLabel}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {approval && (
        <Box>
          <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
            Approval
          </Typography>
          <StepTimeline steps={approval.steps} currentStep={approval.currentStep} requestStatus={approval.status} />
          {canOpenModule(user.role, "approvals", user.assignedModules) && (
            <LinkButton href={`/modules/approvals/${approval.id}`} size="small" sx={{ mt: 1 }}>
              Open in Approvals
            </LinkButton>
          )}
        </Box>
      )}

      <LinkButton href={`/modules/attendance/history`} size="small" variant="text" color="secondary">
        View attendance history
      </LinkButton>
    </Stack>
  );
}
