"use client";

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
import type { PolicyListItem } from "@/modules/policies/queries";
import type { PolicyListFilter } from "@/modules/policies/schema";

export default function PolicyList({
  items,
  filter,
  canManage,
}: {
  items: PolicyListItem[];
  filter: PolicyListFilter;
  canManage: boolean;
}) {
  const emptyTitle =
    filter === "needs"
      ? "You are up to date"
      : filter === "manage"
        ? "No policies yet"
        : "No published policies yet";
  const emptyBody =
    filter === "needs"
      ? "There is nothing waiting for your acknowledgment."
      : canManage
        ? "Add a policy, upload a PDF, and publish it so people can acknowledge it."
        : "HR has not published any policies yet.";

  return (
    <TableContainer component={Paper} variant="outlined">
      <Table size="small" aria-label="Company policies">
        <TableHead>
          <TableRow>
            <TableCell>Policy</TableCell>
            <TableCell>Latest version</TableCell>
            <TableCell>Your status</TableCell>
            {canManage && <TableCell>Progress</TableCell>}
            <TableCell align="right">Open</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.length === 0 && (
            <TableRow>
              <TableCell colSpan={canManage ? 5 : 4} sx={{ py: 5, textAlign: "center" }}>
                <Typography sx={{ fontWeight: 600 }}>{emptyTitle}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {emptyBody}
                </Typography>
              </TableCell>
            </TableRow>
          )}
          {items.map((item) => (
            <TableRow key={item.id} hover>
              <TableCell sx={{ maxWidth: 280 }}>
                <Typography sx={{ fontWeight: 600, overflowWrap: "anywhere" }}>{item.title}</Typography>
                {item.description && (
                  <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: "anywhere" }}>
                    {item.description}
                  </Typography>
                )}
                <Stack direction="row" spacing={1} sx={{ mt: 0.5, flexWrap: "wrap", gap: 0.5 }}>
                  {!item.isActive && <Chip size="small" label="Inactive" />}
                  {canManage && item.hasDraft && <Chip size="small" color="warning" label="Has draft" />}
                </Stack>
              </TableCell>
              <TableCell sx={{ whiteSpace: "nowrap" }}>
                {item.latestVersion != null ? (
                  <>
                    v{item.latestVersion}
                    {item.latestFileName && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                        {item.latestFileName}
                        {item.latestByteSizeLabel ? ` · ${item.latestByteSizeLabel}` : ""}
                      </Typography>
                    )}
                  </>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    No published version
                  </Typography>
                )}
              </TableCell>
              <TableCell>
                {item.latestVersion == null ? (
                  <Chip size="small" label="Not published" />
                ) : item.needsAck ? (
                  <Chip size="small" color="warning" label="Needs acknowledgment" />
                ) : (
                  <Chip size="small" color="success" label="Acknowledged" />
                )}
              </TableCell>
              {canManage && (
                <TableCell sx={{ minWidth: 140 }}>
                  {item.progressLabel ? (
                    <Stack spacing={0.5}>
                      <Typography variant="caption" color="text.secondary">
                        {item.progressLabel}
                      </Typography>
                      <LinearProgress variant="determinate" value={item.progressPercent ?? 0} aria-label={item.progressLabel} />
                    </Stack>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      —
                    </Typography>
                  )}
                </TableCell>
              )}
              <TableCell align="right">
                <LinkButton href={`/modules/policies/${item.id}`} size="small" variant="outlined" color="secondary">
                  Open
                </LinkButton>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
