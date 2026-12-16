import type { Metadata } from "next";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from "@/lib/rbac/roles";
import { assignableLoginRoles } from "@/modules/employees/rules";
import { listFormOptions, listManagerOptions } from "@/modules/employees/queries";
import { isEncryptionConfigured } from "@/modules/employees/sensitive";
import { listActiveTemplates, listEligibleEmployees } from "@/modules/onboarding/queries";
import { canManageOnboarding } from "@/modules/onboarding/rules";
import { ensureTemplateExists } from "@/modules/onboarding/templates";
import JoinerWizard from "./JoinerWizard";

export const metadata: Metadata = { title: "New joiner" };

export default async function NewJoinerPage() {
  const user = await requireModule("onboarding");
  if (!canManageOnboarding(user.role)) throw new Error("Not allowed.");

  // The wizard always has a template to offer: when there is none at all, the standard Day-1 checklist is created.
  await ensureTemplateExists(user.id);
  const [options, managers, templates, eligible] = await Promise.all([listFormOptions(), listManagerOptions(), listActiveTemplates(), listEligibleEmployees()]);
  const missing = [options.departments.length === 0 && "department", options.designations.length === 0 && "designation", options.locations.length === 0 && "location"].filter(Boolean);
  const loginRoles = assignableLoginRoles(user.role).map((r) => ({ value: r, label: `${ROLE_LABELS[r]} - ${ROLE_DESCRIPTIONS[r]}` }));

  return (
    <Stack spacing={3} sx={{ maxWidth: 920 }}>
      <Box>
        <LinkButton href="/modules/onboarding" variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
          &larr; Back to onboarding
        </LinkButton>
        <Typography variant="h4" component="h1">
          New joiner
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
          Register the person who is joining, choose the Day-1 checklist and, if you want, create their portal login and send a welcome message. Owners of the tasks are notified straight away.
        </Typography>
      </Box>
      {missing.length > 0 && (
        <Alert severity="warning" variant="outlined" action={<LinkButton href="/modules/org-masters" color="inherit" size="small">Open masters</LinkButton>}>
          Add at least one {missing.join(", ")} under Organisation masters before you can register a new employee.
        </Alert>
      )}
      {templates.length === 0 && (
        <Alert severity="warning" variant="outlined" action={<LinkButton href="/modules/onboarding/templates" color="inherit" size="small">Open templates</LinkButton>}>
          There is no active template with tasks. Activate a template or add tasks to one before registering a joiner.
        </Alert>
      )}
      <JoinerWizard
        departments={options.departments}
        designations={options.designations}
        locations={options.locations}
        managers={managers}
        templates={templates}
        eligible={eligible}
        loginRoles={loginRoles}
        encryptionConfigured={isEncryptionConfigured()}
      />
    </Stack>
  );
}
