import type { ReactNode } from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AccessTimeOutlined from "@mui/icons-material/AccessTimeOutlined";
import ArrowForward from "@mui/icons-material/ArrowForward";
import CelebrationOutlined from "@mui/icons-material/CelebrationOutlined";
import EventAvailableOutlined from "@mui/icons-material/EventAvailableOutlined";
import HomeWorkOutlined from "@mui/icons-material/HomeWorkOutlined";
import PolicyOutlined from "@mui/icons-material/PolicyOutlined";
import ScheduleOutlined from "@mui/icons-material/ScheduleOutlined";
import { LinkButton } from "@/components/LinkButton";
import { brand } from "@/brand";
import type { StaffHomeData } from "@/modules/dashboard/queries";

function Panel({ title, subtitle, action, children }: { title: string; subtitle?: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card sx={{ p: { xs: 2, sm: 2.5 }, display: "flex", flexDirection: "column" }}>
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
        {action}
      </Stack>
      {children}
    </Card>
  );
}

function EmptyLine({ text }: { text: string }) {
  return (
    <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: "center" }}>
      {text}
    </Typography>
  );
}

function KpiCard({ label, value, note, icon, tone }: { label: string; value: string; note: string; icon: ReactNode; tone: "red" | "green" | "gold" | "dark" }) {
  const tones = {
    red: { fg: brand.red, bg: "#fbe6e7" },
    green: { fg: "#2e7d32", bg: "#e4f2e5" },
    gold: { fg: "#a8741a", bg: brand.goldSoft },
    dark: { fg: brand.black, bg: "#ecebe8" },
  } as const;
  const t = tones[tone];
  return (
    <Card sx={{ p: 2.25 }}>
      <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "flex-start" }}>
        <Box>
          <Typography variant="overline" color="text.secondary" sx={{ letterSpacing: 0.8, lineHeight: 1.4 }}>
            {label}
          </Typography>
          <Typography component="p" sx={{ fontFamily: "var(--font-heading), Georgia, serif", fontSize: 28, fontWeight: 700, lineHeight: 1.15, mt: 0.5 }}>
            {value}
          </Typography>
        </Box>
        <Avatar variant="rounded" sx={{ bgcolor: t.bg, color: t.fg, width: 40, height: 40, borderRadius: 2.5 }}>
          {icon}
        </Avatar>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
        {note}
      </Typography>
    </Card>
  );
}

export default function StaffDashboardView({ data }: { data: StaffHomeData }) {
  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: "column", md: "row" }} sx={{ justifyContent: "space-between", alignItems: { md: "flex-end" }, gap: 2 }}>
        <Box>
          <Typography variant="h4" component="h1">
            {data.greeting}, {data.firstName}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            {data.dateLabel}. Your attendance, leave and requests for today.
          </Typography>
        </Box>
        <Chip
          variant="outlined"
          label={data.linked ? (data.checkedIn ? "Checked in" : "Not checked in") : "Employee record not linked"}
          color={data.linked && data.checkedIn ? "success" : "default"}
          sx={{ bgcolor: "#fff", alignSelf: { xs: "flex-start", md: "auto" } }}
        />
      </Stack>

      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        <LinkButton href="/modules/attendance" variant="contained" size="small" startIcon={<AccessTimeOutlined />}>
          Attendance
        </LinkButton>
        <LinkButton href="/modules/leave" variant="outlined" color="secondary" size="small" startIcon={<EventAvailableOutlined />}>
          Apply for leave
        </LinkButton>
        <LinkButton href="/modules/wfh" variant="outlined" color="secondary" size="small" startIcon={<HomeWorkOutlined />}>
          Work from home
        </LinkButton>
        <LinkButton href="/modules/holidays" variant="outlined" color="secondary" size="small" startIcon={<CelebrationOutlined />}>
          Holiday calendar
        </LinkButton>
      </Stack>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}>
        <KpiCard label="Today" value={data.todayStatus} note={data.checkInAt ? `In at ${data.checkInAt}` : data.linked ? "Punch from Attendance" : "Ask HR to link your profile"} icon={<ScheduleOutlined />} tone={data.checkedIn ? "green" : "dark"} />
        <KpiCard label="Hours today" value={data.todayWorked} note={data.linked ? "Worked so far" : "Unavailable until linked"} icon={<AccessTimeOutlined />} tone="dark" />
        <KpiCard label="Leave available" value={data.leaveAvailable} note={data.leaveBalances.length ? data.leaveBalances.map((b) => `${b.code} ${b.available}`).join(" · ") : "Open Leave management"} icon={<EventAvailableOutlined />} tone="gold" />
        <KpiCard label="Policies to ack" value={String(data.policiesPending)} note={data.policiesPending ? "Please read and acknowledge" : "You are up to date"} icon={<PolicyOutlined />} tone={data.policiesPending ? "red" : "green"} />
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 7fr) minmax(0, 5fr)" } }}>
        <Panel
          title="My leave balances"
          subtitle="Available days this year"
          action={
            <LinkButton href="/modules/leave" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              Leave
            </LinkButton>
          }
        >
          {!data.linked ? (
            <EmptyLine text="Link your employee record to see leave balances." />
          ) : data.leaveBalances.length === 0 ? (
            <EmptyLine text="No leave types are set up yet." />
          ) : (
            <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: { xs: "repeat(2, minmax(0, 1fr))", sm: "repeat(4, minmax(0, 1fr))" } }}>
              {data.leaveBalances.map((b) => (
                <Box key={b.code} sx={{ p: 1.5, borderRadius: 2, bgcolor: brand.paper, border: "1px solid", borderColor: "divider" }}>
                  <Typography variant="caption" color="text.secondary">
                    {b.name}
                  </Typography>
                  <Typography sx={{ fontFamily: "var(--font-heading), Georgia, serif", fontSize: 26, fontWeight: 700, lineHeight: 1.2 }}>
                    {b.available}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {b.code}
                  </Typography>
                </Box>
              ))}
            </Box>
          )}
        </Panel>

        <Panel
          title="Waiting on you"
          subtitle={data.approvalsWaiting ? `${data.approvalsWaiting} approval${data.approvalsWaiting === 1 ? "" : "s"}` : "Approvals inbox"}
          action={
            <LinkButton href="/modules/approvals" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              Approvals
            </LinkButton>
          }
        >
          {data.approvalsWaiting === 0 ? (
            <EmptyLine text="Nothing needs your decision right now." />
          ) : (
            <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
              Open Approvals to review {data.approvalsWaiting} pending request{data.approvalsWaiting === 1 ? "" : "s"}.
            </Typography>
          )}
        </Panel>
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))" } }}>
        <Panel
          title="My open requests"
          subtitle="Leave and WFH waiting for approval"
          action={
            <LinkButton href="/modules/leave" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              View
            </LinkButton>
          }
        >
          {data.myPendingRequests.length === 0 ? (
            <EmptyLine text="You have no open requests." />
          ) : (
            <Stack divider={<Divider flexItem />}>
              {data.myPendingRequests.map((r) => (
                <Stack key={r.id} direction="row" spacing={1.5} sx={{ py: 1.1, alignItems: "center" }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                      {r.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary" noWrap sx={{ display: "block" }}>
                      {r.summary}
                    </Typography>
                  </Box>
                  <Chip size="small" label={r.status} variant="outlined" />
                </Stack>
              ))}
            </Stack>
          )}
        </Panel>

        <Panel
          title="Policies to acknowledge"
          action={
            <LinkButton href="/modules/policies" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              Policies
            </LinkButton>
          }
        >
          {data.policies.length === 0 ? (
            <EmptyLine text="No policies waiting for your acknowledgment." />
          ) : (
            <Stack divider={<Divider flexItem />}>
              {data.policies.map((p) => (
                <Stack key={p.name} direction="row" sx={{ py: 1.1, justifyContent: "space-between", gap: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {p.name}
                  </Typography>
                  <Chip size="small" label={p.version} variant="outlined" />
                </Stack>
              ))}
            </Stack>
          )}
        </Panel>

        <Panel
          title="Upcoming holidays"
          action={
            <LinkButton href="/modules/holidays" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              Calendar
            </LinkButton>
          }
        >
          {data.holidays.length === 0 ? (
            <EmptyLine text="No upcoming holidays listed." />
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
      </Box>

      <Panel title="Announcements">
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
    </Stack>
  );
}
