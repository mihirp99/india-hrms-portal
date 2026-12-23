"use client";

import type { ReactNode } from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AddCircleOutline from "@mui/icons-material/AddCircleOutlined";
import CreateUserButton from "@/app/(portal)/modules/users/CreateUserButton";
import ArrowForward from "@mui/icons-material/ArrowForward";
import BadgeOutlined from "@mui/icons-material/BadgeOutlined";
import CelebrationOutlined from "@mui/icons-material/CelebrationOutlined";
import EventAvailableOutlined from "@mui/icons-material/EventAvailableOutlined";
import EventBusyOutlined from "@mui/icons-material/EventBusyOutlined";
import HowToRegOutlined from "@mui/icons-material/HowToRegOutlined";
import PersonAddAltOutlined from "@mui/icons-material/PersonAddAltOutlined";
import PersonOffOutlined from "@mui/icons-material/PersonOffOutlined";
import Alert from "@mui/material/Alert";
import AttendanceTodayCard from "@/components/attendance/AttendanceTodayCard";
import type { AttendanceBoardView } from "@/components/attendance/types";
import { LinkButton } from "@/components/LinkButton";
import { DividedStack } from "@/components/dashboard/DividedStack";
import { brand } from "@/brand";
import { opensModule } from "@/modules/registry";
import { AreaChart, BarChart, DonutChart, type Segment } from "./charts";

export interface DashboardKpi {
  label: string;
  value: string;
  note: string;
  percent?: number;
  tone: "red" | "green" | "gold" | "dark";
}

export interface DashboardData {
  firstName: string;
  greeting: string;
  dateLabel: string;
  cycleLabel: string;
  kpis: DashboardKpi[];
  hours: { labels: string[]; values: number[] };
  today: { segments: Segment[]; presentPercent: string; total: number };
  leaveByMonth: { labels: string[]; values: number[]; currentIndex: number; year: number };
  approvals: { id: string; name: string; type: string; dates: string; step: string }[];
  approvalsTotal: number;
  announcements: { title: string; date: string; text: string }[];
  holidays: { name: string; date: string; day: string; optional?: boolean }[];
  onboarding: { name: string; role: string; joining: string; done: number; total: number }[];
  outToday: { name: string; type: string; until: string }[];
  activity: { text: string; when: string }[];
  punchBoard: AttendanceBoardView | null;
  employeeLabel: string | null;
}

/** Which widget is backed by a finished module (shown only on the mock-up). */
export type SourceNote = "live";

const TONES = {
  red: { fg: brand.red, bg: "#fbe6e7" },
  green: { fg: "#2e7d32", bg: "#e4f2e5" },
  gold: { fg: "#a8741a", bg: brand.goldSoft },
  dark: { fg: brand.black, bg: "#ecebe8" },
} as const;

const KPI_ICONS = [<BadgeOutlined key="a" />, <HowToRegOutlined key="b" />, <EventBusyOutlined key="c" />, <PersonOffOutlined key="d" />];

function Panel({
  title,
  subtitle,
  action,
  children,
  soft = false,
  sx,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  soft?: boolean;
  sx?: object;
}) {
  return (
    <Card
      sx={{
        p: { xs: 2.25, md: 2.75 },
        display: "flex",
        flexDirection: "column",
        height: "100%",
        border: "1px solid",
        borderColor: "divider",
        boxShadow: (theme) => (theme.palette.mode === "dark" ? "none" : soft ? "0 10px 28px rgba(29,29,27,0.05)" : "0 4px 16px rgba(29,29,27,0.03)"),
        background: (theme) =>
          soft
            ? theme.palette.mode === "dark"
              ? `linear-gradient(145deg, ${theme.palette.background.paper} 0%, rgba(211,26,34,0.12) 100%)`
              : `linear-gradient(145deg, #fffdf9 0%, ${brand.goldSoft}40 55%, #fbe6e714 100%)`
            : theme.palette.background.paper,
        ...sx,
      }}
    >
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start", gap: 1, mb: 2, flexWrap: "wrap" }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, fontFamily: "var(--font-heading), Georgia, serif" }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
              {subtitle}
            </Typography>
          )}
        </Box>
        {action}
      </Stack>
      <Box sx={{ flex: 1, minHeight: 0 }}>{children}</Box>
    </Card>
  );
}

function Kpi({ kpi, icon }: { kpi: DashboardKpi; icon: ReactNode }) {
  const tone = TONES[kpi.tone];
  return (
    <Box
      sx={{
        p: 2.25,
        borderRadius: 3,
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "divider",
        height: "100%",
      }}
    >
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.9, lineHeight: 1.3 }}>
            {kpi.label}
          </Typography>
          <Typography component="p" sx={{ fontFamily: "var(--font-heading), Georgia, serif", fontSize: { xs: 30, md: 36 }, fontWeight: 700, lineHeight: 1.1, mt: 0.75 }}>
            {kpi.value}
          </Typography>
        </Box>
        <Avatar variant="rounded" sx={{ bgcolor: tone.bg, color: tone.fg, width: 44, height: 44, borderRadius: 2.5, flexShrink: 0 }}>
          {icon}
        </Avatar>
      </Stack>
      {kpi.percent !== undefined && (
        <LinearProgress
          variant="determinate"
          value={kpi.percent}
          aria-label={`${kpi.label} ${kpi.percent}%`}
          sx={{
            mt: 2,
            height: 6,
            borderRadius: 3,
            bgcolor: (theme) => (theme.palette.mode === "dark" ? "rgba(255,255,255,0.08)" : "#f0ebe2"),
            "& .MuiLinearProgress-bar": { bgcolor: tone.fg, borderRadius: 3 },
          }}
        />
      )}
      <Typography variant="body2" color="text.secondary" sx={{ mt: 1.25 }}>
        {kpi.note}
      </Typography>
    </Box>
  );
}

function Initials({ name }: { name: string }) {
  const letters = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return <Avatar sx={{ width: 36, height: 36, fontSize: 13, fontWeight: 700, bgcolor: brand.goldSoft, color: brand.black }}>{letters}</Avatar>;
}

function EmptyLine({ text }: { text: string }) {
  return (
    <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: "center", px: 2 }}>
      {text}
    </Typography>
  );
}

export default function AdminDashboardView({
  data,
  showSources: _showSources = false,
  variant = "admin",
  openModules,
  actorRole = "ADMIN",
}: {
  data: DashboardData;
  showSources?: boolean;
  variant?: "admin" | "hr";
  openModules?: readonly string[];
  actorRole?: "ADMIN" | "SUPER_ADMIN";
}) {
  const canEmployees = opensModule(openModules, "employees");
  const canOnboarding = opensModule(openModules, "onboarding");
  const canLeave = opensModule(openModules, "leave");
  const canHolidays = opensModule(openModules, "holidays");
  const canAttendance = opensModule(openModules, "attendance");
  const canApprovals = opensModule(openModules, "approvals");
  const canAnnouncements = opensModule(openModules, "announcements");
  const canAudit = opensModule(openModules, "audit");
  const activityHref = variant === "admin" ? "/modules/audit" : "/modules/approvals";
  const activityLabel = variant === "admin" ? "Audit trail" : "Approvals";
  const showActivityLink = variant === "admin" ? canAudit : canApprovals;
  const heroLine =
    variant === "hr"
      ? data.punchBoard
        ? "Check in below, then manage people, leave and onboarding for SolidCAM India today."
        : "Manage people, leave and onboarding for SolidCAM India today."
      : "Portal setup, people records and onboarding for SolidCAM India.";

  return (
    <Stack spacing={{ xs: 3, md: 3.5 }}>
      <Box
        sx={{
          position: "relative",
          overflow: "hidden",
          p: { xs: 2.5, md: 3.25 },
          borderRadius: 3.5,
          border: "1px solid",
          borderColor: "divider",
          background: (theme) =>
            theme.palette.mode === "dark"
              ? `linear-gradient(125deg, ${theme.palette.background.paper} 0%, #2a1718 55%, #1c1c1c 100%)`
              : `linear-gradient(125deg, #fff 0%, ${brand.paper} 48%, #fbe6e7 100%)`,
        }}
      >
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            right: -48,
            top: -56,
            width: 220,
            height: 220,
            borderRadius: "50%",
            background: `radial-gradient(circle, ${brand.red}14 0%, transparent 70%)`,
            pointerEvents: "none",
          }}
        />
        <Stack direction={{ xs: "column", lg: "row" }} sx={{ justifyContent: "space-between", alignItems: { lg: "flex-end" }, gap: 2.5 }}>
          <Box sx={{ minWidth: 0, maxWidth: 640 }}>
            <Typography variant="overline" sx={{ color: brand.redDark, letterSpacing: 1.1, fontWeight: 700 }}>
              {variant === "hr" ? "HR dashboard" : "Admin dashboard"}
            </Typography>
            <Typography variant="h4" component="h1" sx={{ fontFamily: "var(--font-heading), Georgia, serif", fontWeight: 700, mt: 0.5 }}>
              {data.greeting}, {data.firstName}
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 0.75 }}>
              {data.dateLabel}. {heroLine}
            </Typography>
          </Box>
          <Stack spacing={1.5} sx={{ alignItems: { xs: "flex-start", lg: "flex-end" } }}>
            {variant === "hr" && (
              <Chip
                variant="outlined"
                label={`Attendance cycle · ${data.cycleLabel}`}
                sx={{ bgcolor: "background.paper", borderColor: "divider", fontWeight: 600 }}
              />
            )}
            <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1, justifyContent: { lg: "flex-end" } }}>
              {canEmployees && (
              <LinkButton href="/modules/employees/new" variant="contained" size="small" startIcon={<PersonAddAltOutlined />}>
                Add employee
              </LinkButton>
              )}
              {canOnboarding && (
              <LinkButton href="/modules/onboarding/new" variant="outlined" color="secondary" size="small" startIcon={<AddCircleOutline />}>
                New joiner
              </LinkButton>
              )}
              {variant === "hr" && canLeave && (
                <LinkButton href="/modules/leave" variant="outlined" color="secondary" size="small" startIcon={<EventAvailableOutlined />}>
                  Leave
                </LinkButton>
              )}
              {variant === "admin" && (
                <>
                  <CreateUserButton actorRole={actorRole} />
                  <LinkButton href="/modules/users" variant="outlined" color="secondary" size="small">
                    Users
                  </LinkButton>
                </>
              )}
              {canHolidays && (
              <LinkButton href="/modules/holidays" variant="outlined" color="secondary" size="small" startIcon={<CelebrationOutlined />}>
                Holidays
              </LinkButton>
              )}
            </Stack>
          </Stack>
        </Stack>
      </Box>

      {variant === "hr" && canAttendance &&
        (data.punchBoard ? (
          <AttendanceTodayCard board={data.punchBoard} variant="compact" employeeLabel={data.employeeLabel} />
        ) : (
          <Alert severity="warning">Your login is not linked to an employee record, so you cannot punch yet. Link your profile in Employee master.</Alert>
        ))}

      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", xl: "repeat(4, minmax(0, 1fr))" },
        }}
      >
        {data.kpis.map((k, i) => (
          <Kpi key={k.label} kpi={k} icon={KPI_ICONS[i]} />
        ))}
      </Box>

      {variant === "hr" && (canAttendance || canApprovals) && (
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 1.15fr) minmax(0, 0.85fr)" } }}>
        {canAttendance && (
        <Panel title="Today's attendance" subtitle={`${data.today.total} active employees`} soft>
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={{ xs: 2.5, sm: 4 }}
            sx={{ alignItems: "center", justifyContent: "center", flex: 1, py: { xs: 1, md: 2 } }}
          >
            <DonutChart segments={data.today.segments} centerValue={data.today.presentPercent} centerLabel="present" size={188} />
            <Stack spacing={1.5} sx={{ minWidth: 180, width: { xs: "100%", sm: "auto" } }}>
              {data.today.segments.map((s) => (
                <Stack key={s.label} direction="row" sx={{ alignItems: "center", gap: 1.25 }}>
                  <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: s.color, flexShrink: 0 }} />
                  <Typography variant="body2" sx={{ flex: 1 }}>
                    {s.label}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700, minWidth: 24, textAlign: "right" }}>
                    {s.value}
                  </Typography>
                </Stack>
              ))}
              <Box sx={{ pt: 0.5 }}>
                <LinkButton href="/modules/attendance/team" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
                  Team today
                </LinkButton>
              </Box>
            </Stack>
          </Stack>
        </Panel>
        )}

        {canApprovals && (
        <Panel
          title="Waiting for approval"
          subtitle={
            data.approvalsTotal
              ? `${data.approvalsTotal} request${data.approvalsTotal === 1 ? "" : "s"} need a decision`
              : "Your approval inbox is clear"
          }
          action={
            <LinkButton href="/modules/approvals" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              View all
            </LinkButton>
          }
        >
          {data.approvals.length === 0 ? (
            <EmptyLine text="Nothing is waiting for you right now." />
          ) : (
            <DividedStack sx={{ mx: -0.5 }}>
              {data.approvals.map((a) => (
                <Stack key={a.id} direction="row" spacing={1.5} sx={{ py: 1.35, px: 0.5, alignItems: "center" }}>
                  <Initials name={a.name} />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                      {a.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
                      {a.type} · {a.dates}
                    </Typography>
                  </Box>
                  <Chip size="small" label={a.step} variant="outlined" />
                </Stack>
              ))}
            </DividedStack>
          )}
        </Panel>
        )}
      </Box>
      )}

      {variant === "hr" && (canAttendance || canLeave) && (
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" } }}>
        {canAttendance && (
        <Panel title="Average working hours" subtitle="Per employee, last 7 working days">
          <Box sx={{ pt: 0.5 }}>
            <AreaChart labels={data.hours.labels} values={data.hours.values} target={8} targetLabel="8 h target" unit="hours per day" yMax={10} />
          </Box>
        </Panel>
        )}
        {canLeave && (
        <Panel title="Leave days taken" subtitle={`Approved leave per month · ${data.leaveByMonth.year}`}>
          <Box sx={{ pt: 0.5 }}>
            <BarChart labels={data.leaveByMonth.labels} values={data.leaveByMonth.values} highlightIndex={data.leaveByMonth.currentIndex} unit="leave days per month" />
          </Box>
        </Panel>
        )}
      </Box>
      )}

      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" } }}>
        {variant === "hr" && canLeave && (
        <Panel title="Out of office today" subtitle="Approved leave covering today">
          {data.outToday.length === 0 ? (
            <EmptyLine text="Everyone is in today." />
          ) : (
            <DividedStack>
              {data.outToday.map((p) => (
                <Stack key={p.name} direction="row" spacing={1.5} sx={{ py: 1.25, alignItems: "center" }}>
                  <Initials name={p.name} />
                  <Typography variant="body2" sx={{ flex: 1, fontWeight: 600 }} noWrap>
                    {p.name}
                  </Typography>
                  <Chip size="small" label={p.type} />
                  <Typography variant="caption" color="text.secondary" sx={{ minWidth: 78, textAlign: "right" }}>
                    until {p.until}
                  </Typography>
                </Stack>
              ))}
            </DividedStack>
          )}
        </Panel>
        )}

        {canOnboarding && (
        <Panel
          title="New joiners"
          subtitle="Onboarding in progress"
          action={
            <LinkButton href="/modules/onboarding" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              Open
            </LinkButton>
          }
        >
          {data.onboarding.length === 0 ? (
            <EmptyLine text="No one is being onboarded right now." />
          ) : (
            <DividedStack>
              {data.onboarding.map((o) => (
                <Box key={o.name} sx={{ py: 1.35 }}>
                  <Stack direction="row" sx={{ justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      {o.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      Joins {o.joining}
                    </Typography>
                  </Stack>
                  <Typography variant="caption" color="text.secondary">
                    {o.role}
                  </Typography>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center", mt: 1 }}>
                    <LinearProgress
                      variant="determinate"
                      value={(o.done / o.total) * 100}
                      aria-label={`${o.name} onboarding ${o.done} of ${o.total} tasks`}
                      sx={{
                        flex: 1,
                        height: 6,
                        borderRadius: 3,
                        bgcolor: (theme) => (theme.palette.mode === "dark" ? "rgba(255,255,255,0.08)" : "#f0ebe2"),
                        "& .MuiLinearProgress-bar": { bgcolor: brand.red, borderRadius: 3 },
                      }}
                    />
                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                      {o.done}/{o.total}
                    </Typography>
                  </Stack>
                </Box>
              ))}
            </DividedStack>
          )}
        </Panel>
        )}
      </Box>

      {(canHolidays || canAnnouncements) && (
      <Box sx={{ display: "grid", gap: 2.5, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" } }}>
        {canHolidays && (
        <Panel
          title="Upcoming holidays"
          action={
            <LinkButton href="/modules/holidays" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              Calendar
            </LinkButton>
          }
        >
          {data.holidays.length === 0 ? (
            <EmptyLine text="No upcoming holidays listed yet." />
          ) : (
            <DividedStack>
              {data.holidays.map((h) => (
                <Stack key={h.date + h.name} direction="row" spacing={1.5} sx={{ py: 1.25, alignItems: "center" }}>
                  <Box sx={{ width: 52, textAlign: "center", bgcolor: (theme) => (theme.palette.mode === "dark" ? "rgba(211,26,34,0.2)" : "#fbe6e7"), color: (theme) => (theme.palette.mode === "dark" ? "#ff8a8a" : brand.redDark), borderRadius: 2.5, py: 0.75, flexShrink: 0 }}>
                    <Typography sx={{ fontSize: 18, fontWeight: 700, lineHeight: 1.1 }}>{h.date.split(" ")[0]}</Typography>
                    <Typography sx={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: 0.6 }}>{h.date.split(" ")[1]}</Typography>
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                      {h.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {h.day}
                    </Typography>
                  </Box>
                  {h.optional && <Chip size="small" label="Optional" variant="outlined" />}
                </Stack>
              ))}
            </DividedStack>
          )}
        </Panel>
        )}

        {canAnnouncements && (
        <Panel title="Announcements">
          {data.announcements.length === 0 ? (
            <EmptyLine text="No announcements yet." />
          ) : (
            <DividedStack>
              {data.announcements.map((a) => (
                <Box key={a.title} sx={{ py: 1.35 }}>
                  <Stack direction="row" sx={{ justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {a.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                      {a.date}
                    </Typography>
                  </Stack>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {a.text}
                  </Typography>
                </Box>
              ))}
            </DividedStack>
          )}
        </Panel>
        )}
      </Box>
      )}

      <Panel
        title="Recent activity"
        subtitle={variant === "admin" ? "Latest events from the audit trail" : "Latest portal activity"}
        action={
          showActivityLink ? (
          <LinkButton href={activityHref} size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
            {activityLabel}
          </LinkButton>
          ) : undefined
        }
      >
        {data.activity.length === 0 ? (
          <EmptyLine text="No activity recorded yet." />
        ) : (
          <Box
            sx={{
              display: "grid",
              gap: 1,
              gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" },
            }}
          >
            {data.activity.slice(0, 8).map((a, i) => (
              <Stack
                key={i}
                direction="row"
                sx={{
                  py: 1.25,
                  px: 1.5,
                  justifyContent: "space-between",
                  gap: 2,
                  borderRadius: 2,
                  bgcolor: (theme) => (theme.palette.mode === "dark" ? "rgba(255,255,255,0.04)" : brand.paper),
                  border: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Typography variant="body2" sx={{ minWidth: 0 }}>
                  {a.text}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                  {a.when}
                </Typography>
              </Stack>
            ))}
          </Box>
        )}
      </Panel>
    </Stack>
  );
}
