import type { ReactNode } from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import LinearProgress from "@mui/material/LinearProgress";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import BadgeOutlined from "@mui/icons-material/BadgeOutlined";
import EventBusyOutlined from "@mui/icons-material/EventBusyOutlined";
import HowToRegOutlined from "@mui/icons-material/HowToRegOutlined";
import PersonOffOutlined from "@mui/icons-material/PersonOffOutlined";
import PersonAddAltOutlined from "@mui/icons-material/PersonAddAltOutlined";
import EventAvailableOutlined from "@mui/icons-material/EventAvailableOutlined";
import CelebrationOutlined from "@mui/icons-material/CelebrationOutlined";
import AddCircleOutline from "@mui/icons-material/AddCircleOutlined";
import ArrowForward from "@mui/icons-material/ArrowForward";
import { LinkButton } from "@/components/LinkButton";
import { brand } from "@/brand";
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
}

/** Which widget is backed by a finished module (shown only on the mock-up). */
export type SourceNote = "live" | "needs-attendance" | "needs-announcements";

const TONES = {
  red: { fg: brand.red, bg: "#fbe6e7" },
  green: { fg: "#2e7d32", bg: "#e4f2e5" },
  gold: { fg: "#a8741a", bg: brand.goldSoft },
  dark: { fg: brand.black, bg: "#ecebe8" },
} as const;

function SourceChip({ note }: { note?: SourceNote }) {
  if (!note) return null;
  const label = note === "live" ? "Live data" : note === "needs-attendance" ? "Needs Attendance module" : "Needs Announcements module";
  return <Chip size="small" variant="outlined" label={label} color={note === "live" ? "success" : "default"} sx={{ height: 20, fontSize: 11 }} />;
}

function Panel({ title, subtitle, action, source, children, sx }: { title: string; subtitle?: string; action?: ReactNode; source?: SourceNote; children: ReactNode; sx?: object }) {
  return (
    <Card sx={{ p: { xs: 2, sm: 2.5 }, display: "flex", flexDirection: "column", ...sx }}>
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start", gap: 1, mb: 1.5, flexWrap: "wrap" }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 700, fontFamily: "var(--font-heading), Georgia, serif" }}>
            {title}
          </Typography>
          {subtitle && (
            <Typography variant="caption" color="text.secondary">
              {subtitle}
            </Typography>
          )}
        </Box>
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexShrink: 0, flexWrap: "wrap" }}>
          <SourceChip note={source} />
          {action}
        </Stack>
      </Stack>
      {children}
    </Card>
  );
}

function Kpi({ kpi, icon, source }: { kpi: DashboardKpi; icon: ReactNode; source?: SourceNote }) {
  const tone = TONES[kpi.tone];
  return (
    <Card sx={{ p: 2.25 }}>
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <Box>
          <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.8, lineHeight: 1.4 }}>
            {kpi.label}
          </Typography>
          <Typography component="p" sx={{ fontFamily: "var(--font-heading), Georgia, serif", fontSize: 34, fontWeight: 700, lineHeight: 1.15, mt: 0.5 }}>
            {kpi.value}
          </Typography>
        </Box>
        <Avatar variant="rounded" sx={{ bgcolor: tone.bg, color: tone.fg, width: 40, height: 40, borderRadius: 2.5 }}>
          {icon}
        </Avatar>
      </Stack>
      {kpi.percent !== undefined && <LinearProgress variant="determinate" value={kpi.percent} aria-label={`${kpi.label} ${kpi.percent}%`} sx={{ mt: 1.5, height: 6, borderRadius: 3, bgcolor: "#f0ebe2", "& .MuiLinearProgress-bar": { bgcolor: tone.fg, borderRadius: 3 } }} />}
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", mt: 1, flexWrap: "wrap", gap: 0.5 }}>
        <Typography variant="caption" color="text.secondary">
          {kpi.note}
        </Typography>
        {source && source !== "live" && <SourceChip note={source} />}
      </Stack>
    </Card>
  );
}

function Initials({ name }: { name: string }) {
  const letters = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return <Avatar sx={{ width: 34, height: 34, fontSize: 13, fontWeight: 700, bgcolor: brand.goldSoft, color: brand.black }}>{letters}</Avatar>;
}

function EmptyLine({ text }: { text: string }) {
  return (
    <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
      {text}
    </Typography>
  );
}

const KPI_ICONS = [<BadgeOutlined key="a" />, <HowToRegOutlined key="b" />, <EventBusyOutlined key="c" />, <PersonOffOutlined key="d" />];
const KPI_SOURCES: (SourceNote | undefined)[] = ["live", "needs-attendance", "live", "needs-attendance"];

export default function AdminDashboardView({ data, showSources = false }: { data: DashboardData; showSources?: boolean }) {
  const src = (n: SourceNote) => (showSources ? n : undefined);
  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: "column", md: "row" }} sx={{ justifyContent: "space-between", alignItems: { md: "flex-end" }, gap: 2 }}>
        <Box>
          <Typography variant="h4" component="h1">
            {data.greeting}, {data.firstName}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            {data.dateLabel}. Here is what is happening at SolidCAM India today.
          </Typography>
        </Box>
        <Chip variant="outlined" label={`Attendance cycle: ${data.cycleLabel}`} sx={{ bgcolor: "#fff", alignSelf: { xs: "flex-start", md: "auto" } }} />
      </Stack>

      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        <LinkButton href="/modules/employees/new" variant="contained" size="small" startIcon={<PersonAddAltOutlined />}>
          Add employee
        </LinkButton>
        <LinkButton href="/modules/onboarding/new" variant="outlined" color="secondary" size="small" startIcon={<AddCircleOutline />}>
          Register new joiner
        </LinkButton>
        <LinkButton href="/modules/leave" variant="outlined" color="secondary" size="small" startIcon={<EventAvailableOutlined />}>
          Apply for leave
        </LinkButton>
        <LinkButton href="/modules/holidays" variant="outlined" color="secondary" size="small" startIcon={<CelebrationOutlined />}>
          Holiday calendar
        </LinkButton>
      </Stack>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}>
        {data.kpis.map((k, i) => (
          <Kpi key={k.label} kpi={k} icon={KPI_ICONS[i]} source={showSources ? KPI_SOURCES[i] : undefined} />
        ))}
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 7fr) minmax(0, 5fr)" } }}>
        <Panel title="Average working hours" subtitle="Per employee, last 7 working days" source={src("needs-attendance")}>
          <AreaChart labels={data.hours.labels} values={data.hours.values} target={8} targetLabel="8 h target" unit="hours per day" yMax={10} />
        </Panel>
        <Panel title="Today's attendance" subtitle={`${data.today.total} active employees`} source={src("needs-attendance")}>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={3} sx={{ alignItems: "center", justifyContent: "center", flex: 1, py: 1 }}>
            <DonutChart segments={data.today.segments} centerValue={data.today.presentPercent} centerLabel="present" />
            <Stack spacing={1.25} sx={{ minWidth: 170 }}>
              {data.today.segments.map((s) => (
                <Stack key={s.label} direction="row" sx={{ alignItems: "center", gap: 1 }}>
                  <Box sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: s.color, flexShrink: 0 }} />
                  <Typography variant="body2" sx={{ flex: 1 }}>
                    {s.label}
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {s.value}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          </Stack>
        </Panel>
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 7fr) minmax(0, 5fr)" } }}>
        <Panel title="Leave days taken" subtitle={`Approved leave per month, ${data.leaveByMonth.year}`} source={src("live")}>
          <BarChart labels={data.leaveByMonth.labels} values={data.leaveByMonth.values} highlightIndex={data.leaveByMonth.currentIndex} unit="leave days per month" />
        </Panel>
        <Panel
          title="Waiting for approval"
          subtitle={`${data.approvalsTotal} request${data.approvalsTotal === 1 ? "" : "s"} need a decision`}
          source={src("live")}
          action={
            <LinkButton href="/modules/approvals" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              View all
            </LinkButton>
          }
        >
          {data.approvals.length === 0 ? (
            <EmptyLine text="Nothing is waiting for you. Nice and clear." />
          ) : (
            <Stack divider={<Divider flexItem />} sx={{ mx: -0.5 }}>
              {data.approvals.map((a) => (
                <Stack key={a.id} direction="row" spacing={1.5} sx={{ py: 1.25, px: 0.5, alignItems: "center" }}>
                  <Initials name={a.name} />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                      {a.name}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
                      {a.type} &middot; {a.dates}
                    </Typography>
                  </Box>
                  <Chip size="small" label={a.step} variant="outlined" />
                </Stack>
              ))}
            </Stack>
          )}
        </Panel>
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))" } }}>
        <Panel title="Announcements" source={src("needs-announcements")}>
          {data.announcements.length === 0 ? (
            <EmptyLine text="No announcements yet." />
          ) : (
            <Stack divider={<Divider flexItem />}>
              {data.announcements.map((a) => (
                <Box key={a.title} sx={{ py: 1.25 }}>
                  <Stack direction="row" sx={{ justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {a.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                      {a.date}
                    </Typography>
                  </Stack>
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.25 }}>
                    {a.text}
                  </Typography>
                </Box>
              ))}
            </Stack>
          )}
        </Panel>

        <Panel
          title="Upcoming holidays"
          source={src("live")}
          action={
            <LinkButton href="/modules/holidays" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              Calendar
            </LinkButton>
          }
        >
          {data.holidays.length === 0 ? (
            <EmptyLine text="No upcoming holidays. HR can add them in the Holiday calendar." />
          ) : (
            <Stack divider={<Divider flexItem />}>
              {data.holidays.map((h) => (
                <Stack key={h.date + h.name} direction="row" spacing={1.5} sx={{ py: 1.1, alignItems: "center" }}>
                  <Box sx={{ width: 46, textAlign: "center", bgcolor: "#fbe6e7", color: brand.redDark, borderRadius: 2, py: 0.5, flexShrink: 0 }}>
                    <Typography sx={{ fontSize: 17, fontWeight: 700, lineHeight: 1.1 }}>{h.date.split(" ")[0]}</Typography>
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
            </Stack>
          )}
        </Panel>

        <Panel
          title="New joiners"
          subtitle="Onboarding in progress"
          source={src("live")}
          action={
            <LinkButton href="/modules/onboarding" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              Open
            </LinkButton>
          }
        >
          {data.onboarding.length === 0 ? (
            <EmptyLine text="No one is being onboarded right now." />
          ) : (
            <Stack divider={<Divider flexItem />}>
              {data.onboarding.map((o) => (
                <Box key={o.name} sx={{ py: 1.25 }}>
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
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center", mt: 0.75 }}>
                    <LinearProgress variant="determinate" value={(o.done / o.total) * 100} aria-label={`${o.name} onboarding ${o.done} of ${o.total} tasks`} sx={{ flex: 1, height: 6, borderRadius: 3, bgcolor: "#f0ebe2", "& .MuiLinearProgress-bar": { bgcolor: brand.red, borderRadius: 3 } }} />
                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                      {o.done}/{o.total}
                    </Typography>
                  </Stack>
                </Box>
              ))}
            </Stack>
          )}
        </Panel>
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "repeat(2, minmax(0, 1fr))" } }}>
        <Panel title="Out of office today" subtitle="Approved leave covering today" source={src("live")}>
          {data.outToday.length === 0 ? (
            <EmptyLine text="Everyone is in today." />
          ) : (
            <Stack divider={<Divider flexItem />}>
              {data.outToday.map((p) => (
                <Stack key={p.name} direction="row" spacing={1.5} sx={{ py: 1.1, alignItems: "center" }}>
                  <Initials name={p.name} />
                  <Typography variant="body2" sx={{ flex: 1, fontWeight: 600 }}>
                    {p.name}
                  </Typography>
                  <Chip size="small" label={p.type} />
                  <Typography variant="caption" color="text.secondary" sx={{ minWidth: 78, textAlign: "right" }}>
                    until {p.until}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          )}
        </Panel>
        <Panel
          title="Recent activity"
          subtitle="From the audit trail"
          source={src("live")}
          action={
            <LinkButton href="/modules/audit" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              Audit trail
            </LinkButton>
          }
        >
          {data.activity.length === 0 ? (
            <EmptyLine text="No activity recorded yet." />
          ) : (
            <Stack divider={<Divider flexItem />}>
              {data.activity.map((a, i) => (
                <Stack key={i} direction="row" sx={{ py: 1.1, justifyContent: "space-between", gap: 2 }}>
                  <Typography variant="body2">{a.text}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                    {a.when}
                  </Typography>
                </Stack>
              ))}
            </Stack>
          )}
        </Panel>
      </Box>
    </Stack>
  );
}
