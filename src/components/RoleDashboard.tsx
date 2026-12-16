import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import CheckCircle from "@mui/icons-material/CheckCircle";
import RemoveCircleOutlined from "@mui/icons-material/RemoveCircleOutlined";
import { LinkCardActionArea } from "@/components/LinkButton";
import type { CurrentUser } from "@/lib/auth/dal";
import { ROLES, ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/rbac/roles";
import { MODULES, modulesForRole, OWNER_LABELS } from "@/modules/registry";

const STATUS_COLOR = { live: "success", "in-progress": "warning", planned: "default" } as const;

/**
 * The same dashboard skeleton for every role. What differs is the data it receives:
 * `modulesForRole` only returns what that role may open, and `extra` is a role-specific section.
 */
export default function RoleDashboard({ user, extra }: { user: CurrentUser; extra?: ReactNode }) {
  const myModules = modulesForRole(user.role, { hasScreen: true, phase: 1 });
  const screenModules = MODULES.filter((m) => m.hasScreen);

  return (
    <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: "minmax(0, 1fr)" }}>
      <Box>
        <Typography variant="h4" component="h1">
          Welcome, {user.name}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>
          You are signed in as <strong>{ROLE_LABELS[user.role]}</strong>. {ROLE_DESCRIPTIONS[user.role]}
        </Typography>
      </Box>

      <Alert severity="info" variant="outlined">
        Foundation build: login, roles and access control are live. HR modules are added one by one, so most module pages
        are placeholders for now.
      </Alert>

      {extra}

      <Box>
        <Typography variant="h6" component="h2" sx={{ mb: 1.5 }}>
          Modules you can open (Phase 1)
        </Typography>
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", xl: "repeat(3, minmax(0, 1fr))" } }}>
          {myModules.map((m) => (
            <Card key={m.key}>
              <LinkCardActionArea href={`/modules/${m.key}`} sx={{ height: "100%" }}>
                <CardContent>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1, alignItems: "flex-start" }}>
                    <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                      {m.name}
                    </Typography>
                    <Chip size="small" label={m.status === "in-progress" ? "In progress" : m.status === "live" ? "Live" : "Planned"} color={STATUS_COLOR[m.status]} />
                  </Box>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
                    {m.description}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1.5 }}>
                    Owner: {OWNER_LABELS[m.owner]}
                  </Typography>
                </CardContent>
              </LinkCardActionArea>
            </Card>
          ))}
        </Box>
      </Box>

      <Box>
        <Typography variant="h6" component="h2" sx={{ mb: 0.5 }}>
          Access matrix (for testing roles)
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Every module and which roles may open it. Your column is highlighted. This table is generated from the module
          registry, so it always matches what the server enforces.
        </Typography>
        <TableContainer component={Paper} variant="outlined">
          <Table size="small" aria-label="Access matrix">
            <TableHead>
              <TableRow>
                <TableCell>Module</TableCell>
                <TableCell>Phase</TableCell>
                {ROLES.map((r) => (
                  <TableCell key={r} align="center" sx={r === user.role ? { bgcolor: "#fde8ea !important", color: "primary.main" } : undefined}>
                    {ROLE_LABELS[r]}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {screenModules.map((m) => (
                <TableRow key={m.key} hover>
                  <TableCell>{m.name}</TableCell>
                  <TableCell>{m.phase}</TableCell>
                  {ROLES.map((r) => {
                    const allowed = m.roles.includes(r);
                    return (
                      <TableCell key={r} align="center" sx={r === user.role ? { bgcolor: "#fff5f5" } : undefined}>
                        {allowed ? (
                          <CheckCircle fontSize="small" color="success" titleAccess={`${ROLE_LABELS[r]} can open ${m.name}`} />
                        ) : (
                          <RemoveCircleOutlined fontSize="small" sx={{ color: "text.disabled" }} titleAccess={`${ROLE_LABELS[r]} cannot open ${m.name}`} />
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>
    </Box>
  );
}
