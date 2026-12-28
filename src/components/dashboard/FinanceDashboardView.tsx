"use client";

import type { ReactNode } from "react";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ArrowForward from "@mui/icons-material/ArrowForward";
import BadgeOutlined from "@mui/icons-material/BadgeOutlined";
import EventBusyOutlined from "@mui/icons-material/EventBusyOutlined";
import HowToRegOutlined from "@mui/icons-material/HowToRegOutlined";
import PaymentsOutlined from "@mui/icons-material/PaymentsOutlined";
import PeopleOutlined from "@mui/icons-material/PeopleOutlined";
import ReceiptLongOutlined from "@mui/icons-material/ReceiptLongOutlined";
import { LinkButton } from "@/components/LinkButton";
import { DividedStack } from "@/components/dashboard/DividedStack";
import { brand } from "@/brand";
import { opensModule } from "@/modules/registry";
import type { FinanceHomeData } from "@/modules/dashboard/queries";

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

function Initials({ name }: { name: string }) {
  const letters = name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return <Avatar sx={{ width: 34, height: 34, fontSize: 13, fontWeight: 700, bgcolor: brand.goldSoft, color: brand.black }}>{letters}</Avatar>;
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
          <Typography component="p" sx={{ fontFamily: "var(--font-heading), Georgia, serif", fontSize: 34, fontWeight: 700, lineHeight: 1.15, mt: 0.5 }}>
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

export default function FinanceDashboardView({ data, openModules }: { data: FinanceHomeData; openModules?: readonly string[] }) {
  const canApprovals = opensModule(openModules, "approvals");
  const canDirectory = opensModule(openModules, "directory");
  const canOnboarding = opensModule(openModules, "onboarding");
  const canAnnouncements = opensModule(openModules, "announcements");
  const canHolidays = opensModule(openModules, "holidays");

  return (
    <Stack spacing={3}>
      <Stack direction={{ xs: "column", md: "row" }} sx={{ justifyContent: "space-between", alignItems: { md: "flex-end" }, gap: 2 }}>
        <Box>
          <Typography variant="h4" component="h1">
            {data.greeting}, {data.firstName}
          </Typography>
          <Typography color="text.secondary" sx={{ mt: 0.5 }}>
            {data.dateLabel}. Finance view for people inputs that feed payroll.
          </Typography>
        </Box>
        <Chip variant="outlined" label="Payroll & claims: Phase 2" sx={{ bgcolor: "background.paper", alignSelf: { xs: "flex-start", md: "auto" } }} />
      </Stack>

      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1 }}>
        {canApprovals && (
        <LinkButton href="/modules/approvals" variant="contained" size="small" startIcon={<HowToRegOutlined />}>
          Approvals
        </LinkButton>
        )}
        {canDirectory && (
        <LinkButton href="/modules/directory" variant="outlined" color="secondary" size="small" startIcon={<PeopleOutlined />}>
          Directory
        </LinkButton>
        )}
        {canOnboarding && (
        <LinkButton href="/modules/onboarding" variant="outlined" color="secondary" size="small" startIcon={<BadgeOutlined />}>
          Onboarding tasks
        </LinkButton>
        )}
      </Stack>

      <Card sx={{ p: { xs: 2, sm: 2.5 }, bgcolor: (theme) => (theme.palette.mode === "dark" ? "rgba(227,210,173,0.08)" : "#fff8f0"), border: "1px solid", borderColor: (theme) => (theme.palette.mode === "dark" ? "divider" : brand.gold) }}>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: { sm: "center" } }}>
          <Avatar variant="rounded" sx={{ bgcolor: brand.goldSoft, color: brand.black, width: 44, height: 44, borderRadius: 2.5 }}>
            <PaymentsOutlined />
          </Avatar>
          <Box sx={{ flex: 1 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Expense claims and payroll are next
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Phase 2 will add claim review, payroll inputs from attendance and leave, and salary slips. Until then use Approvals and Onboarding for finance-owned work.
            </Typography>
          </Box>
          <Chip icon={<ReceiptLongOutlined />} label="Coming in Phase 2" variant="outlined" />
        </Stack>
      </Card>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(4, minmax(0, 1fr))" } }}>
        <KpiCard label="Active employees" value={String(data.headcount)} note="Headcount for payroll planning" icon={<BadgeOutlined />} tone="dark" />
        <KpiCard label="On leave today" value={String(data.onLeaveToday)} note="Approved leave covering today" icon={<EventBusyOutlined />} tone="gold" />
        <KpiCard label="Waiting for you" value={String(data.pendingApprovals)} note="Approvals in your queue" icon={<HowToRegOutlined />} tone={data.pendingApprovals ? "red" : "green"} />
        <KpiCard label="Finance onboarding" value={String(data.onboardingFinanceTasks)} note="Statutory tasks still open" icon={<PaymentsOutlined />} tone={data.onboardingFinanceTasks ? "gold" : "green"} />
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", lg: "minmax(0, 7fr) minmax(0, 5fr)" } }}>
        <Panel
          title="Waiting for approval"
          subtitle={`${data.pendingApprovals} request${data.pendingApprovals === 1 ? "" : "s"} need a decision`}
          action={
            canApprovals ? (
            <LinkButton href="/modules/approvals" size="small" color="secondary" endIcon={<ArrowForward fontSize="small" />}>
              View all
            </LinkButton>
            ) : undefined
          }
        >
          {data.approvals.length === 0 ? (
            <EmptyLine text="Nothing is waiting for Finance right now." />
          ) : (
            <DividedStack sx={{ mx: -0.5 }}>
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
            </DividedStack>
          )}
        </Panel>

        <Panel title="Recent activity" subtitle="Your latest portal activity">
          {data.activity.length === 0 ? (
            <EmptyLine text="No activity recorded yet." />
          ) : (
            <DividedStack>
              {data.activity.map((a, i) => (
                <Stack key={i} direction="row" sx={{ py: 1.1, justifyContent: "space-between", gap: 2 }}>
                  <Typography variant="body2">{a.text}</Typography>
                  <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                    {a.when}
                  </Typography>
                </Stack>
              ))}
            </DividedStack>
          )}
        </Panel>
      </Box>

      <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(2, minmax(0, 1fr))" } }}>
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
    </Stack>
  );
}
