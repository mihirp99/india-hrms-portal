import type { Metadata } from "next";
import Link from "next/link";
import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { getHolidays } from "@/modules/leave/calendar";
import { requireLeaveTeamView } from "@/modules/leave/access";
import { listCalendarEntries, type CalendarEntry } from "@/modules/leave/queries";
import { dayShare, formatIsoDate, isWeeklyOff, formatIsoWeekday, istToday, monthGrid, monthKey, monthRange, parseMonth, shiftMonth, yearOf } from "@/modules/leave/rules";
import LeaveTabs from "../LeaveTabs";

export const metadata: Metadata = { title: "Team calendar - Leave" };

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function EntryChip({ entry, date }: { entry: CalendarEntry; date: string }) {
  const half = dayShare(entry, date) < 1;
  const first = entry.employeeName.split(" ")[0];
  const initial = entry.employeeName.split(" ").slice(1).join(" ").charAt(0);
  return (
    <Link href={`/modules/leave/${entry.id}`} style={{ textDecoration: "none" }} title={`${entry.employeeName}: ${entry.typeName}${half ? " (half day)" : ""}, ${entry.status === "PENDING" ? "waiting for approval" : "approved"}`}>
      <Chip
        size="small"
        color={entry.status === "APPROVED" ? "success" : "warning"}
        variant={entry.status === "APPROVED" ? "filled" : "outlined"}
        label={`${first}${initial ? ` ${initial}.` : ""} · ${entry.typeCode}${half ? " ½" : ""}`}
        sx={{ maxWidth: "100%", height: 22, fontSize: 11, "& .MuiChip-label": { px: 0.75 } }}
      />
    </Link>
  );
}

export default async function TeamCalendarPage({ searchParams }: PageProps<"/modules/leave/calendar">) {
  const { managerId } = await requireLeaveTeamView();
  const params = await searchParams;
  const today = istToday();
  const monthParam = Array.isArray(params.month) ? params.month[0] : params.month;
  const parsed = parseMonth(monthParam) ?? { year: yearOf(today), month: Number(today.slice(5, 7)) };
  const { year, month } = parsed;
  const { first, last } = monthRange(year, month);
  const weeks = monthGrid(year, month);
  const gridFirst = weeks[0][0].date;
  const gridLast = weeks[weeks.length - 1][6].date;
  const [entries, holidays] = await Promise.all([listCalendarEntries(gridFirst, gridLast, managerId), getHolidays(gridFirst, gridLast)]);
  const holidayByDate = new Map(holidays.map((h) => [h.date, h]));
  const onDay = (date: string) => entries.filter((e) => dayShare(e, date) > 0);
  const prev = shiftMonth(year, month, -1);
  const next = shiftMonth(year, month, 1);
  const monthDays = weeks.flat().filter((c) => c.inMonth);
  const busyDays = monthDays.filter((c) => onDay(c.date).length > 0 || holidayByDate.has(c.date));
  const thisMonth = monthKey(yearOf(today), Number(today.slice(5, 7)));

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Leave
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
          {managerId ? "Who in your team is away" : "Who is away"}, month by month. Green is approved leave, outlined orange is waiting for approval, blue days are company holidays and grey days are weekly offs.
        </Typography>
      </Box>
      <LeaveTabs showManage={managerId === null} showTeam />

      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        <LinkButton href={`/modules/leave/calendar?month=${monthKey(prev.year, prev.month)}`} variant="outlined" color="secondary" size="small">
          &larr; {MONTHS[prev.month - 1].slice(0, 3)}
        </LinkButton>
        <Typography component="h2" variant="h6" sx={{ px: 1, minWidth: 160, textAlign: "center" }}>
          {MONTHS[month - 1]} {year}
        </Typography>
        <LinkButton href={`/modules/leave/calendar?month=${monthKey(next.year, next.month)}`} variant="outlined" color="secondary" size="small">
          {MONTHS[next.month - 1].slice(0, 3)} &rarr;
        </LinkButton>
        {monthKey(year, month) !== thisMonth && (
          <LinkButton href="/modules/leave/calendar" variant="text" color="secondary" size="small">
            This month
          </LinkButton>
        )}
      </Stack>

      <Paper variant="outlined" sx={{ display: { xs: "none", md: "block" }, overflow: "hidden" }} aria-label={`Leave calendar for ${MONTHS[month - 1]} ${year}`}>
        <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", bgcolor: "#faf7f1", borderBottom: 1, borderColor: "divider" }}>
          {WEEKDAYS.map((d) => (
            <Typography key={d} variant="caption" sx={{ p: 1, fontWeight: 700, textAlign: "center" }}>
              {d}
            </Typography>
          ))}
        </Box>
        {weeks.map((week) => (
          <Box key={week[0].date} sx={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", borderBottom: 1, borderColor: "divider", "&:last-of-type": { borderBottom: 0 } }}>
            {week.map((cell) => {
              const holiday = holidayByDate.get(cell.date);
              const people = onDay(cell.date);
              const weekend = isWeeklyOff(cell.date);
              return (
                <Box
                  key={cell.date}
                  sx={{
                    minHeight: 96,
                    p: 0.75,
                    borderRight: 1,
                    borderColor: "divider",
                    "&:last-of-type": { borderRight: 0 },
                    bgcolor: holiday && !holiday.isOptional ? "#e8f1fb" : weekend ? "#f3f3f3" : "background.paper",
                    opacity: cell.inMonth ? 1 : 0.45,
                    outline: cell.date === today ? "2px solid" : "none",
                    outlineColor: "primary.main",
                    outlineOffset: -2,
                  }}
                >
                  <Typography variant="caption" sx={{ fontWeight: cell.date === today ? 800 : 600, color: cell.date === today ? "primary.main" : "text.secondary" }}>
                    {Number(cell.date.slice(8))}
                  </Typography>
                  {holiday && (
                    <Typography variant="caption" component="div" sx={{ color: "#1d4f8c", fontWeight: 600, lineHeight: 1.2, mb: 0.5, overflowWrap: "anywhere" }}>
                      {holiday.name}
                      {holiday.isOptional ? " (optional)" : ""}
                    </Typography>
                  )}
                  <Stack spacing={0.4}>
                    {people.slice(0, 3).map((e) => (
                      <EntryChip key={e.id} entry={e} date={cell.date} />
                    ))}
                    {people.length > 3 && (
                      <Typography variant="caption" color="text.secondary">
                        +{people.length - 3} more
                      </Typography>
                    )}
                  </Stack>
                </Box>
              );
            })}
          </Box>
        ))}
      </Paper>

      <Box sx={{ display: { xs: "block", md: "none" } }}>
        {busyDays.length === 0 ? (
          <Paper variant="outlined" sx={{ py: 5, px: 2, textAlign: "center" }}>
            <Typography sx={{ fontWeight: 600 }}>Nobody is on leave in {MONTHS[month - 1]} {year}.</Typography>
            <Typography variant="body2" color="text.secondary">
              Approved and pending leave and company holidays appear here.
            </Typography>
          </Paper>
        ) : (
          <Stack component="ul" spacing={1} sx={{ listStyle: "none", p: 0, m: 0 }} aria-label={`Days with leave or holidays in ${MONTHS[month - 1]} ${year}`}>
            {busyDays.map((cell) => {
              const holiday = holidayByDate.get(cell.date);
              return (
                <Paper component="li" key={cell.date} variant="outlined" sx={{ p: 1.5, bgcolor: holiday && !holiday.isOptional ? "#e8f1fb" : undefined }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {formatIsoWeekday(cell.date)}
                  </Typography>
                  {holiday && (
                    <Typography variant="body2" sx={{ color: "#1d4f8c" }}>
                      {holiday.name}
                      {holiday.isOptional ? " (optional holiday)" : " (holiday)"}
                    </Typography>
                  )}
                  <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75, mt: 0.75 }}>
                    {onDay(cell.date).map((e) => (
                      <EntryChip key={e.id} entry={e} date={cell.date} />
                    ))}
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        )}
      </Box>

      <Typography variant="caption" color="text.secondary">
        Showing {formatIsoDate(first)} to {formatIsoDate(last)}. Weekly offs are every Sunday and the 2nd and 4th Saturday (shaded); the 1st, 3rd and 5th Saturdays are working days. Holidays come from the <Link href="/modules/holidays">holiday calendar</Link>.
      </Typography>
    </Stack>
  );
}
