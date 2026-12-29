import { MODULES } from "../src/modules/registry";
import { ROLE_HOME, ROLES, type Role } from "../src/lib/rbac/roles";
import { TEST_PASSWORD, TEST_USERS } from "../src/lib/test-users";

/**
 * Access-control smoke test. Start the app first (`npm run dev` or `npm start`), then:
 *   npm run test:rbac
 * Optional: BASE_URL=http://localhost:3000 npm run test:rbac
 *
 * It signs in as every role and checks that each page and API answers as the module
 * registry says it should (200 for allowed, redirect to /forbidden or 403 for denied).
 */
const BASE = process.env.BASE_URL ?? "http://localhost:3000";

let passed = 0;
const failures: string[] = [];

function check(name: string, ok: boolean, detail = "") {
  if (ok) passed++;
  else failures.push(`${name}${detail ? ` -> ${detail}` : ""}`);
}

async function login(email: string, password: string) {
  const res = await fetch(`${BASE}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const cookie = res.headers.getSetCookie().find((c) => c.startsWith("hrms_session="))?.split(";")[0];
  return { status: res.status, cookie };
}

async function get(path: string, cookie?: string) {
  const res = await fetch(`${BASE}${path}`, { redirect: "manual", headers: cookie ? { cookie } : {} });
  return { status: res.status, location: res.headers.get("location") ?? "" };
}

async function getBody(path: string, cookie?: string) {
  const res = await fetch(`${BASE}${path}`, { redirect: "manual", headers: cookie ? { cookie } : {} });
  return { status: res.status, text: await res.text() };
}

const isRedirectTo = (r: { status: number; location: string }, target: string) =>
  r.status >= 300 && r.status < 400 && new URL(r.location, BASE).pathname === target;

async function main() {
  // ---- not signed in
  check("anonymous /admin redirects to /login", isRedirectTo(await get("/admin"), "/login"));
  check("anonymous /api/me is 401", (await get("/api/me")).status === 401);
  check("anonymous /api/admin/users is 401", (await get("/api/admin/users")).status === 401);
  check("anonymous /change-password redirects to /login", isRedirectTo(await get("/change-password"), "/login"));
  check("anonymous /forgot-password is 200", (await get("/forgot-password")).status === 200);
  check("anonymous /reset-password is 200", (await get("/reset-password")).status === 200);
  check("health endpoint is public", (await get("/api/health")).status === 200);
  check("anonymous /api/notifications is 401", (await get("/api/notifications")).status === 401);
  check("anonymous /api/holidays is 401", (await get("/api/holidays")).status === 401);
  check("anonymous /api/announcements is 401", (await get("/api/announcements")).status === 401);
  check("anonymous profile document is 401", (await get("/api/my-profile/documents/00000000-0000-4000-8000-000000000000/file")).status === 401);
  check("anonymous /modules/notifications redirects to /login", isRedirectTo(await get("/modules/notifications"), "/login"));
  check("anonymous /modules/notifications/outbox redirects to /login", isRedirectTo(await get("/modules/notifications/outbox"), "/login"));
  check("anonymous /modules/settings redirects to /login", isRedirectTo(await get("/modules/settings"), "/login"));
  check("anonymous company logo is 404 when none is saved", (await get("/api/settings/logo")).status === 404);
  check("anonymous /modules/approvals redirects to /login", isRedirectTo(await get("/modules/approvals"), "/login"));
  for (const path of ["/modules/employees", "/modules/employees/new", "/modules/employees/00000000-0000-4000-8000-000000000000", "/modules/employees/00000000-0000-4000-8000-000000000000/edit", "/modules/org-masters"]) {
    check(`anonymous ${path} redirects to /login`, isRedirectTo(await get(path), "/login"));
  }

  for (const path of ["/modules/onboarding", "/modules/onboarding/new", "/modules/onboarding/templates", "/modules/onboarding/my-tasks", "/modules/onboarding/00000000-0000-4000-8000-000000000000", "/modules/onboarding/templates/00000000-0000-4000-8000-000000000000"]) {
    check(`anonymous ${path} redirects to /login`, isRedirectTo(await get(path), "/login"));
  }

  for (const path of ["/modules/leave", "/modules/leave/calendar", "/modules/leave/requests", "/modules/leave/balances", "/modules/leave/types", "/modules/leave/00000000-0000-4000-8000-000000000000", "/modules/leave/balances/00000000-0000-4000-8000-000000000000", "/modules/holidays", "/modules/policies", "/modules/policies/00000000-0000-4000-8000-000000000000", "/api/policies/00000000-0000-4000-8000-000000000000/file", "/modules/documents", "/api/documents/00000000-0000-4000-8000-000000000000/file", "/modules/regularisation", "/modules/regularisation/requests", "/modules/regularisation/00000000-0000-4000-8000-000000000000", "/modules/attendance", "/modules/attendance/history", "/modules/attendance/team", "/modules/attendance/cycle", "/modules/wfh", "/modules/wfh/requests", "/modules/wfh/00000000-0000-4000-8000-000000000000", "/modules/my-profile", "/modules/directory", "/modules/announcements"]) {
    check(`anonymous ${path} redirects to /login`, path.startsWith("/api/") ? (await get(path)).status === 401 : isRedirectTo(await get(path), "/login"));
  }

  // ---- bad logins
  check("unknown email is rejected", (await login("nobody@hrms.test", "whatever")).status === 401);
  check("wrong password is rejected", (await login("staff@hrms.test", "wrong-password")).status === 401);

  // ---- every role
  for (const user of TEST_USERS) {
    const role: Role = user.role;
    const { status, cookie } = await login(user.email, TEST_PASSWORD);
    check(`${role}: can sign in`, status === 200 && !!cookie, `status ${status}`);
    if (!cookie) continue;

    check(`${role}: /change-password is reachable when signed in`, (await get("/change-password", cookie)).status === 200);
    check(`${role}: /api/me is 200`, (await get("/api/me", cookie)).status === 200);
    const adminApi = role === "ADMIN" || role === "SUPER_ADMIN" || role === "IT_ADMIN";
    check(
      `${role}: /api/admin/users is ${adminApi ? "200" : "403"}`,
      (await get("/api/admin/users", cookie)).status === (adminApi ? 200 : 403),
    );

    for (const r of ROLES) {
      const res = await get(ROLE_HOME[r], cookie);
      if (ROLE_HOME[r] === ROLE_HOME[role]) check(`${role}: own dashboard ${ROLE_HOME[role]} is 200`, res.status === 200, `status ${res.status}`);
      else check(`${role}: ${ROLE_HOME[r]} is blocked`, isRedirectTo(res, "/forbidden"), `status ${res.status} ${res.location}`);
    }

    for (const m of MODULES.filter((x) => x.hasScreen)) {
      const res = await get(`/modules/${m.key}`, cookie);
      const open = m.roles.includes(role) && m.phase === 1 && m.status === "live";
      if (open) check(`${role}: /modules/${m.key} is 200`, res.status === 200, `status ${res.status}`);
      else check(`${role}: /modules/${m.key} is blocked`, isRedirectTo(res, "/forbidden"), `status ${res.status} ${res.location}`);
    }

    // Notifications: everybody has their own; the email outbox is Admin-only.
    check(`${role}: /api/notifications is 200`, (await get("/api/notifications", cookie)).status === 200);
    check(`${role}: /api/holidays is ${role === "IT_ADMIN" ? "403" : "200"}`, (await get("/api/holidays", cookie)).status === (role === "IT_ADMIN" ? 403 : 200));
    check(`${role}: /api/announcements is ${role === "IT_ADMIN" ? "403" : "200"}`, (await get("/api/announcements", cookie)).status === (role === "IT_ADMIN" ? 403 : 200));
    const outbox = await get("/modules/notifications/outbox", cookie);
    if (role === "ADMIN" || role === "SUPER_ADMIN") check(`${role}: /modules/notifications/outbox is 200`, outbox.status === 200, `status ${outbox.status}`);
    else check(`${role}: /modules/notifications/outbox is blocked`, isRedirectTo(outbox, "/forbidden"), `status ${outbox.status} ${outbox.location}`);

    // Approvals: Super Admin, HR and Finance have the page. Staff, Admin and IT Admin are sent to /forbidden.
    // an unknown request id is a 404 for everyone (the same answer as "not yours to see").
    const approvalsOpen = role === "SUPER_ADMIN" || role === "HR" || role === "FINANCE";
    for (const tab of ["todo", "mine", "all"]) {
      const res = await get(`/modules/approvals?tab=${tab}`, cookie);
      if (approvalsOpen) check(`${role}: /modules/approvals?tab=${tab} is 200`, res.status === 200, `status ${res.status}`);
      else check(`${role}: /modules/approvals?tab=${tab} is blocked`, isRedirectTo(res, "/forbidden"), `status ${res.status} ${res.location}`);
    }
    if (approvalsOpen || role === "STAFF" || role === "REPORTING_MANAGER") {
      check(`${role}: unknown approval request is 404`, (await get("/modules/approvals/00000000-0000-4000-8000-000000000000", cookie)).status === 404);
      check(`${role}: malformed approval id is 404`, (await get("/modules/approvals/not-an-id", cookie)).status === 404);
    }

    // Employee master: Admin, HR and Finance can open the list and a record. Adding, editing and organisation
    // masters stay Admin and HR. Staff is sent to /forbidden before anything about employees is looked up
    // (so an unknown id is not even a 404 for Staff). Finance is sent to /forbidden on new and edit, including
    // an unknown edit id, before the record is looked up.
    const unknownEmployee = "00000000-0000-4000-8000-000000000000";
    const staffBlocked = role !== "ADMIN" && role !== "SUPER_ADMIN" && role !== "HR";
    const canViewEmployees = role === "SUPER_ADMIN" || role === "ADMIN" || role === "HR" || role === "FINANCE";
    const canManageEmployees = role === "SUPER_ADMIN" || role === "ADMIN" || role === "HR";
    const employeeViewPages: Array<[string, number]> = [
      ["/modules/employees?q=asha&status=ACTIVE&page=2", 200],
      [`/modules/employees/${unknownEmployee}`, 404],
      [`/modules/employees/${unknownEmployee}?tab=sensitive`, 404],
      ["/modules/employees/not-an-id", 404],
    ];
    for (const [path, allowedStatus] of employeeViewPages) {
      const res = await get(path, cookie);
      if (!canViewEmployees) check(`${role}: ${path} is blocked`, isRedirectTo(res, "/forbidden"), `status ${res.status} ${res.location}`);
      else check(`${role}: ${path} is ${allowedStatus}`, res.status === allowedStatus, `status ${res.status}`);
    }
    const employeeManagePages: Array<[string, number]> = [
      ["/modules/employees/new", 200],
      [`/modules/employees/${unknownEmployee}/edit`, 404],
      ["/modules/org-masters?tab=location", 200],
      ["/modules/org-masters?tab=designation", 200],
    ];
    for (const [path, allowedStatus] of employeeManagePages) {
      const res = await get(path, cookie);
      if (!canManageEmployees) check(`${role}: ${path} is blocked`, isRedirectTo(res, "/forbidden"), `status ${res.status} ${res.location}`);
      else check(`${role}: ${path} is ${allowedStatus}`, res.status === allowedStatus, `status ${res.status}`);
    }

    if (canViewEmployees) {
      const list = await getBody("/modules/employees", cookie);
      const found = list.text.match(/href="\/modules\/employees\/([0-9a-f-]{36})"/)?.[1];
      if (found) {
        const contact = await getBody(`/modules/employees/${found}?tab=contact`, cookie);
        check(`${role}: personal contact details are ${canManageEmployees ? "shown" : "hidden"}`, contact.status === 200 && contact.text.includes("Personal email") === canManageEmployees, `status ${contact.status}`);
      }
    }

    // Onboarding: the module (dashboard, wizard, joiner page, templates) is Admin and HR only. "My onboarding tasks" is the
    // one page every signed-in role can open, so a reporting manager with the Staff role can finish their own tasks; it
    // lists only the tasks assigned to that person (the filter is in the database query, see scripts/onboarding-integration.ts).
    const onboardingPages: Array<[string, number]> = [
      ["/modules/onboarding?status=COMPLETED&when=week", 200],
      ["/modules/onboarding?status=%3Cscript%3E&when=zzz", 200],
      ["/modules/onboarding/new", 200],
      ["/modules/onboarding/templates", 200],
      [`/modules/onboarding/${unknownEmployee}`, 404],
      ["/modules/onboarding/not-an-id", 404],
      [`/modules/onboarding/templates/${unknownEmployee}`, 404],
      ["/modules/onboarding/templates/not-an-id", 404],
    ];
    for (const [path, allowedStatus] of onboardingPages) {
      const res = await get(path, cookie);
      if (staffBlocked) check(`${role}: ${path} is blocked`, isRedirectTo(res, "/forbidden"), `status ${res.status} ${res.location}`);
      else check(`${role}: ${path} is ${allowedStatus}`, res.status === allowedStatus, `status ${res.status}`);
    }
    const myTasks = await getBody("/modules/onboarding/my-tasks", cookie);
    check(`${role}: /modules/onboarding/my-tasks is 200`, myTasks.status === 200, `status ${myTasks.status}`);
    check(`${role}: my-tasks shows its heading and no template controls`, myTasks.text.includes("My onboarding tasks") && !myTasks.text.includes("Create default Day-1 template"));
    if (staffBlocked) check(`${role}: the sidebar has no link to the Admin/HR onboarding module`, !myTasks.text.includes('href="/modules/onboarding"'));

    // Leave: every people role opens the module and sees its own leave page. The management screens (team calendar, all requests,
    // balances, leave types) are Super Admin and HR only. The seeded Reporting Manager has no linked employee, so the
    // team views stay closed to them. A leave request id that is unknown (or not yours) is a 404, never a leak.
    const leavePages: Array<[string, number]> = [
      ["/modules/leave/calendar?month=2026-12", 200],
      ["/modules/leave/calendar?month=zzz", 200],
      ["/modules/leave/requests?status=PENDING&page=2", 200],
      ["/modules/leave/requests?status=%3Cscript%3E&from=nope", 200],
      ["/modules/leave/balances?year=2026&q=asha", 200],
      ["/modules/leave/balances?year=abc", 200],
      ["/modules/leave/types", 200],
      [`/modules/leave/balances/${unknownEmployee}`, 404],
      ["/modules/leave/balances/not-an-id", 404],
    ];
    const leaveOpen = role === "SUPER_ADMIN" || role === "HR" || role === "FINANCE" || role === "REPORTING_MANAGER" || role === "STAFF";
    const leaveManage = role === "HR" || role === "SUPER_ADMIN";
    // Finance gets the team views only when someone reports to them, which depends on the data. The menu says which case
    // this is, and every team page must agree with it.
    const financeTeam = role === "FINANCE" && (await getBody("/modules/attendance", cookie)).text.includes('href="/modules/attendance/team"');
    for (const [path, allowedStatus] of leavePages) {
      const res = await get(path, cookie);
      const teamPage = path.includes("/requests") || path.includes("/calendar");
      if (!leaveOpen || (!leaveManage && !(financeTeam && teamPage) && (path.includes("/types") || path.includes("/balances") || path.includes("/requests") || path.includes("/calendar")))) {
        if (!leaveOpen || !leaveManage) check(`${role}: ${path} is blocked`, isRedirectTo(res, "/forbidden"), `status ${res.status} ${res.location}`);
        else check(`${role}: ${path} is ${allowedStatus}`, res.status === allowedStatus, `status ${res.status}`);
      } else check(`${role}: ${path} is ${allowedStatus}`, res.status === allowedStatus, `status ${res.status}`);
    }
    if (!leaveOpen) {
      check(`${role}: /modules/leave is blocked`, isRedirectTo(await get("/modules/leave", cookie), "/forbidden"));
    } else {
    check(`${role}: /modules/leave?year=1999 is 200`, (await get("/modules/leave?year=1999", cookie)).status === 200);
    check(`${role}: unknown leave request is 404`, (await get(`/modules/leave/${unknownEmployee}`, cookie)).status === 404);
    check(`${role}: malformed leave request id is 404`, (await get("/modules/leave/not-an-id", cookie)).status === 404);
    const leaveHome = await getBody("/modules/leave", cookie);
    check(`${role}: /modules/leave shows the My leave tab`, leaveHome.status === 200 && leaveHome.text.includes("My leave"));
    check(`${role}: management tabs are ${leaveManage ? "shown" : "hidden"}`, leaveManage ? leaveHome.text.includes("/modules/leave/types") : !leaveHome.text.includes("/modules/leave/types"));
    if (leaveManage) {
      const typesPage = await getBody("/modules/leave/types", cookie);
      check(`${role}: the leave types screen offers the policy loader and the rules in plain English`, typesPage.text.includes("Load SolidCAM policy leave types"), "button missing");
      const balancesPage = await getBody("/modules/leave/balances?year=2026", cookie);
      check(`${role}: the balances screen offers Run monthly accrual`, balancesPage.text.includes("Run monthly accrual"), "button missing");
    }
    }
    // Holidays: IT Admin does not open company pages. Admin and HR see the editing controls.
    const holidays = await getBody("/modules/holidays", cookie);
    if (role === "IT_ADMIN") check("IT_ADMIN: /modules/holidays is blocked", isRedirectTo(await get("/modules/holidays", cookie), "/forbidden"));
    else {
      check(`${role}: /modules/holidays is 200`, holidays.status === 200, `status ${holidays.status}`);
      check(`${role}: holiday editing controls are ${staffBlocked ? "hidden" : "shown"}`, staffBlocked ? !holidays.text.includes("Add holiday") : holidays.text.includes("Add holiday"));
    }

    const policies = await getBody("/modules/policies", cookie);
    if (role === "IT_ADMIN") check("IT_ADMIN: /modules/policies is blocked", isRedirectTo(await get("/modules/policies", cookie), "/forbidden"));
    else {
      check(`${role}: /modules/policies is 200`, policies.status === 200, `status ${policies.status}`);
      check(`${role}: policy manage controls are ${staffBlocked ? "hidden" : "shown"}`, staffBlocked ? !policies.text.includes("Add policy") : policies.text.includes("Add policy"));
      check(`${role}: unknown policy is 404`, (await get("/modules/policies/00000000-0000-4000-8000-000000000000", cookie)).status === 404);
      check(`${role}: malformed policy id is 404`, (await get("/modules/policies/not-an-id", cookie)).status === 404);
      check(`${role}: unknown policy PDF is 404`, (await get("/api/policies/00000000-0000-4000-8000-000000000000/file", cookie)).status === 404);
    }

    const documents = await getBody("/modules/documents", cookie);
    if (role === "IT_ADMIN") check("IT_ADMIN: /modules/documents is blocked", isRedirectTo(await get("/modules/documents", cookie), "/forbidden"));
    else {
      check(`${role}: /modules/documents is 200`, documents.status === 200, `status ${documents.status}`);
      check(`${role}: document upload controls are ${staffBlocked ? "hidden" : "shown"}`, staffBlocked ? !documents.text.includes("Upload document") : documents.text.includes("Upload document"));
      check(`${role}: unknown document file is 404`, (await get("/api/documents/00000000-0000-4000-8000-000000000000/file", cookie)).status === 404);
    }

    const peopleAttendance = role === "SUPER_ADMIN" || role === "HR" || role === "FINANCE" || role === "REPORTING_MANAGER" || role === "STAFF";
    const regHome = await getBody("/modules/regularisation", cookie);
    if (!peopleAttendance) check(`${role}: /modules/regularisation is blocked`, isRedirectTo(await get("/modules/regularisation", cookie), "/forbidden"));
    else {
      check(`${role}: /modules/regularisation is 200`, regHome.status === 200, `status ${regHome.status}`);
      check(`${role}: regularisation shows My requests`, regHome.text.includes("My requests"));
      const regAll = await get("/modules/regularisation/requests", cookie);
      if (role !== "HR" && role !== "SUPER_ADMIN") check(`${role}: /modules/regularisation/requests is blocked`, isRedirectTo(regAll, "/forbidden"), `status ${regAll.status} ${regAll.location}`);
      else check(`${role}: /modules/regularisation/requests is 200`, regAll.status === 200, `status ${regAll.status}`);
      check(`${role}: unknown regularisation is 404`, (await get("/modules/regularisation/00000000-0000-4000-8000-000000000000", cookie)).status === 404);
      check(`${role}: malformed regularisation id is 404`, (await get("/modules/regularisation/not-an-id", cookie)).status === 404);
    }

    if (peopleAttendance) {
      const team = await get("/modules/attendance/team", cookie);
      if (role === "STAFF" || (role === "FINANCE" && !financeTeam)) check(`${role}: /modules/attendance/team is blocked`, isRedirectTo(team, "/forbidden"), `status ${team.status}`);
      else check(`${role}: /modules/attendance/team is 200`, team.status === 200, `status ${team.status}`);
      check(`${role}: unknown team member attendance history is 404`, (await get(`/modules/attendance/history?employee=${unknownEmployee}`, cookie)).status === 404);
      check(`${role}: malformed team member attendance history is 404`, (await get("/modules/attendance/history?employee=nope", cookie)).status === 404);
    }

    const wfhHome = await getBody("/modules/wfh", cookie);
    if (!peopleAttendance) check(`${role}: /modules/wfh is blocked`, isRedirectTo(await get("/modules/wfh", cookie), "/forbidden"));
    else {
      check(`${role}: /modules/wfh is 200`, wfhHome.status === 200, `status ${wfhHome.status}`);
      check(`${role}: /modules/wfh shows My requests`, wfhHome.text.includes("My requests"));
      const wfhManage = role === "HR" || role === "SUPER_ADMIN" || financeTeam;
      check(`${role}: WFH management tab is ${wfhManage ? "shown" : "hidden"}`, wfhManage ? wfhHome.text.includes("/modules/wfh/requests") : !wfhHome.text.includes("/modules/wfh/requests"));
      const wfhAll = await get("/modules/wfh/requests", cookie);
      if (!wfhManage) check(`${role}: /modules/wfh/requests is blocked`, isRedirectTo(wfhAll, "/forbidden"), `status ${wfhAll.status} ${wfhAll.location}`);
      else check(`${role}: /modules/wfh/requests is 200`, wfhAll.status === 200, `status ${wfhAll.status}`);
      check(`${role}: unknown WFH request is 404`, (await get("/modules/wfh/00000000-0000-4000-8000-000000000000", cookie)).status === 404);
      check(`${role}: malformed WFH request id is 404`, (await get("/modules/wfh/not-an-id", cookie)).status === 404);
    }

    const profile = await getBody("/modules/my-profile", cookie);
    check(`${role}: /modules/my-profile is 200`, profile.status === 200, `status ${profile.status}`);
    if (role === "SUPER_ADMIN") {
      check("SUPER_ADMIN: my profile hides statutory details", !profile.text.includes("Statutory and identity"));
    } else if (profile.text.includes("Statutory and identity")) {
      check(`${role}: my profile shows the person's own statutory section`, true);
    } else {
      check(`${role}: unlinked profile asks the person to contact HR`, profile.text.includes("not linked to an employee record"));
    }
    check(`${role}: unknown profile document is 404`, (await get("/api/my-profile/documents/00000000-0000-4000-8000-000000000000/file", cookie)).status === 404);

    const directory = await getBody("/modules/directory?q=staff", cookie);
    if (role === "IT_ADMIN") check("IT_ADMIN: /modules/directory is blocked", isRedirectTo(await get("/modules/directory", cookie), "/forbidden"));
    else {
      check(`${role}: /modules/directory is 200`, directory.status === 200, `status ${directory.status}`);
      check(`${role}: directory does not show sensitive identity fields`, !directory.text.includes("PAN") && !directory.text.includes("Aadhaar") && !directory.text.includes("UAN"));
      check(`${role}: /modules/directory?department=nope is 200`, (await get("/modules/directory?department=nope&page=abc", cookie)).status === 200);
    }

    if (adminApi) check(`${role}: /modules/users offers Add user`, (await getBody("/modules/users", cookie)).text.includes("Add user"));

    const settingsPage = await get("/modules/settings", cookie);
    if (adminApi) check(`${role}: /modules/settings is 200`, settingsPage.status === 200, `status ${settingsPage.status}`);
    else check(`${role}: /modules/settings is blocked`, isRedirectTo(settingsPage, "/forbidden"), `status ${settingsPage.status} ${settingsPage.location}`);

    const announcements = await getBody("/modules/announcements", cookie);
    if (role === "IT_ADMIN") check("IT_ADMIN: /modules/announcements is blocked", isRedirectTo(await get("/modules/announcements", cookie), "/forbidden"));
    else {
      check(`${role}: /modules/announcements is 200`, announcements.status === 200, `status ${announcements.status}`);
      check(`${role}: announcement posting controls are ${staffBlocked ? "hidden" : "shown"}`, staffBlocked ? !announcements.text.includes("Post announcement") : announcements.text.includes("Post announcement"));
    }
    check(`${role}: /modules/support-tickets is 200`, (await get("/modules/support-tickets", cookie)).status === 200);

    check(`${role}: /modules/does-not-exist is 404`, (await get("/modules/does-not-exist", cookie)).status === 404);
    check(`${role}: /login redirects to own dashboard`, isRedirectTo(await get("/login", cookie), ROLE_HOME[role]));
  }

  console.log(`\nRBAC smoke test: ${passed} checks passed, ${failures.length} failed.`);
  if (failures.length) {
    for (const f of failures) console.log(`  FAIL  ${f}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Could not run the smoke test. Is the app running at", BASE, "?");
  console.error(error);
  process.exit(1);
});
