import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AdminDashboardView, { type DashboardData } from "@/components/dashboard/AdminDashboardView";
import { requireRole } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Dashboard mock-up" };

const SAMPLE: DashboardData = {
  firstName: "Mihir",
  greeting: "Good afternoon",
  dateLabel: "Thursday, 17 December 2026",
  cycleLabel: "25 Nov - 24 Dec",
  kpis: [
    { label: "Total employees", value: "48", note: "3 joined this month", tone: "dark" },
    { label: "Present today", value: "39", note: "81% checked in", percent: 81, tone: "green" },
    { label: "On leave today", value: "5", note: "10% of the team", percent: 10, tone: "gold" },
    { label: "Not checked in", value: "4", note: "Managers are notified at 11:00", percent: 8, tone: "red" },
  ],
  hours: { labels: ["Wed 9", "Thu 10", "Fri 11", "Mon 14", "Tue 15", "Wed 16", "Thu 17"], values: [8.1, 8.4, 7.4, 8.2, 8.6, 7.9, 8.3] },
  today: {
    total: 48,
    presentPercent: "81%",
    segments: [
      { label: "Present", value: 35, color: "#2e7d32" },
      { label: "Work from home", value: 4, color: "#7c8aa5" },
      { label: "On leave", value: 5, color: "#d9a441" },
      { label: "Not checked in", value: 4, color: "#d31a22" },
    ],
  },
  leaveByMonth: { labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"], values: [14, 9, 11, 16, 12, 8, 18, 10, 13, 15, 12, 7], currentIndex: 11, year: 2026 },
  approvals: [
    { id: "1", name: "Priya Nair", type: "Annual Leave", dates: "22 - 24 Dec", step: "Manager" },
    { id: "2", name: "Rohan Deshmukh", type: "Casual Leave", dates: "18 Dec (half day)", step: "HR" },
    { id: "3", name: "Anita Kulkarni", type: "Marriage Leave", dates: "11 - 13 Jan", step: "HR" },
    { id: "4", name: "Sameer Joshi", type: "Annual Leave", dates: "28 - 31 Dec", step: "Manager" },
  ],
  approvalsTotal: 7,
  announcements: [
    { title: "Year-end office timings", date: "16 Dec", text: "Offices close at 4:00 PM on 24 December. Please plan hand-overs." },
    { title: "Plan your 2027 annual leave", date: "12 Dec", text: "Share your tentative Annual Leave plan with your reporting manager by 15 January." },
    { title: "Pune office Wi-Fi maintenance", date: "9 Dec", text: "Saturday, 2 AM to 4 AM. No action needed." },
  ],
  holidays: [
    { name: "Christmas", date: "25 Dec", day: "Friday" },
    { name: "New Year's Day", date: "01 Jan", day: "Friday", optional: true },
    { name: "Republic Day", date: "26 Jan", day: "Tuesday" },
    { name: "Holi", date: "04 Mar", day: "Thursday" },
  ],
  onboarding: [
    { name: "Neha Patil", role: "Application Engineer, Pune", joining: "21 Dec", done: 7, total: 10 },
    { name: "Karan Mehta", role: "Support Engineer, Bengaluru", joining: "04 Jan", done: 3, total: 10 },
  ],
  outToday: [
    { name: "Vikram Rao", type: "Annual Leave", until: "19 Dec" },
    { name: "Sneha Iyer", type: "Casual Leave", until: "17 Dec" },
    { name: "Arjun Bhat", type: "Paternity Leave", until: "19 Dec" },
    { name: "Divya Menon", type: "Annual Leave", until: "23 Dec" },
    { name: "Imran Shaikh", type: "Bereavement", until: "18 Dec" },
  ],
  activity: [
    { text: "Priya Nair applied for Annual Leave", when: "10 min ago" },
    { text: "HR added holiday: Republic Day", when: "2 h ago" },
    { text: "Neha Patil's onboarding checklist created", when: "Yesterday" },
    { text: "User hr@solidcam.com signed in", when: "Yesterday" },
    { text: "Leave policy types loaded", when: "16 Dec" },
  ],
  punchBoard: null,
  employeeLabel: null,
};

export default async function DashboardMockupPage() {
  if (process.env.NODE_ENV === "production") notFound();
  await requireRole("ADMIN", "SUPER_ADMIN");
  return <AdminDashboardView data={SAMPLE} showSources />;
}
