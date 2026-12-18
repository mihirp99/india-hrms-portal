import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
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
import { db } from "@/lib/db";
import { requireModule } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { getPolicyDetail } from "@/modules/policies/queries";
import { canManagePolicies } from "@/modules/policies/rules";
import { policyIdSchema } from "@/modules/policies/schema";
import PolicyDetailActions from "../PolicyDetailActions";

type Props = PageProps<"/modules/policies/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  if (!policyIdSchema.safeParse(id).success) return { title: "Policy" };
  const policy = await db.policy.findUnique({ where: { id }, select: { title: true } }).catch(() => null);
  return { title: policy?.title ?? "Policy" };
}

export default async function PolicyDetailPage({ params }: Props) {
  const user = await requireModule("policies");
  const { id } = await params;
  if (!policyIdSchema.safeParse(id).success) notFound();

  const policy = await getPolicyDetail(id, user);
  if (!policy) notFound();

  const canManage = canManagePolicies(user.role);
  const draft = policy.versions.find((v) => v.status === "DRAFT") ?? null;
  const latest = policy.latestPublished;

  return (
    <Stack spacing={3}>
      <Box>
        <LinkButton href="/modules/policies" size="small" color="secondary" variant="text" sx={{ mb: 1, px: 0 }}>
          &larr; All policies
        </LinkButton>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
          <Typography variant="h4" component="h1" sx={{ overflowWrap: "anywhere" }}>
            {policy.title}
          </Typography>
          {!policy.isActive && <Chip size="small" label="Inactive" />}
          {policy.needsAck ? (
            <Chip size="small" color="warning" label="Needs acknowledgment" />
          ) : latest ? (
            <Chip size="small" color="success" label="Acknowledged" />
          ) : null}
        </Stack>
        {policy.description && (
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 720, overflowWrap: "anywhere" }}>
            {policy.description}
          </Typography>
        )}
      </Box>

      {latest ? (
        <Paper variant="outlined" sx={{ p: 2 }}>
          <Stack spacing={1.5}>
            <Typography variant="h6" component="h2">
              Latest published version (v{latest.version})
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {latest.originalFileName} · {latest.byteSizeLabel}
              {latest.publishedAt ? ` · Published ${formatDateTimeIST(latest.publishedAt)}` : ""}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1 }}>
              <Button component="a" href={`/api/policies/${latest.id}/file`} target="_blank" rel="noopener noreferrer" variant="outlined" color="secondary" size="small">
                Open PDF
              </Button>
              <Button component="a" href={`/api/policies/${latest.id}/file?download=1`} variant="outlined" color="secondary" size="small">
                Download PDF
              </Button>
            </Stack>
            {policy.acknowledgedAt && (
              <Typography variant="body2" color="text.secondary">
                You acknowledged this version on {formatDateTimeIST(policy.acknowledgedAt)}.
              </Typography>
            )}
            {policy.progress && (
              <Box>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
                  {policy.progress.label}
                </Typography>
                <LinearProgress variant="determinate" value={policy.progress.percent} aria-label={policy.progress.label} />
              </Box>
            )}
          </Stack>
        </Paper>
      ) : (
        <Alert severity="info" variant="outlined">
          {canManage
            ? "Upload a PDF and publish it so people can acknowledge this policy."
            : "This policy does not have a published version yet."}
        </Alert>
      )}

      <PolicyDetailActions
        policyId={policy.id}
        title={policy.title}
        description={policy.description}
        isActive={policy.isActive}
        canManage={canManage}
        needsAck={policy.needsAck}
        draftVersionId={draft?.id ?? null}
      />

      <Box>
        <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
          Versions
        </Typography>
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Policy versions">
            <TableHead>
              <TableRow>
                <TableCell>Version</TableCell>
                <TableCell>File</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Published</TableCell>
                <TableCell align="right">PDF</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {policy.versions.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} sx={{ py: 4, textAlign: "center" }}>
                    <Typography color="text.secondary">No PDF versions uploaded yet.</Typography>
                  </TableCell>
                </TableRow>
              )}
              {policy.versions.map((v) => (
                <TableRow key={v.id} hover>
                  <TableCell>v{v.version}</TableCell>
                  <TableCell sx={{ overflowWrap: "anywhere" }}>
                    {v.originalFileName}
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                      {v.byteSizeLabel}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <Chip size="small" color={v.status === "PUBLISHED" ? "success" : "warning"} label={v.status === "PUBLISHED" ? "Published" : "Draft"} />
                  </TableCell>
                  <TableCell sx={{ whiteSpace: "nowrap" }}>{v.publishedAt ? formatDateTimeIST(v.publishedAt) : "—"}</TableCell>
                  <TableCell align="right">
                    <Button component="a" href={`/api/policies/${v.id}/file`} target="_blank" rel="noopener noreferrer" size="small" color="secondary">
                      Open
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>
    </Stack>
  );
}
