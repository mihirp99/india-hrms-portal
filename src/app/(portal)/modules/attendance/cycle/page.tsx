import { notFound } from "next/navigation";
import { requireModule } from "@/lib/auth/dal";

/** Cycle settlement is unused: attendance is fixed hours only. Signed-out visitors still reach login first. */
export default async function AttendanceCyclePage() {
  await requireModule("attendance");
  notFound();
}
