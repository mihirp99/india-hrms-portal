import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireUser } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { formatCalendarDate, istToday } from "@/modules/employees/schema";
import { listMyTasks, type MyTask } from "@/modules/onboarding/queries";
import { canManageOnboarding, dueLabel, taskState } from "@/modules/onboarding/rules";
import { OwnerChip, TaskStateChip } from "../OnboardingParts";
import TaskActions from "../TaskActions";

export const metadata: Metadata = { title: "My onboarding tasks" };

/**
 * Reachable by every signed-in role on purpose: a reporting manager with the Staff role must be able to finish "welcome the
 * new joiner" without having access to the Admin/HR onboarding module. It lists ONLY tasks assigned to the signed-in
 * user (their own login, or their role for Admin/HR/Finance tasks); the filter is applied in the query on the server,
 * and the task actions check ownership again for every click.
 */
export default async function MyOnboardingTasksPage() {
  const user = await requireUser();
  const today = istToday();
  const { pending, recent } = await listMyTasks(user);
  const manage = canManageOnboarding(user.role);

  const overdue = pending.filter((t) => taskState(t, today) === "overdue");
  const dueToday = pending.filter((t) => taskState(t, today) === "due-today");
  const upcoming = pending.filter((t) => taskState(t, today) === "upcoming");

  return (
    <Stack spacing={3} sx={{ maxWidth: 900 }}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, justifyContent: "space-between", alignItems: "flex-start" }}>
        <Box>
          <Typography variant="h4" component="h1">
            My onboarding tasks
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 640 }}>
            Tasks for new joiners that are assigned to you. Only your own tasks are listed here. Mark each one done when it is finished, so HR can see the progress.
          </Typography>
        </Box>
        {manage && (
          <LinkButton href="/modules/onboarding" variant="outlined" color="secondary">
            All onboardings
          </LinkButton>
        )}
      </Box>

      {pending.length === 0 ? (
        <Card variant="outlined" sx={{ p: 5, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 700 }}>You have no onboarding tasks to do.</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            When a new joiner reports to you, or a task is assigned to your role, you get a notification and the task appears here.
          </Typography>
        </Card>
      ) : (
        <Stack spacing={3}>
          <Section title="Overdue" tone="error" tasks={overdue} today={today} canReopen={manage} />
          <Section title="Due today" tone="warning" tasks={dueToday} today={today} canReopen={manage} />
          <Section title="Coming up" tasks={upcoming} today={today} canReopen={manage} />
        </Stack>
      )}

      {recent.length > 0 && (
        <Box component="section" aria-labelledby="recent-title">
          <Typography id="recent-title" variant="h6" component="h2" sx={{ mb: 1 }}>
            Recently completed (last 14 days)
          </Typography>
          <Stack spacing={1} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
            {recent.map((t) => (
              <Box component="li" key={t.id}>
                <Card variant="outlined" sx={{ p: 1.5 }}>
                  <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>
                        {t.title}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {t.joinerName} - {t.status === "DONE" ? "done" : "skipped"} {formatDateTimeIST(t.completedAt)}
                      </Typography>
                    </Box>
                    <Chip size="small" color={t.status === "DONE" ? "success" : "default"} variant={t.status === "DONE" ? "filled" : "outlined"} label={t.status === "DONE" ? "Done" : "Skipped"} />
                  </Box>
                </Card>
              </Box>
            ))}
          </Stack>
        </Box>
      )}
    </Stack>
  );
}

function Section({ title, tasks, today, tone, canReopen }: { title: string; tasks: MyTask[]; today: string; tone?: "error" | "warning"; canReopen: boolean }) {
  if (tasks.length === 0) return null;
  return (
    <Box component="section" aria-label={title}>
      <Typography variant="h6" component="h2" color={tone === "error" ? "error" : undefined} sx={{ mb: 1 }}>
        {title} ({tasks.length})
      </Typography>
      <Stack spacing={1.5} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
        {tasks.map((t) => (
          <Box component="li" key={t.id}>
            <Card variant="outlined" sx={tone === "error" ? { borderColor: "error.main", bgcolor: "rgba(211, 26, 34, 0.04)" } : undefined} data-overdue={tone === "error" ? "true" : undefined}>
              <Box sx={{ p: 2, display: "flex", gap: 2, flexDirection: { xs: "column", md: "row" }, justifyContent: "space-between" }}>
                <Box sx={{ minWidth: 0 }}>
                  <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
                    <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>
                      {t.title}
                    </Typography>
                    <TaskStateChip status={t.status} dueDate={t.dueDate} today={today} />
                    {!t.isRequired && <Chip size="small" variant="outlined" label="Optional" />}
                    <OwnerChip role={t.ownerRole} />
                  </Box>
                  <Typography variant="body2" sx={{ mt: 0.5 }}>
                    For <strong>{t.joinerName}</strong> ({t.joinerCode}), joining {formatCalendarDate(t.joiningDate)}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {dueLabel(t.dueDate, today)} - {formatCalendarDate(t.dueDate)}
                  </Typography>
                  {t.description && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      {t.description}
                    </Typography>
                  )}
                </Box>
                <Box sx={{ flexShrink: 0 }}>
                  <TaskActions taskId={t.id} title={t.title} status={t.status} isRequired={t.isRequired} canReopen={canReopen} />
                </Box>
              </Box>
            </Card>
          </Box>
        ))}
      </Stack>
    </Box>
  );
}

