"use server";

import { revalidatePath } from "next/cache";
import { requireModule } from "@/lib/auth/dal";
import { punchForEmployee, punchSelf, saveProfile, settleCycle, type AttendanceResult } from "./service";

const PAGE = "/modules/attendance";

function revalidateAttendance() {
  revalidatePath(PAGE);
  revalidatePath(`${PAGE}/history`);
  revalidatePath(`${PAGE}/team`);
  revalidatePath(`${PAGE}/cycle`);
  revalidatePath("/modules/leave", "layout");
  revalidatePath("/staff");
  revalidatePath("/admin");
  revalidatePath("/hr");
  revalidatePath("/finance");
}

export type AttendanceActionResult = AttendanceResult;

export async function punchSelfAction(input: unknown): Promise<AttendanceActionResult> {
  const user = await requireModule("attendance");
  const result = await punchSelf(user, input);
  if (result.ok) revalidateAttendance();
  return result;
}

export async function punchForEmployeeAction(input: unknown): Promise<AttendanceActionResult> {
  const user = await requireModule("attendance");
  const result = await punchForEmployee(user, input);
  if (result.ok) revalidateAttendance();
  return result;
}

export async function saveAttendanceProfileAction(input: unknown): Promise<AttendanceActionResult> {
  const user = await requireModule("attendance");
  const result = await saveProfile(user, input);
  if (result.ok) revalidateAttendance();
  return result;
}

export async function settleCycleAction(input: unknown): Promise<AttendanceActionResult> {
  const user = await requireModule("attendance");
  const result = await settleCycle(user, input);
  if (result.ok) revalidateAttendance();
  return result;
}
