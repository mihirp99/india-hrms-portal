"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type ReactNode } from "react";
import Alert from "@mui/material/Alert";
import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import AccessTimeOutlined from "@mui/icons-material/AccessTimeOutlined";
import CoffeeOutlined from "@mui/icons-material/CoffeeOutlined";
import EventAvailableOutlined from "@mui/icons-material/EventAvailableOutlined";
import LoginOutlined from "@mui/icons-material/LoginOutlined";
import LogoutOutlined from "@mui/icons-material/LogoutOutlined";
import ScheduleOutlined from "@mui/icons-material/ScheduleOutlined";
import { LinkButton } from "@/components/LinkButton";
import { brand } from "@/brand";
import { punchSelfAction } from "@/modules/attendance/actions";
import type { PunchKind } from "@/modules/attendance/rules";
import type { AttendanceBoardView } from "./types";

export type { AttendanceBoardView };

const STATUS_COLOR: Record<string, "default" | "success" | "warning" | "error" | "info"> = {
  OPEN: "info",
  PRESENT: "success",
  HALF_DAY: "warning",
  ABSENT: "error",
  ON_LEAVE: "warning",
  WEEKLY_OFF: "default",
  HOLIDAY: "default",
};

const PUNCH_TONE: Record<string, { bg: string; fg: string }> = {
  CHECK_IN: { bg: "#e4f2e5", fg: "#2e7d32" },
  CHECK_OUT: { bg: "#fbe6e7", fg: brand.redDark },
  BREAK_START: { bg: brand.goldSoft, fg: "#a8741a" },
  BREAK_END: { bg: "#ecebe8", fg: brand.black },
};

function StatPill({ label, value, icon, tone }: { label: string; value: string; icon: ReactNode; tone: "green" | "gold" | "dark" | "red" }) {
  const tones = {
    green: { fg: "#2e7d32", bg: "#e4f2e5" },
    gold: { fg: "#a8741a", bg: brand.goldSoft },
    dark: { fg: brand.black, bg: "#ecebe8" },
    red: { fg: brand.red, bg: "#fbe6e7" },
  } as const;
  const t = tones[tone];
  return (
    <Box sx={{ flex: 1, minWidth: 120, p: 1.75, borderRadius: 2.5, bgcolor: (theme) => (theme.palette.mode === "dark" ? "rgba(255,255,255,0.04)" : "rgba(255,255,255,0.72)"), border: "1px solid", borderColor: "divider" }}>
      <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
        <Avatar variant="rounded" sx={{ width: 36, height: 36, borderRadius: 2, bgcolor: t.bg, color: t.fg }}>
          {icon}
        </Avatar>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", lineHeight: 1.2 }}>
            {label}
          </Typography>
          <Typography sx={{ fontFamily: "var(--font-heading), Georgia, serif", fontWeight: 700, fontSize: 20, lineHeight: 1.15 }} noWrap>
            {value}
          </Typography>
        </Box>
      </Stack>
    </Box>
  );
}

export default function AttendanceTodayCard({
  board,
  variant = "full",
  employeeLabel,
}: {
  board: AttendanceBoardView;
  variant?: "full" | "compact";
  employeeLabel?: string | null;
}) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function punch(kind: PunchKind) {
    setError(null);
    setMessage(null);
    start(async () => {
      const result = await punchSelfAction({ kind });
      if (result.error) setError(result.error);
      else {
        setMessage(result.message ?? "Saved.");
        router.refresh();
      }
    });
  }

  const nonWorking = board.status === "WEEKLY_OFF" || board.status === "HOLIDAY" || board.status === "ON_LEAVE";
  const compact = variant === "compact";

  return (
    <Card
      sx={{
        position: "relative",
        overflow: "hidden",
        p: { xs: 2.25, md: 3 },
        background: (theme) =>
          theme.palette.mode === "dark"
            ? `linear-gradient(145deg, ${theme.palette.background.paper} 0%, #2a1718 55%, #1c1c1c 100%)`
            : `linear-gradient(145deg, #fffdf9 0%, ${brand.goldSoft}55 42%, #fbe6e7 100%)`,
        border: "1px solid",
        borderColor: "divider",
        boxShadow: (theme) => (theme.palette.mode === "dark" ? "none" : "0 10px 28px rgba(29,29,27,0.06)"),
      }}
    >
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          inset: "auto -40px -60px auto",
          width: 220,
          height: 220,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${brand.red}18 0%, transparent 70%)`,
          pointerEvents: "none",
        }}
      />

      <Stack spacing={2.25}>
        <Stack direction={{ xs: "column", md: "row" }} sx={{ justifyContent: "space-between", alignItems: { md: "flex-start" }, gap: 2 }}>
          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", mb: 0.75 }}>
              <Typography variant="overline" sx={{ letterSpacing: 1.1, color: brand.redDark, fontWeight: 700 }}>
                Today&apos;s attendance
              </Typography>
              <Chip size="small" label={board.statusLabel} color={STATUS_COLOR[board.status] ?? "default"} sx={{ height: 22, fontWeight: 600 }} />
              {board.onBreak && <Chip size="small" label="On break" color="warning" variant="outlined" sx={{ height: 22 }} />}
            </Stack>
            <Typography variant={compact ? "h5" : "h4"} component="h2" sx={{ fontFamily: "var(--font-heading), Georgia, serif", fontWeight: 700, lineHeight: 1.15 }}>
              {board.workedLabel}
              <Typography component="span" variant="body1" color="text.secondary" sx={{ ml: 1, fontWeight: 500 }}>
                worked
              </Typography>
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.75 }}>
              {employeeLabel ? `${employeeLabel} · ` : ""}
              {board.businessHoursLabel}
              {board.holidayName ? ` · Holiday: ${board.holidayName}` : ""}
            </Typography>
            {(board.checkInAt || board.checkOutAt) && (
              <Typography variant="body2" sx={{ mt: 0.75, fontWeight: 600 }}>
                {board.checkInAt ? `In ${board.checkInAt}` : "Not checked in"}
                {board.checkOutAt ? ` · Out ${board.checkOutAt}` : board.checkedIn ? " · Still checked in" : ""}
              </Typography>
            )}
          </Box>

          <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 1, alignItems: "center" }}>
            {error && (
              <Alert severity="error" sx={{ width: { xs: "100%", md: "auto" }, py: 0.25 }}>
                {error}
              </Alert>
            )}
            {message && !error && (
              <Alert severity="success" sx={{ width: { xs: "100%", md: "auto" }, py: 0.25 }}>
                {message}
              </Alert>
            )}
            {!board.checkedIn && (
              <Button
                variant="contained"
                size="large"
                disabled={busy || nonWorking}
                startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <LoginOutlined />}
                onClick={() => punch("CHECK_IN")}
                sx={{ minWidth: 148, fontWeight: 700, px: 2.5, boxShadow: "0 8px 18px rgba(211,26,34,0.28)" }}
              >
                Check in
              </Button>
            )}
            {board.checkedIn && !board.onBreak && (
              <>
                <Button variant="outlined" color="secondary" size="large" disabled={busy} startIcon={<CoffeeOutlined />} onClick={() => punch("BREAK_START")}>
                  Start break
                </Button>
                <Button
                  variant="contained"
                  size="large"
                  disabled={busy}
                  startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <LogoutOutlined />}
                  onClick={() => punch("CHECK_OUT")}
                  sx={{ minWidth: 148, fontWeight: 700, px: 2.5, boxShadow: "0 8px 18px rgba(211,26,34,0.28)" }}
                >
                  Check out
                </Button>
              </>
            )}
            {board.onBreak && (
              <Button
                variant="contained"
                size="large"
                disabled={busy}
                startIcon={busy ? <CircularProgress size={16} color="inherit" /> : <CoffeeOutlined />}
                onClick={() => punch("BREAK_END")}
                sx={{ minWidth: 148, fontWeight: 700, px: 2.5 }}
              >
                End break
              </Button>
            )}
            {compact && (
              <LinkButton href="/modules/attendance" size="large" variant="text" color="secondary">
                Details
              </LinkButton>
            )}
          </Stack>
        </Stack>

        {nonWorking && (
          <Alert severity="info" variant="outlined">
            {board.status === "ON_LEAVE"
              ? "You are on approved leave today, so punches are not required."
              : board.status === "HOLIDAY"
                ? `Today is a holiday${board.holidayName ? ` (${board.holidayName})` : ""}.`
                : "Today is a weekly off."}
          </Alert>
        )}

        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.25}>
          <StatPill label="Worked" value={board.workedLabel} icon={<AccessTimeOutlined fontSize="small" />} tone="green" />
          <StatPill label="Break" value={board.breakLabel} icon={<CoffeeOutlined fontSize="small" />} tone="gold" />
          <StatPill label="Schedule" value={board.profile.scheduleLabel} icon={<ScheduleOutlined fontSize="small" />} tone="dark" />
          <StatPill
            label="Expected"
            value={`${Math.round(board.profile.expectedMinutesPerDay / 60)}h`}
            icon={<EventAvailableOutlined fontSize="small" />}
            tone="red"
          />
        </Stack>

        <Box>
          <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", mb: 1 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Today&apos;s punches
            </Typography>
            {!compact && (
              <Typography variant="caption" color="text.secondary">
                Server time · Asia/Kolkata
              </Typography>
            )}
          </Stack>
          {board.punches.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 1.5 }}>
              No punches yet. Check in when you start work.
            </Typography>
          ) : (
            <Stack
              direction="row"
              sx={{
                gap: 1.25,
                overflowX: "auto",
                pb: 0.5,
                mx: -0.5,
                px: 0.5,
              }}
            >
              {board.punches.map((p, i) => {
                const tone = PUNCH_TONE[p.kind] ?? PUNCH_TONE.BREAK_END;
                return (
                  <Box
                    key={p.id}
                    sx={{
                      minWidth: compact ? 148 : 168,
                      p: 1.5,
                      borderRadius: 2.5,
                      bgcolor: "background.paper",
                      border: "1px solid",
                      borderColor: "divider",
                      position: "relative",
                    }}
                  >
                    {!compact && i < board.punches.length - 1 && (
                      <Box
                        aria-hidden
                        sx={{
                          display: { xs: "none", md: "block" },
                          position: "absolute",
                          right: -14,
                          top: "50%",
                          width: 12,
                          height: 2,
                          bgcolor: "divider",
                        }}
                      />
                    )}
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.75 }}>
                      <Avatar sx={{ width: 28, height: 28, bgcolor: tone.bg, color: tone.fg, fontSize: 14 }}>
                        {p.kind === "CHECK_IN" ? <LoginOutlined sx={{ fontSize: 16 }} /> : p.kind === "CHECK_OUT" ? <LogoutOutlined sx={{ fontSize: 16 }} /> : <CoffeeOutlined sx={{ fontSize: 16 }} />}
                      </Avatar>
                      <Typography variant="body2" sx={{ fontWeight: 700 }}>
                        {p.kindLabel}
                      </Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
                      {p.at}
                    </Typography>
                    {p.note && (
                      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 0.5 }}>
                        {p.note}
                      </Typography>
                    )}
                  </Box>
                );
              })}
            </Stack>
          )}
        </Box>

        {compact && (
          <>
            <Divider />
            <Typography variant="caption" color="text.secondary">
              Breaks and history live on the Attendance page. Punches use the server clock in India Standard Time.
            </Typography>
          </>
        )}
      </Stack>
    </Card>
  );
}
