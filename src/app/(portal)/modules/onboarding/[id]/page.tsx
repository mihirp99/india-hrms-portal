import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { formatDateTimeIST } from "@/lib/format";
import { fullName } from "@/modules/employees/rules";
import { istToday } from "@/modules/employees/schema";
import { getOnboarding } from "@/modules/onboarding/queries";
import { MANAGER_FALLBACK_NOTE, canManageOnboarding, dueLabel, groupByDueDate, isOpenStatus, offsetLabel, daysBetween } from "@/modules/onboarding/rules";
import { idSchema } from "@/modules/onboarding/schema";
import { PersonAvatar } from "../../employees/EmployeeParts";
import OnboardingActions from "../OnboardingActions";
import { OnboardingStatusChip, OwnerChip, ProgressBar, TaskStateChip, joiningWhen, weekdayDate } from "../OnboardingParts";
import TaskActions from "../TaskActions";

export async function generateMetadata({ params }: PageProps<"/modules/onboarding/[id]">): Promise<Metadata> {
  const { id } = await params;
  if (!idSchema.safeParse(id).success) return { title: "Onboarding" };
  const row = await getOnboarding(id).catch(() => null);
  return { title: row ? `Onboarding - ${fullName(row.employee)}` : "Onboarding" };
}

export default async function OnboardingDetailPage({ params, searchParams }: PageProps<"/modules/onboarding/[id]">) {
  const viewer = await requireModule("onboarding");
  if (!canManageOnboarding(viewer.role)) throw new Error("Not allowed.");
  const { id } = await params;
  if (!idSchema.safeParse(id).success) notFound();
  const onboarding = await getOnboarding(id);
  if (!onboarding) notFound();

  const query = await searchParams;
  const created = (Array.isArray(query.created) ? query.created[0] : query.created) === "1";
  const today = istToday();
  const name = fullName(onboarding.employee);
  const open = isOpenStatus(onboarding.status);
  const { progress } = onboarding;
  const groups = groupByDueDate(onboarding.tasks);
  const optionalPending = onboarding.tasks.filter((t) => !t.isRequired && t.status === "PENDING").length;
  const manager = onboarding.employee.reportingManager;
  const managerFallbackTasks = onboarding.tasks.filter((t) => t.ownerRole === "HR" && t.description?.includes(MANAGER_FALLBACK_NOTE)).length;

  return (
    <Stack spacing={3} sx={{ maxWidth: 1000 }}>
      <Box>
        <LinkButton href="/modules/onboarding" variant="text" color="secondary" size="small" sx={{ ml: -1, mb: 1 }}>
          &larr; Back to onboarding
        </LinkButton>
        <Box sx={{ display: "flex", gap: 2, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
          <Box sx={{ display: "flex", gap: 2, alignItems: "center", minWidth: 0 }}>
            <PersonAvatar firstName={onboarding.employee.firstName} lastName={onboarding.employee.lastName} size={56} />
            <Box sx={{ minWidth: 0 }}>
              <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", flexWrap: "wrap" }}>
                <Typography variant="h4" component="h1" sx={{ overflowWrap: "anywhere" }}>
                  {name}
                </Typography>
                <OnboardingStatusChip status={onboarding.status} size="medium" />
              </Box>
              <Typography color="text.secondary">
                {onboarding.employee.employeeCode} - {onboarding.employee.designation.name}, {onboarding.employee.department.name}
              </Typography>
            </Box>
          </Box>
          <LinkButton href={`/modules/employees/${onboarding.employee.id}`} variant="outlined" color="secondary">
            Open employee record
          </LinkButton>
        </Box>
      </Box>

      {created && (
        <Alert severity="success" variant="outlined">
          Onboarding started for {name}. The people who own tasks have been notified.
        </Alert>
      )}
      {onboarding.status === "COMPLETED" && (
        <Alert severity="success" variant="outlined">
          Onboarding completed on {formatDateTimeIST(onboarding.completedAt)}. The checklist is now read-only.
        </Alert>
      )}
      {onboarding.status === "CANCELLED" && (
        <Alert severity="warning" variant="outlined">
          Onboarding cancelled on {formatDateTimeIST(onboarding.cancelledAt)}. Reason: {onboarding.cancelReason}
        </Alert>
      )}
      {open && managerFallbackTasks > 0 && (
        <Alert severity="info" variant="outlined">
          {name} has no reporting manager with an active portal login, so {managerFallbackTasks} {managerFallbackTasks === 1 ? "task that belongs" : "tasks that belong"} to the manager {managerFallbackTasks === 1 ? "is" : "are"} owned by HR.
        </Alert>
      )}

      <Card variant="outlined">
        <CardContent>
          <Box sx={{ display: "grid", gap: 3, gridTemplateColumns: { xs: "1fr", md: "1.2fr 1fr" } }}>
            <Box>
              <Typography variant="h6" component="h2" sx={{ mb: 1 }}>
                Progress
              </Typography>
              <ProgressBar percent={progress.percent} label={`Onboarding progress of ${name}`} sublabel={`${progress.done + progress.skipped} of ${progress.total} tasks resolved`} />
              <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap", mt: 1.5 }}>
                <Chip size="small" color="success" variant="outlined" label={`${progress.done} done`} />
                {progress.skipped > 0 && <Chip size="small" variant="outlined" label={`${progress.skipped} skipped`} />}
                <Chip size="small" variant="outlined" label={`${progress.pending} to do`} />
                <Chip size="small" variant="outlined" color={progress.requiredPending === 0 ? "success" : "warning"} label={`${progress.requiredDone} of ${progress.requiredTotal} required done`} />
              </Stack>
              {open && (
                <Box sx={{ mt: 2 }}>
                  <OnboardingActions onboardingId={onboarding.id} name={name} status={onboarding.status} requiredPending={progress.requiredPending} optionalPending={optionalPending} hasTasks={progress.total > 0} />
                </Box>
              )}
              {onboarding.status === "CANCELLED" && (
                <Box sx={{ mt: 2 }}>
                  <OnboardingActions onboardingId={onboarding.id} name={name} status={onboarding.status} requiredPending={progress.requiredPending} optionalPending={optionalPending} hasTasks={progress.total > 0} />
                </Box>
              )}
            </Box>
            <Box component="dl" sx={{ m: 0, display: "grid", gridTemplateColumns: "auto 1fr", gap: 1, columnGap: 2, alignContent: "start" }}>
              <Detail label="Joining date" value={`${weekdayDate(onboarding.joiningDate)} (${joiningWhen(onboarding.joiningDate, today)})`} />
              <Detail label="Reporting manager" value={manager ? fullName(manager) : "None set"} />
              <Detail label="Portal login" value={onboarding.employee.userId ? "Created" : "Not created yet"} />
              <Detail label="Template" value={onboarding.template?.name ?? "Deleted template"} />
              <Detail label="Started by" value={`${onboarding.createdByName ?? "Unknown"}, ${formatDateTimeIST(onboarding.createdAt)}`} />
            </Box>
          </Box>
        </CardContent>
      </Card>

      <Box component="section" aria-labelledby="checklist-title">
        <Typography id="checklist-title" variant="h5" component="h2" sx={{ mb: 1.5 }}>
          Checklist
        </Typography>
        {groups.length === 0 ? (
          <Paper variant="outlined" sx={{ py: 5, textAlign: "center" }}>
            <Typography sx={{ fontWeight: 600 }}>There are no tasks on this onboarding.</Typography>
          </Paper>
        ) : (
          <Stack spacing={2.5}>
            {groups.map((group) => {
              const offset = daysBetween(onboarding.joiningDate, group.dueDate);
              const hasOpen = group.tasks.some((t) => t.status === "PENDING");
              return (
                <Box key={group.dueDate} component="section" aria-label={`Due ${weekdayDate(group.dueDate)}`}>
                  <Box sx={{ display: "flex", gap: 1, alignItems: "baseline", flexWrap: "wrap", mb: 1 }}>
                    <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 700 }}>
                      {weekdayDate(group.dueDate)}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      {offsetLabel(offset)}
                      {open && hasOpen ? ` - ${dueLabel(group.dueDate, today).toLowerCase()}` : ""}
                    </Typography>
                  </Box>
                  <Stack spacing={1} component="ul" sx={{ listStyle: "none", m: 0, p: 0 }}>
                    {group.tasks.map((task) => {
                      const overdue = task.status === "PENDING" && task.dueDate < today && open;
                      return (
                        <Box component="li" key={task.id}>
                          <Card variant="outlined" sx={overdue ? { borderColor: "error.main", bgcolor: "rgba(211, 26, 34, 0.04)" } : undefined} data-overdue={overdue ? "true" : undefined} data-task-status={task.status}>
                            <Box sx={{ p: 2, display: "flex", gap: 2, flexDirection: { xs: "column", md: "row" }, justifyContent: "space-between" }}>
                              <Box sx={{ minWidth: 0 }}>
                                <Box sx={{ display: "flex", gap: 1, alignItems: "center", flexWrap: "wrap" }}>
                                  <Typography variant="subtitle1" component="h4" sx={{ fontWeight: 700, overflowWrap: "anywhere", textDecoration: task.status === "DONE" ? "line-through" : undefined, color: task.status === "DONE" ? "text.secondary" : undefined }}>
                                    {task.title}
                                  </Typography>
                                  <TaskStateChip status={task.status} dueDate={task.dueDate} today={today} />
                                  {!task.isRequired && <Chip size="small" variant="outlined" label="Optional" />}
                                  <OwnerChip role={task.ownerRole} assigneeName={task.assigneeName} />
                                </Box>
                                {task.description && (
                                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                                    {task.description}
                                  </Typography>
                                )}
                                {task.status !== "PENDING" && (
                                  <Typography variant="body2" sx={{ mt: 0.75 }}>
                                    {task.status === "DONE" ? "Done" : "Skipped"} by {task.completedByName ?? "someone"} on {formatDateTimeIST(task.completedAt)}
                                    {task.note ? ` - "${task.note}"` : ""}
                                  </Typography>
                                )}
                              </Box>
                              {open && (
                                <Box sx={{ flexShrink: 0 }}>
                                  <TaskActions taskId={task.id} title={task.title} status={task.status} isRequired={task.isRequired} canReopen />
                                </Box>
                              )}
                            </Box>
                          </Card>
                        </Box>
                      );
                    })}
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        )}
      </Box>
      <Typography variant="body2" color="text.secondary">
        Due dates are the joining date plus the task&apos;s offset; weekends and holidays are not adjusted. Tasks can be changed by their owner, HR or an Admin. See{" "}
        <Link href="/modules/onboarding/templates" style={{ color: "inherit" }}>
          templates
        </Link>{" "}
        to change the standard checklist (new joiners only; running onboardings keep their tasks).
      </Typography>
    </Stack>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <>
      <Typography component="dt" variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600, overflowWrap: "anywhere" }}>
        {value}
      </Typography>
    </>
  );
}
