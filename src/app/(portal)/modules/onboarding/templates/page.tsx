import type { Metadata } from "next";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { listTemplates } from "@/modules/onboarding/queries";
import { canEditTemplates, canManageOnboarding } from "@/modules/onboarding/rules";
import CreateDefaultTemplateButton from "../CreateDefaultTemplateButton";
import NewTemplateButton from "./NewTemplateButton";

export const metadata: Metadata = { title: "Onboarding templates" };

export default async function TemplatesPage() {
  const user = await requireModule("onboarding");
  if (!canManageOnboarding(user.role)) throw new Error("Not allowed.");
  const canEdit = canEditTemplates(user.role);
  const templates = await listTemplates();
  const hasStandard = templates.some((t) => t.name === "Standard Day-1 onboarding");

  return (
    <Stack spacing={3} sx={{ maxWidth: 900 }}>
      <Box>
        <LinkButton href="/modules/onboarding" variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
          &larr; Back to onboarding
        </LinkButton>
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
          <Box>
            <Typography variant="h4" component="h1">
              Onboarding templates
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 640 }}>
              A template is a reusable Day-1 checklist. When a joiner is registered its tasks are copied for that person, with due dates counted from the joining date. Changing a template never changes onboardings that already started.
            </Typography>
          </Box>
          <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
            {!hasStandard && <CreateDefaultTemplateButton variant={templates.length === 0 ? "contained" : "outlined"} />}
            {canEdit && <NewTemplateButton />}
          </Stack>
        </Box>
      </Box>

      {!canEdit && (
        <Alert severity="info" variant="outlined">
          Only an Admin can edit templates. You can choose any active template when you register a joiner.
        </Alert>
      )}

      {templates.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>No templates yet.</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Create the standard Day-1 checklist to get started. It covers documents, accounts, equipment, statutory details, the welcome and the 7-day check-in.
          </Typography>
          <CreateDefaultTemplateButton />
        </Paper>
      ) : (
        <Stack spacing={1.5} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }} aria-label="Templates">
          {templates.map((t) => (
            <Box component="li" key={t.id}>
              <Card variant="outlined" sx={{ p: 2, opacity: t.isActive ? 1 : 0.8 }}>
                <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap", justifyContent: "space-between", alignItems: "center" }}>
                  <Box sx={{ minWidth: 0 }}>
                    <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
                      <Link href={`/modules/onboarding/templates/${t.id}`} style={{ fontWeight: 700, color: "inherit", fontSize: "1.05rem" }}>
                        {t.name}
                      </Link>
                      {t.isDefault && <Chip size="small" color="primary" label="Default" />}
                      <Chip size="small" variant="outlined" color={t.isActive ? "success" : "default"} label={t.isActive ? "Active" : "Inactive"} />
                    </Box>
                    {t.description && (
                      <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                        {t.description}
                      </Typography>
                    )}
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      {t.itemCount} {t.itemCount === 1 ? "task" : "tasks"} - used for {t.usedCount} {t.usedCount === 1 ? "onboarding" : "onboardings"} - updated {formatDateTimeIST(t.updatedAt)}
                    </Typography>
                  </Box>
                  <LinkButton href={`/modules/onboarding/templates/${t.id}`} variant="outlined" color="secondary" size="small">
                    {canEdit ? "Open and edit" : "View tasks"}
                  </LinkButton>
                </Box>
              </Card>
            </Box>
          ))}
        </Stack>
      )}
    </Stack>
  );
}
