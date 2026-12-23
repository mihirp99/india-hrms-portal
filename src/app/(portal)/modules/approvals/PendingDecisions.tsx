import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { approvalSubjectPath, type ApprovalListItem } from "@/modules/approvals/service";

/** Requests a Staff approver must decide from the leave, WFH or regularisation page. */
export default function PendingDecisions({ items, typeKey }: { items: ApprovalListItem[]; typeKey: string }) {
  const rows = items.filter((item) => item.typeKey === typeKey);
  if (rows.length === 0) return null;

  return (
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
        Waiting for your decision
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Open a request to approve or reject it.
      </Typography>
      <Stack spacing={1}>
        {rows.map((item) => (
          <Box key={item.id} sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "baseline", justifyContent: "space-between" }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography sx={{ fontWeight: 600 }}>{item.title}</Typography>
              <Typography variant="body2" color="text.secondary">
                {item.requesterName}
                {item.summary ? ` · ${item.summary}` : ""}
              </Typography>
            </Box>
            <LinkButton href={approvalSubjectPath(item.typeKey, item.subjectId, item.id)} size="small" variant="outlined">
              Open request
            </LinkButton>
          </Box>
        ))}
      </Stack>
    </Paper>
  );
}
