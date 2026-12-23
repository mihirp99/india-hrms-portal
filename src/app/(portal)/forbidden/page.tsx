import type { Metadata } from "next";
import Box from "@mui/material/Box";
import { LinkButton } from "@/components/LinkButton";
import Typography from "@mui/material/Typography";
import LockOutlined from "@mui/icons-material/LockOutlined";
import { requireUser } from "@/lib/auth/dal";
import { ROLE_HOME, ROLE_LABELS } from "@/lib/rbac/roles";

export const metadata: Metadata = { title: "No access" };

export default async function ForbiddenPage() {
  const user = await requireUser();
  return (
    <Box sx={{ maxWidth: 520, mx: "auto", mt: 8, textAlign: "center" }}>
      <LockOutlined sx={{ fontSize: 56, color: "primary.main" }} />
      <Typography variant="h4" component="h1" sx={{ mt: 1 }}>
        You do not have access to this page
      </Typography>
      <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>
        This page is not open for your account ({ROLE_LABELS[user.role]}). If you think this is a mistake, ask your administrator.
        This attempt has been recorded.
      </Typography>
      <LinkButton href={ROLE_HOME[user.role]} variant="contained">
        Back to my dashboard
      </LinkButton>
    </Box>
  );
}
