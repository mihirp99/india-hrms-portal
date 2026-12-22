import { NextResponse } from "next/server";
import { withModule } from "@/lib/auth/api";
import { istToday } from "@/modules/employees/schema";
import { listUpcomingHolidays } from "@/modules/holidays/queries";

/** Upcoming company holidays for the header calendar. Every signed-in role may read them. */
export const GET = withModule("holidays", async () => {
  const items = await listUpcomingHolidays(istToday(), 8);
  return NextResponse.json({ items }, { headers: { "Cache-Control": "no-store" } });
});
