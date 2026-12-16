import type { Metadata } from "next";
import Link from "next/link";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import PersonAdd from "@mui/icons-material/PersonAdd";
import { LinkButton, LinkCardActionArea } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { db } from "@/lib/db";
import { canManageOnboarding } from "@/modules/onboarding/rules";
import { formatCalendarDate, istToday } from "@/modules/employees/schema";
import { fullName } from "@/modules/employees/rules";
import { STATUS_VIEWS, STATUS_VIEW_LABELS, WHEN_LABELS, WHEN_VIEWS, onboardingHref, parseOnboardingFilters } from "@/modules/onboarding/filters";
import { countMyOpenTasks, getDashboard } from "@/modules/onboarding/queries";
import { OWNER_ROLE_LABELS, dueLabel } from "@/modules/onboarding/rules";
import { PersonAvatar } from "../employees/EmployeeParts";
import CreateDefaultTemplateButton from "./CreateDefaultTemplateButton";
import { OnboardingStatusChip, ProgressBar, joiningWhen } from "./OnboardingParts";

export const metadata: Metadata = { title: "New joiner onboarding" };

const selectProps = { select: { native: true }, inputLabel: { shrink: true } } as const;

function StatCard({ label, value, hint, href, tone }: { label: string; value: number; hint: string; href: string; tone?: "error" }) {
  return (
    <Card variant="outlined" sx={tone === "error" && value > 0 ? { borderColor: "error.main" } : undefined}>
      <LinkCardActionArea href={href} sx={{ p: 2, height: "100%" }}>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
        <Typography variant="h4" component="p" color={tone === "error" && value > 0 ? "error" : "text.primary"} sx={{ fontWeight: 700, lineHeight: 1.2 }}>
          {value}
        </Typography>
        <Typography variant="caption" color="text.secondary">
          {hint}
        </Typography>
      </LinkCardActionArea>
    </Card>
  );
}

export default async function OnboardingPage({ searchParams }: PageProps<"/modules/onboarding">) {
  const user = await requireModule("onboarding");
  if (!canManageOnboarding(user.role)) throw new Error("Not allowed.");
  const filters = parseOnboardingFilters(await searchParams);
  const today = istToday();

  const [data, templateCount, myTasks] = await Promise.all([getDashboard(filters, today), db.onboardingTemplate.count({ where: { isActive: true } }), countMyOpenTasks(user)]);
  const filtered = filters.status !== "open" || filters.when !== "any";
  const { joiners, cards } = data;

  return (
    <Stack spacing={3}>
      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "flex-start", justifyContent: "space-between" }}>
        <Box>
          <Typography variant="h4" component="h1">
            New joiner onboarding
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
            Register a new joiner, follow the Day-1 checklist and see who still has something to do. Due dates are counted from the joining date. Dates are in India Standard Time.
          </Typography>
        </Box>
        <Stack direction="row" sx={{ gap: 1, flexWrap: "wrap" }}>
          <LinkButton href="/modules/onboarding/new" variant="contained" sx={{ whiteSpace: "nowrap" }}>
            <PersonAdd sx={{ mr: 1 }} fontSize="small" />
            New joiner
          </LinkButton>
          <LinkButton href="/modules/onboarding/my-tasks" variant="outlined" color="secondary" sx={{ whiteSpace: "nowrap" }}>
            My tasks{myTasks > 0 ? ` (${myTasks})` : ""}
          </LinkButton>
          <LinkButton href="/modules/onboarding/templates" variant="outlined" color="secondary" sx={{ whiteSpace: "nowrap" }}>
            Templates
          </LinkButton>
        </Stack>
      </Box>

      {templateCount === 0 && (
        <Alert severity="info" variant="outlined" action={<CreateDefaultTemplateButton variant="outlined" />}>
          There is no onboarding template yet. Create the standard Day-1 checklist to start (an Admin can edit it afterwards).
        </Alert>
      )}

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" } }}>
        <StatCard label="Joining this week" value={cards.thisWeek} hint={`${formatCalendarDate(data.week.from)} to ${formatCalendarDate(data.week.to)}`} href={onboardingHref({ status: "open", when: "week" })} />
        <StatCard label="Joining in the next 30 days" value={cards.next30} hint="Open onboardings, from today" href={onboardingHref({ status: "open", when: "30d" })} />
        <StatCard label="Overdue tasks" value={cards.overdue} hint="Waiting past the due date" href="#overdue" tone="error" />
        <StatCard label="Open onboardings" value={cards.open} hint="Not started or in progress" href={onboardingHref({ status: "open", when: "any" })} />
      </Box>

      {data.overdueTasks.length > 0 && (
        <Paper variant="outlined" id="overdue" component="section" aria-labelledby="overdue-title" sx={{ p: 2, borderColor: "error.light", scrollMarginTop: 88 }}>
          <Typography id="overdue-title" variant="h6" component="h2" color="error">
            Overdue tasks ({data.overdueTotal})
          </Typography>
          <Stack component="ul" sx={{ listStyle: "none", m: 0, p: 0, mt: 1 }} divider={<Box sx={{ borderBottom: 1, borderColor: "divider" }} />}>
            {data.overdueTasks.map((t) => (
              <Box component="li" key={t.id} sx={{ py: 1, display: "flex", gap: 1.5, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700, overflowWrap: "anywhere" }}>
                    {t.title}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    <Link href={`/modules/onboarding/${t.onboardingId}`} style={{ color: "inherit" }}>
                      {t.joinerName}
                    </Link>{" "}
                    - {t.ownerRole === "MANAGER" && t.assigneeName ? `${OWNER_ROLE_LABELS[t.ownerRole]}: ${t.assigneeName}` : OWNER_ROLE_LABELS[t.ownerRole]}
                  </Typography>
                </Box>
                <Chip size="small" color="error" label={`${dueLabel(t.dueDate, today)} (${formatCalendarDate(t.dueDate)})`} />
              </Box>
            ))}
          </Stack>
          {data.overdueTotal > data.overdueTasks.length && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
              Showing the {data.overdueTasks.length} oldest. Open a joiner to see the rest.
            </Typography>
          )}
        </Paper>
      )}

      <Paper variant="outlined" sx={{ p: 2 }}>
        <Box component="form" method="get" action="/modules/onboarding" aria-label="Filter onboardings" sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, 1fr)", lg: "1fr 1fr auto" }, alignItems: "end" }}>
          <TextField name="status" label="Status" select defaultValue={filters.status} size="small" slotProps={selectProps}>
            {STATUS_VIEWS.map((s) => (
              <option key={s} value={s}>
                {STATUS_VIEW_LABELS[s]}
              </option>
            ))}
          </TextField>
          <TextField name="when" label="Joining date" select defaultValue={filters.when} size="small" slotProps={selectProps}>
            {WHEN_VIEWS.map((w) => (
              <option key={w} value={w}>
                {WHEN_LABELS[w]}
              </option>
            ))}
          </TextField>
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button type="submit" variant="outlined" color="secondary">
              Filter
            </Button>
            {filtered && (
              <LinkButton href="/modules/onboarding" variant="text" color="secondary">
                Clear
              </LinkButton>
            )}
          </Box>
        </Box>
      </Paper>

      {joiners.length === 0 ? (
        <Paper variant="outlined" sx={{ py: 6, px: 2, textAlign: "center" }}>
          <Typography sx={{ fontWeight: 600 }}>{filtered ? "No onboardings match these filters." : "Nobody is being onboarded right now."}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: filtered ? 0 : 2 }}>
            {filtered ? "Try another status or joining date, or clear the filters." : "Register a new joiner to generate their Day-1 checklist."}
          </Typography>
          {!filtered && (
            <LinkButton href="/modules/onboarding/new" variant="contained">
              Register a new joiner
            </LinkButton>
          )}
        </Paper>
      ) : (
        <>
          <TableContainer component={Paper} variant="outlined" sx={{ display: { xs: "none", md: "block" } }}>
            <Table size="small" aria-label="Joiners">
              <TableHead>
                <TableRow>
                  <TableCell>Joiner</TableCell>
                  <TableCell>Joining</TableCell>
                  <TableCell>Reports to</TableCell>
                  <TableCell sx={{ minWidth: 200 }}>Progress</TableCell>
                  <TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {joiners.map((j) => (
                  <TableRow key={j.id} hover>
                    <TableCell>
                      <Box sx={{ display: "flex", gap: 1.5, alignItems: "center" }}>
                        <PersonAvatar firstName={j.employee.firstName} lastName={j.employee.lastName} />
                        <Box sx={{ minWidth: 0 }}>
                          <Link href={`/modules/onboarding/${j.id}`} style={{ fontWeight: 700, color: "inherit", textDecoration: "none" }}>
                            {fullName(j.employee)}
                          </Link>
                          <Typography variant="body2" color="text.secondary">
                            {j.employee.employeeCode} - {j.employee.designation.name}, {j.employee.department.name}
                          </Typography>
                        </Box>
                      </Box>
                    </TableCell>
                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                      {formatCalendarDate(j.joiningDate)}
                      <Typography variant="body2" color="text.secondary">
                        {joiningWhen(j.joiningDate, today)}
                      </Typography>
                    </TableCell>
                    <TableCell>{j.employee.reportingManager ? fullName(j.employee.reportingManager) : "-"}</TableCell>
                    <TableCell>
                      <ProgressBar percent={j.progress.percent} label={`Onboarding progress of ${fullName(j.employee)}`} sublabel={`${j.progress.done + j.progress.skipped} of ${j.progress.total} tasks`} />
                    </TableCell>
                    <TableCell>
                      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.5 }}>
                        <OnboardingStatusChip status={j.status} />
                        {j.overdue > 0 && <Chip size="small" color="error" label={`${j.overdue} overdue`} />}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <Stack spacing={1.5} sx={{ display: { xs: "flex", md: "none" } }} component="ul" aria-label="Joiners" style={{ listStyle: "none", padding: 0, margin: 0 }}>
            {joiners.map((j) => (
              <li key={j.id}>
                <Card variant="outlined">
                  <LinkCardActionArea href={`/modules/onboarding/${j.id}`} sx={{ p: 2 }}>
                    <Box sx={{ display: "flex", gap: 1.5, alignItems: "center", mb: 1.5 }}>
                      <PersonAvatar firstName={j.employee.firstName} lastName={j.employee.lastName} size={40} />
                      <Box sx={{ minWidth: 0, flex: 1 }}>
                        <Typography sx={{ fontWeight: 700 }}>{fullName(j.employee)}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          Joins {formatCalendarDate(j.joiningDate)} ({joiningWhen(j.joiningDate, today)})
                        </Typography>
                      </Box>
                      <OnboardingStatusChip status={j.status} />
                    </Box>
                    <ProgressBar percent={j.progress.percent} label={`Onboarding progress of ${fullName(j.employee)}`} sublabel={`${j.progress.done + j.progress.skipped} of ${j.progress.total} tasks`} />
                    {j.overdue > 0 && <Chip size="small" color="error" label={`${j.overdue} overdue`} sx={{ mt: 1 }} />}
                  </LinkCardActionArea>
                </Card>
              </li>
            ))}
          </Stack>
          {data.truncated && (
            <Typography variant="body2" color="text.secondary">
              Showing the first 300 onboardings. Use the filters to narrow the list.
            </Typography>
          )}
        </>
      )}
    </Stack>
  );
}
