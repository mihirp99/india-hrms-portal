"use client";

import AttendanceTodayCard from "@/components/attendance/AttendanceTodayCard";
import type { AttendanceBoardView } from "@/components/attendance/types";

export type TodayBoard = AttendanceBoardView;

/** @deprecated Prefer AttendanceTodayCard directly; kept for existing imports. */
export default function PunchPanel({ board, employeeLabel }: { board: TodayBoard; employeeLabel?: string | null }) {
  return <AttendanceTodayCard board={board} variant="full" employeeLabel={employeeLabel} />;
}
