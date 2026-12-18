import type { PunchKind } from "@/modules/attendance/rules";

/** Shared shape for today's attendance board (dashboard + attendance page). */
export interface AttendanceBoardView {
  today: string;
  businessHoursLabel: string;
  profile: { scheduleKind: string; scheduleLabel: string; expectedMinutesPerDay: number };
  status: string;
  statusLabel: string;
  workedMinutes: number;
  workedLabel: string;
  breakMinutes: number;
  breakLabel: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  onBreak: boolean;
  checkedIn: boolean;
  holidayName: string | null;
  punches: { id: string; kind: PunchKind; kindLabel: string; at: string; note: string | null }[];
}
