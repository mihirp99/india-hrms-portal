import type { Metadata } from "next";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { LinkButton } from "@/components/LinkButton";
import { requireModule } from "@/lib/auth/dal";
import { listHolidaysForYear } from "@/modules/holidays/queries";
import { currentYearIST, parseYear } from "@/modules/holidays/schema";
import HolidayManager from "./HolidayManager";

export const metadata: Metadata = { title: "Holiday calendar" };

export default async function HolidaysPage({ searchParams }: PageProps<"/modules/holidays">) {
  const user = await requireModule("holidays");
  const params = await searchParams;
  const thisYear = currentYearIST();
  const year = parseYear(Array.isArray(params.year) ? params.year[0] : params.year, thisYear);
  const holidays = await listHolidaysForYear(year);
  const canEdit = user.role === "ADMIN" || user.role === "SUPER_ADMIN" || user.role === "HR";

  return (
    <Stack spacing={3}>
      <Box>
        <Typography variant="h4" component="h1">
          Holiday calendar
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5, maxWidth: 700 }}>
          Company holidays for the year. Leave management skips them when it counts leave days. {canEdit ? "You can add, edit and delete holidays." : "HR keeps this list up to date."}
        </Typography>
      </Box>
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", gap: 1 }}>
        <LinkButton href={`/modules/holidays?year=${year - 1}`} variant="outlined" color="secondary" size="small">
          &larr; {year - 1}
        </LinkButton>
        <Typography component="h2" variant="h6" sx={{ px: 1 }}>
          {year}
        </Typography>
        <LinkButton href={`/modules/holidays?year=${year + 1}`} variant="outlined" color="secondary" size="small">
          {year + 1} &rarr;
        </LinkButton>
        {year !== thisYear && (
          <LinkButton href="/modules/holidays" variant="text" color="secondary" size="small">
            This year
          </LinkButton>
        )}
      </Stack>
      <HolidayManager year={year} holidays={holidays} canEdit={canEdit} />
    </Stack>
  );
}
