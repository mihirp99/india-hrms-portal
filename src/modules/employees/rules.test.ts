import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  assignableLoginRoles,
  buildApprovalSteps,
  canManageEmployees,
  canRevealSensitive,
  canViewPersonalDetails,
  canViewSensitive,
  changedFieldNames,
  checkManagerEligible,
  checkStatusChange,
  findManagerProblem,
  fullName,
  initialsOf,
  managerChain,
  nextEmployeeCode,
  sensitiveWriteAttempted,
} from "./rules";

describe("roles", () => {
  it("only Super Admin, Admin and HR manage employees", () => {
    assert.equal(canManageEmployees("SUPER_ADMIN"), true);
    assert.equal(canManageEmployees("ADMIN"), true);
    assert.equal(canManageEmployees("HR"), true);
    assert.equal(canManageEmployees("FINANCE"), false);
    assert.equal(canManageEmployees("STAFF"), false);
    assert.equal(canViewPersonalDetails("HR"), true);
    assert.equal(canViewPersonalDetails("ADMIN"), true);
    assert.equal(canViewPersonalDetails("FINANCE"), false);
    assert.equal(canViewPersonalDetails("IT_ADMIN"), false);
  });

  it("lets Admin, HR and Finance view sensitive details and hides them from Super Admin", () => {
    assert.equal(canViewSensitive("ADMIN"), true);
    assert.equal(canRevealSensitive("HR"), true);
    assert.equal(canRevealSensitive("FINANCE"), true);
    assert.equal(canViewSensitive("SUPER_ADMIN"), false);
    assert.equal(canRevealSensitive("SUPER_ADMIN"), false);
    assert.equal(canRevealSensitive("STAFF"), false);
  });

  it("refuses PAN, Aadhaar and UAN on the employee form", () => {
    assert.equal(sensitiveWriteAttempted({ panNumber: "ABCDE1234F" }), true);
    assert.equal(sensitiveWriteAttempted({ aadhaarLast4: "4321" }), true);
    assert.equal(sensitiveWriteAttempted({ uanNumber: "100200300400" }), true);
    assert.equal(sensitiveWriteAttempted({ clearSensitive: "true" }), true);
    assert.equal(sensitiveWriteAttempted({ firstName: "Asha" }), false);
  });

  it("HR can only create Staff logins; Admin can choose any role", () => {
    assert.deepEqual(assignableLoginRoles("HR"), ["STAFF"]);
    assert.ok(assignableLoginRoles("ADMIN").includes("ADMIN"));
    assert.equal(assignableLoginRoles("ADMIN").includes("SUPER_ADMIN"), false);
    assert.ok(assignableLoginRoles("SUPER_ADMIN").includes("SUPER_ADMIN"));
    assert.deepEqual(assignableLoginRoles("STAFF"), []);
    assert.deepEqual(assignableLoginRoles("FINANCE"), []);
  });
});

describe("nextEmployeeCode", () => {
  it("starts at SCI-0001", () => {
    assert.equal(nextEmployeeCode([]), "SCI-0001");
  });

  it("continues after the highest number, even with gaps and any order", () => {
    assert.equal(nextEmployeeCode(["SCI-0001", "SCI-0007", "SCI-0003"]), "SCI-0008");
  });

  it("keeps working past 9999 (numeric, not alphabetical, comparison)", () => {
    assert.equal(nextEmployeeCode(["SCI-9999", "SCI-0002"]), "SCI-10000");
    assert.equal(nextEmployeeCode(["SCI-9999", "SCI-10000"]), "SCI-10001");
  });

  it("ignores codes with another prefix or a non-numeric part", () => {
    assert.equal(nextEmployeeCode(["ABC-0099", "SCI-XYZ", "SCI-12AB", "sci-0050"]), "SCI-0001");
  });

  it("supports a custom prefix and width", () => {
    assert.equal(nextEmployeeCode(["EMP-005"], "EMP-", 3), "EMP-006");
    assert.equal(nextEmployeeCode([], "X", 2), "X01");
  });
});

describe("findManagerProblem (cycle detection)", () => {
  // A <- B <- C : C reports to B, B reports to A, A reports to nobody.
  const managerOf = new Map<string, string | null>([
    ["A", null],
    ["B", "A"],
    ["C", "B"],
    ["D", null],
  ]);

  it("allows a normal assignment", () => {
    assert.equal(findManagerProblem({ employeeId: "D", managerId: "A", managerOf }), null);
    assert.equal(findManagerProblem({ employeeId: "C", managerId: "A", managerOf }), null);
    assert.equal(findManagerProblem({ employeeId: "A", managerId: "D", managerOf }), null);
  });

  it("refuses self-reference", () => {
    assert.match(findManagerProblem({ employeeId: "A", managerId: "A", managerOf }) ?? "", /own reporting manager/);
  });

  it("refuses a direct loop", () => {
    assert.match(findManagerProblem({ employeeId: "A", managerId: "B", managerOf }) ?? "", /reporting loop/);
  });

  it("refuses an indirect loop through several levels", () => {
    assert.match(findManagerProblem({ employeeId: "A", managerId: "C", managerOf }) ?? "", /reporting loop/);
    assert.match(findManagerProblem({ employeeId: "B", managerId: "C", managerOf }) ?? "", /reporting loop/);
  });

  it("terminates on data that already contains a loop elsewhere", () => {
    const broken = new Map<string, string | null>([
      ["X", "Y"],
      ["Y", "X"],
      ["Z", null],
    ]);
    assert.equal(findManagerProblem({ employeeId: "Z", managerId: "X", managerOf: broken }), null);
  });

  it("handles unknown managers without crashing", () => {
    assert.equal(findManagerProblem({ employeeId: "A", managerId: "unknown", managerOf }), null);
  });
});

describe("managerChain / eligibility", () => {
  const managerOf = new Map<string, string | null>([
    ["A", null],
    ["B", "A"],
    ["C", "B"],
  ]);

  it("lists managers nearest first", () => {
    assert.deepEqual(managerChain("C", managerOf), ["B", "A"]);
    assert.deepEqual(managerChain("A", managerOf), []);
  });

  it("stops on loops and respects the limit", () => {
    const loop = new Map<string, string | null>([
      ["P", "Q"],
      ["Q", "R"],
      ["R", "P"],
    ]);
    assert.deepEqual(managerChain("P", loop), ["Q", "R"]);
    assert.deepEqual(managerChain("C", managerOf, 1), ["B"]);
  });

  it("a manager must exist and must not have exited", () => {
    assert.ok(checkManagerEligible(null));
    assert.match(checkManagerEligible({ status: "EXITED" }) ?? "", /has left/);
    assert.equal(checkManagerEligible({ status: "ACTIVE" }), null);
    assert.equal(checkManagerEligible({ status: "ON_NOTICE" }), null);
  });
});

describe("checkStatusChange", () => {
  const base = { dateOfJoining: "2024-04-01", today: "2026-12-16", directReportCount: 0 };

  it("allows ACTIVE -> ON_NOTICE with or without an expected last day", () => {
    assert.deepEqual(checkStatusChange({ ...base, from: "ACTIVE", to: "ON_NOTICE" }), { ok: true, dateOfLeaving: null });
    assert.deepEqual(checkStatusChange({ ...base, from: "ACTIVE", to: "ON_NOTICE", dateOfLeaving: "2027-01-31" }), { ok: true, dateOfLeaving: "2027-01-31" });
  });

  it("EXITED requires a last working day on or after joining", () => {
    assert.deepEqual(checkStatusChange({ ...base, from: "ACTIVE", to: "EXITED" }), { ok: false, error: "Enter the last working day." });
    assert.match((checkStatusChange({ ...base, from: "ACTIVE", to: "EXITED", dateOfLeaving: "2024-03-31" }) as { error: string }).error, /before the date of joining/);
    assert.deepEqual(checkStatusChange({ ...base, from: "ON_NOTICE", to: "EXITED", dateOfLeaving: "2026-12-10" }), { ok: true, dateOfLeaving: "2026-12-10" });
    assert.deepEqual(checkStatusChange({ ...base, from: "ACTIVE", to: "EXITED", dateOfLeaving: "2024-04-01" }), { ok: true, dateOfLeaving: "2024-04-01" });
  });

  it("EXITED refuses a last day more than 30 days ahead", () => {
    assert.match((checkStatusChange({ ...base, from: "ACTIVE", to: "EXITED", dateOfLeaving: "2027-02-01" }) as { error: string }).error, /too far in the future/);
    assert.equal(checkStatusChange({ ...base, from: "ACTIVE", to: "EXITED", dateOfLeaving: "2027-01-15" }).ok, true);
  });

  it("someone with direct reports cannot exit until they are reassigned", () => {
    const result = checkStatusChange({ ...base, from: "ACTIVE", to: "EXITED", dateOfLeaving: "2026-12-16", directReportCount: 2 });
    assert.equal(result.ok, false);
    assert.match((result as { error: string }).error, /2 people report to this employee/);
    assert.match((checkStatusChange({ ...base, from: "ACTIVE", to: "EXITED", dateOfLeaving: "2026-12-16", directReportCount: 1 }) as { error: string }).error, /1 person reports/);
    // ...but going on notice is fine.
    assert.equal(checkStatusChange({ ...base, from: "ACTIVE", to: "ON_NOTICE", directReportCount: 3 }).ok, true);
  });

  it("returning to ACTIVE clears the leaving date", () => {
    assert.deepEqual(checkStatusChange({ ...base, from: "ON_NOTICE", to: "ACTIVE", dateOfLeaving: "2027-01-01" }), { ok: true, dateOfLeaving: null });
    assert.deepEqual(checkStatusChange({ ...base, from: "EXITED", to: "ACTIVE" }), { ok: true, dateOfLeaving: null });
  });

  it("refuses no-ops and impossible transitions", () => {
    assert.match((checkStatusChange({ ...base, from: "ACTIVE", to: "ACTIVE" }) as { error: string }).error, /already active/);
    assert.match((checkStatusChange({ ...base, from: "EXITED", to: "ON_NOTICE" }) as { error: string }).error, /Reinstate them as Active first/);
  });
});

describe("changedFieldNames", () => {
  it("returns names only, treating null, undefined and empty as the same", () => {
    const before: Record<string, unknown> = { a: "x", b: null, c: new Date("2026-01-01T00:00:00Z"), d: "same", e: 5 };
    const after: Record<string, unknown> = { a: "y", b: "", c: new Date("2026-01-01T00:00:00Z"), d: "same", e: 6 };
    assert.deepEqual(changedFieldNames(before, after, ["a", "b", "c", "d", "e"]), ["a", "e"]);
  });

  it("compares a stored Date with its ISO string", () => {
    assert.deepEqual(changedFieldNames({ d: new Date("2026-05-04T00:00:00Z") }, { d: "2026-05-04" }, ["d"]), []);
    assert.deepEqual(changedFieldNames({ d: new Date("2026-05-04T00:00:00Z") }, { d: "2026-05-05" }, ["d"]), ["d"]);
  });
});

describe("display helpers", () => {
  it("builds names and initials", () => {
    assert.equal(fullName({ firstName: "Asha", lastName: "Patel" }), "Asha Patel");
    assert.equal(initialsOf({ firstName: "asha", lastName: "patel" }), "AP");
  });
});

describe("buildApprovalSteps (reporting manager resolver)", () => {
  const manager = { userId: "u-mgr", userActive: true, employeeStatus: "ACTIVE" as const };

  it("manager first, then HR", () => {
    assert.deepEqual(buildApprovalSteps({ requesterUserId: "u-req", manager }), [{ approverUserId: "u-mgr" }, { approverRole: "HR" }]);
  });

  it("an employee on notice still has their manager approve", () => {
    assert.equal(buildApprovalSteps({ requesterUserId: "u-req", manager: { ...manager, employeeStatus: "ON_NOTICE" } }).length, 2);
  });

  it("falls back to HR only when there is no usable manager", () => {
    const hrOnly = [{ approverRole: "HR" }];
    assert.deepEqual(buildApprovalSteps({ requesterUserId: "u-req", manager: null }), hrOnly);
    assert.deepEqual(buildApprovalSteps({ requesterUserId: "u-req", manager: { ...manager, userId: null } }), hrOnly);
    assert.deepEqual(buildApprovalSteps({ requesterUserId: "u-req", manager: { ...manager, userActive: false } }), hrOnly);
    assert.deepEqual(buildApprovalSteps({ requesterUserId: "u-req", manager: { ...manager, employeeStatus: "EXITED" } }), hrOnly);
  });

  it("never names the requester as their own approver", () => {
    assert.deepEqual(buildApprovalSteps({ requesterUserId: "u-mgr", manager }), [{ approverRole: "HR" }]);
  });
});
