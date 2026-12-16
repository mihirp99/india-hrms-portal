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

const isRedirectTo = (r: { status: number; location: string }, target: string) =>
  r.status >= 300 && r.status < 400 && new URL(r.location, BASE).pathname === target;

async function main() {
  // ---- not signed in
  check("anonymous /admin redirects to /login", isRedirectTo(await get("/admin"), "/login"));
  check("anonymous /api/me is 401", (await get("/api/me")).status === 401);
  check("anonymous /api/admin/users is 401", (await get("/api/admin/users")).status === 401);
  check("anonymous /change-password redirects to /login", isRedirectTo(await get("/change-password"), "/login"));
  check("health endpoint is public", (await get("/api/health")).status === 200);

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
    check(
      `${role}: /api/admin/users is ${role === "ADMIN" ? "200" : "403"}`,
      (await get("/api/admin/users", cookie)).status === (role === "ADMIN" ? 200 : 403),
    );

    for (const r of ROLES) {
      const res = await get(ROLE_HOME[r], cookie);
      if (r === role) check(`${role}: own dashboard ${ROLE_HOME[r]} is 200`, res.status === 200, `status ${res.status}`);
      else check(`${role}: ${ROLE_HOME[r]} is blocked`, isRedirectTo(res, "/forbidden"), `status ${res.status} ${res.location}`);
    }

    for (const m of MODULES.filter((x) => x.hasScreen)) {
      const res = await get(`/modules/${m.key}`, cookie);
      if (m.roles.includes(role)) check(`${role}: /modules/${m.key} is 200`, res.status === 200, `status ${res.status}`);
      else check(`${role}: /modules/${m.key} is blocked`, isRedirectTo(res, "/forbidden"), `status ${res.status} ${res.location}`);
    }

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
