"use client";

import type { ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ArrowForward from "@mui/icons-material/ArrowForward";
import CelebrationOutlined from "@mui/icons-material/CelebrationOutlined";
import EventAvailableOutlined from "@mui/icons-material/EventAvailableOutlined";
import HomeWorkOutlined from "@mui/icons-material/HomeWorkOutlined";
import PolicyOutlined from "@mui/icons-material/PolicyOutlined";
import AttendanceTodayCard from "@/components/attendance/AttendanceTodayCard";
import { LinkButton } from "@/components/LinkButton";
import { DividedStack } from "@/components/dashboard/DividedStack";
import { brand } from "@/brand";
import { opensModule } from "@/modules/registry";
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

export default function StaffDashboardView({ data, openModules }: { data: StaffHomeData; openModules?: readonly string[] }) {
  const canLeave = opensModule(openModules, "leave");
  const canWfh = opensModule(openModules, "wfh");
  const canHolidays = opensModule(openModules, "holidays");
  const canPolicies = opensModule(openModules, "policies");
  const canAttendance = opensModule(openModules, "attendance");
  const canAnnouncements = opensModule(openModules, "announcements");
  const canDecide = canLeave || canWfh || opensModule(openModules, "regularisation");

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: "column", md: "row" }} sx={{ justifyContent: "space-between", alignItems: { md: "flex-end" }, gap: 2 }}>
        <Box>
          <Typography variant="h4" component="h1">
            {data.greeting}, {data.firstName}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            {data.dateLabel}. {canAttendance ? "Check in below, then manage leave and requests from here." : "Your assigned modules are in the menu."}
          </Typography>
        </Box>
        <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
          {canLeave && (
            <LinkButton href="/modules/leave" variant="outlined" color="secondary" size="small" startIcon={<EventAvailableOutlined />}>
              Apply for leave
            </LinkButton>
          )}
          {canWfh && (
            <LinkButton href="/modules/wfh" variant="outlined" color="secondary" size="small" startIcon={<HomeWorkOutlined />}>
              Work from home
            </LinkButton>
          )}
          {canHolidays && (
            <LinkButton href="/modules/holidays" variant="outlined" color="secondary" size="small" startIcon={<CelebrationOutlined />}>
              Holiday calendar
            </LinkButton>
          )}
        </Stack>
      </Stack>

      {canAttendance &&
        (data.punchBoard ? (
          <AttendanceTodayCard board={data.punchBoard} variant="compact" employeeLabel={data.employeeLabel} />
        ) : (
          <Alert severity="warning">
            Your login is not linked to an employee record, so you cannot punch yet. Ask HR to link your profile in Employee master.
          </Alert>
        ))}

      {(canLeave || canPolicies) && (
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" } }}>
        {canLeave && (
        <KpiCard
          label="Leave available"
          value={data.leaveAvailable}
          note={data.leaveBalances.length ? data.leaveBalances.map((b) => `${b.code} ${b.available}`).join(" · ") : "Open Leave management"}
          icon={<EventAvailableOutlined />}
          tone="gold"
        />
        )}
        {canPolicies && (
        <KpiCard
          label="Policies to ack"
          value={String(data.policiesPending)}
          note={data.policiesPending ? "Please read and acknowledge" : "You are up to date"}
          icon={<PolicyOutlined />}
          tone={data.policiesPending ? "red" : "green"}
        />
        )}
      </Box>
      )}

      {(canLeave || canDecide) && (
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 7fr) minmax(0, 5fr)" } }}>
        {canLeave && (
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
                <Box key={b.code} sx={{ p: 1.5, borderRadius: 2, bgcolor: (theme) => (theme.palette.mode === "dark" ? "rgba(255,255,255,0.04)" : brand.paper), border: "1px solid", borderColor: "divider" }}>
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
        )}

        {canDecide && (
        <Panel
          title="Waiting on you"
          subtitle={data.approvalsWaiting ? `${data.approvalsWaiting} request${data.approvalsWaiting === 1 ? "" : "s"}` : "Nothing waiting"}
        >
          {data.pendingDecisions.length === 0 ? (
            <EmptyLine text="Nothing needs your decision right now." />
          ) : (
            <DividedStack>
              {data.pendingDecisions.map((item) => (
                <Box key={item.id} sx={{ py: 1 }}>
                  <LinkButton href={item.href} size="small" sx={{ px: 0, justifyContent: "flex-start" }}>
                    {item.title}
                  </LinkButton>
                  <Typography variant="body2" color="text.secondary">
                    {item.summary}
                  </Typography>
                </Box>
              ))}
            </DividedStack>
          )}
        </Panel>
        )}
      </Box>
      )}

      {(canLeave || canPolicies || canHolidays) && (
      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))" } }}>
        {canLeave && (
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
            <DividedStack>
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
            </DividedStack>
          )}
        </Panel>
        )}

        {canPolicies && (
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
            <DividedStack>
              {data.policies.map((p) => (
                <Stack key={p.name} direction="row" sx={{ py: 1.1, justifyContent: "space-between", gap: 1 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>
                    {p.name}
                  </Typography>
                  <Chip size="small" label={p.version} variant="outlined" />
                </Stack>
              ))}
            </DividedStack>
          )}
        </Panel>
        )}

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
            <EmptyLine text="No upcoming holidays listed." />
          ) : (
            <DividedStack>
              {data.holidays.map((h) => (
                <Stack key={h.date + h.name} direction="row" spacing={1.5} sx={{ py: 1.1, alignItems: "center" }}>
                  <Box sx={{ width: 46, textAlign: "center", bgcolor: (theme) => (theme.palette.mode === "dark" ? "rgba(211,26,34,0.2)" : "#fbe6e7"), color: (theme) => (theme.palette.mode === "dark" ? "#ff8a8a" : brand.redDark), borderRadius: 2, py: 0.5, flexShrink: 0 }}>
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
            </DividedStack>
          )}
        </Panel>
        )}
      </Box>
      )}

      {canAnnouncements && (
      <Panel title="Announcements">
        {data.announcements.length === 0 ? (
          <EmptyLine text="No announcements yet." />
        ) : (
          <DividedStack>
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
          </DividedStack>
        )}
      </Panel>
      )}
    </Stack>
  );
}
