import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireUser } from "@/lib/auth/dal";
import { canOpenModule } from "@/modules/registry";
import { formatDateTimeIST } from "@/lib/format";
import { approvalSubjectPath, get } from "@/modules/approvals/service";
import { currentStepOf } from "@/modules/approvals/rules";
import { StatusChip, StepTimeline } from "../ApprovalParts";
import { CancelRequestButton, DecisionButtons } from "../DecisionButtons";

export const metadata: Metadata = { title: "Approval request" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Box sx={{ display: "flex", gap: 2, flexDirection: { xs: "column", sm: "row" } }}>
      <Typography variant="body2" color="text.secondary" sx={{ width: { sm: 150 }, flexShrink: 0 }}>
        {label}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 600, overflowWrap: "anywhere", whiteSpace: "pre-line" }} component="div">
        {children}
      </Typography>
    </Box>
  );
}

export default async function ApprovalDetailPage({ params }: PageProps<"/modules/approvals/[id]">) {
  const user = await requireUser();
  const { id } = await params;
  // get() returns null both for "does not exist" and "not yours to see", so nothing leaks about other people's requests.
  const request = await get(id, user);
  if (!request) notFound();
  // Staff no longer open the Approvals screen. An old notification still opens the leave, WFH or regularisation page.
  if (!canOpenModule(user.role, "approvals", user.assignedModules)) {
    const dest = approvalSubjectPath(request.typeKey, request.subjectId, request.id);
    if (dest.startsWith("/modules/approvals")) redirect("/forbidden");
    redirect(dest);
  }

  const waiting = currentStepOf({ status: request.status, currentStep: request.currentStep }, request.steps);
  const waitingFor = waiting ? waiting.approverLabel.replace(/^Anyone/, "anyone") : "an approver";

  return (
    <Stack spacing={3} sx={{ maxWidth: 860 }}>
      <Box>
        <LinkButton href="/modules/approvals" variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
          &larr; Back to approvals
        </LinkButton>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
          <Typography variant="h4" component="h1" sx={{ overflowWrap: "anywhere" }}>
            {request.title}
          </Typography>
          <StatusChip status={request.status} />
        </Box>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          {request.typeLabel} request from {request.requesterName}
        </Typography>
      </Box>

      {request.viewerCanDecide && (
        <Card sx={{ borderColor: "primary.main" }}>
          <CardContent>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700 }}>
              Your decision
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              This request is waiting for you{request.totalSteps > 1 ? ` (step ${request.currentStep} of ${request.totalSteps})` : ""}.
            </Typography>
            {request.viewerIsOverride && (
              <Alert severity="info" variant="outlined" sx={{ mb: 1.5 }}>
                This step is assigned to {waitingFor === "an approver" ? "someone else" : waitingFor}. As an Admin you can decide it as an override, which is recorded in the history and the audit trail.
              </Alert>
            )}
            <DecisionButtons requestId={request.id} title={request.title} isOverride={request.viewerIsOverride} size="medium" />
          </CardContent>
        </Card>
      )}

      {request.status === "PENDING" && !request.viewerCanDecide && (
        <Alert severity="info" variant="outlined">
          {request.viewerIsRequester
            ? `Waiting for ${waiting?.approverLabel ?? "an approver"}${request.totalSteps > 1 ? ` (step ${request.currentStep} of ${request.totalSteps})` : ""}. You will get a notification when it is decided.`
            : `This request is waiting for ${waitingFor}. You cannot decide it.`}
        </Alert>
      )}

      <Card>
        <CardContent>
          <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
            Request
          </Typography>
          <Stack spacing={1.25}>
            <Row label="Requested by">{request.requesterName}</Row>
            <Row label="Sent on">{formatDateTimeIST(request.createdAt)} IST</Row>
            {request.decidedAt && <Row label="Closed on">{formatDateTimeIST(request.decidedAt)} IST</Row>}
            <Row label="Summary">{request.summary}</Row>
            {request.description.details?.map((d) => (
              <Row key={d.label} label={d.label}>
                {d.value}
              </Row>
            ))}
          </Stack>
          {request.description.linkPath && (
            <Box sx={{ mt: 2 }}>
              <LinkButton href={request.description.linkPath} variant="outlined" color="secondary" size="small">
                Open the related record
              </LinkButton>
            </Box>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2, flexWrap: "wrap" }}>
            <Typography variant="h6" component="h2">
              Approval steps
            </Typography>
            <Chip size="small" variant="outlined" label={`${request.totalSteps} step${request.totalSteps === 1 ? "" : "s"}, one after the other`} />
          </Box>
          <StepTimeline steps={request.steps} requestStatus={request.status} currentStep={request.currentStep} />
        </CardContent>
      </Card>

      {request.viewerCanCancel && (
        <Box>
          <CancelRequestButton requestId={request.id} title={request.title} size="medium" />
        </Box>
      )}
    </Stack>
  );
}
