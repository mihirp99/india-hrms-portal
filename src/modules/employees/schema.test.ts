import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addDays,
  addYears,
  buildEmployeeSchema,
  dbDateToIso,
  fieldErrorsOf,
  formatCalendarDate,
  formatIndianMobile,
  formValues,
  isIsoDate,
  isoToDbDate,
  istToday,
  normalizeIndianMobile,
  providedSensitiveFields,
  sensitiveSchema,
  statusChangeSchema,
} from "./schema";

const TODAY = "2026-12-16";
const schema = buildEmployeeSchema(TODAY);
const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";
const UUID_C = "33333333-3333-4333-8333-333333333333";

const valid = {
  firstName: "Asha",
  lastName: "Patel",
  workEmail: "Asha.Patel@SolidCAM.in",
  dateOfJoining: "2026-12-01",
  employmentType: "FULL_TIME",
  departmentId: UUID_A,
  designationId: UUID_B,
  locationId: UUID_C,
};

function errors(input: Record<string, unknown>) {
  const result = schema.safeParse({ ...valid, ...input });
  return result.success ? {} : fieldErrorsOf(result.error.issues);
}

describe("date helpers", () => {
  it("validates real calendar dates only", () => {
    assert.equal(isIsoDate("2026-02-28"), true);
    assert.equal(isIsoDate("2026-02-30"), false);
    assert.equal(isIsoDate("26-02-28"), false);
    assert.equal(isIsoDate("2026-13-01"), false);
    assert.equal(isIsoDate(""), false);
  });

  it("adds years and days correctly, including 29 February", () => {
    assert.equal(addYears("2026-12-16", -16), "2010-12-16");
    assert.equal(addYears("2024-02-29", 1), "2025-02-28");
    assert.equal(addYears("2024-02-29", -4), "2020-02-29");
    assert.equal(addDays("2026-12-31", 1), "2027-01-01");
    assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  });

  it("converts between ISO strings and database dates without a day shift", () => {
    const date = isoToDbDate("2026-12-01");
    assert.equal(dbDateToIso(date), "2026-12-01");
    assert.equal(dbDateToIso(null), "");
    assert.equal(formatCalendarDate(date), "1 Dec 2026");
    assert.equal(formatCalendarDate(null), "-");
  });

  it("istToday uses the India calendar day", () => {
    assert.equal(istToday(new Date("2026-12-16T20:00:00Z")), "2026-12-17");
    assert.equal(istToday(new Date("2026-12-16T10:00:00Z")), "2026-12-16");
  });
});

describe("Indian mobile numbers", () => {
  it("accepts the common ways of writing a mobile number and normalises them", () => {
    for (const input of ["9876543210", "+91 98765 43210", "+919876543210", "91-98765-43210", "09876543210", "(98765) 43210"]) {
      assert.equal(normalizeIndianMobile(input), "+919876543210", input);
    }
  });

  it("rejects landlines, short, long and non-numeric values", () => {
    for (const input of ["5876543210", "987654321", "98765432101", "+1 9876543210", "abcdefghij", "", "022-12345678"]) {
      assert.equal(normalizeIndianMobile(input), null, input);
    }
  });

  it("formats a stored number for display", () => {
    assert.equal(formatIndianMobile("+919876543210"), "+91 98765 43210");
    assert.equal(formatIndianMobile(null), "-");
  });
});

describe("employee schema", () => {
  it("accepts a minimal valid employee and normalises it", () => {
    const parsed = schema.parse(valid);
    assert.equal(parsed.workEmail, "asha.patel@solidcam.in");
    assert.equal(parsed.phone, undefined);
    assert.equal(parsed.reportingManagerId, undefined);
  });

  it("treats blank optional fields as not provided", () => {
    const parsed = schema.parse({ ...valid, personalEmail: "", phone: "  ", dateOfBirth: "", gender: "", workMode: "", reportingManagerId: "", address: "" });
    assert.equal(parsed.personalEmail, undefined);
    assert.equal(parsed.gender, undefined);
    assert.equal(parsed.workMode, undefined);
    assert.equal(parsed.address, undefined);
  });

  it("requires the essentials with specific messages", () => {
    const e = fieldErrorsOf((schema.safeParse({}).error?.issues ?? []));
    for (const field of ["firstName", "lastName", "workEmail", "dateOfJoining", "employmentType", "departmentId", "designationId", "locationId"]) {
      assert.ok(e[field], `${field} should be required`);
    }
    assert.match(e.departmentId, /Choose a department/);
  });

  it("validates names (letters, spaces, dots, apostrophes, hyphens, unicode)", () => {
    assert.equal(errors({ firstName: "Anne-Marie", lastName: "D'Souza" }).firstName, undefined);
    assert.equal(errors({ firstName: "Śrī", lastName: "Iyer Jr." }).firstName, undefined);
    assert.ok(errors({ firstName: "R2D2" }).firstName);
    assert.ok(errors({ lastName: "<script>" }).lastName);
    assert.ok(errors({ firstName: "x".repeat(61) }).firstName);
    assert.equal(schema.parse({ ...valid, firstName: "  Asha   Rani " }).firstName, "Asha Rani");
  });

  it("validates emails", () => {
    assert.match(errors({ workEmail: "not-an-email" }).workEmail, /valid work email/);
    assert.ok(errors({ personalEmail: "nope" }).personalEmail);
    assert.match(errors({ workEmail: "a@b.in", personalEmail: "A@B.in" }).personalEmail, /different/);
  });

  it("applies the Indian mobile rule to phone and emergency phone", () => {
    assert.equal(schema.parse({ ...valid, phone: "98765 43210" }).phone, "+919876543210");
    assert.match(errors({ phone: "12345" }).phone, /10-digit Indian mobile/);
    assert.match(errors({ emergencyContactName: "Ravi", emergencyContactPhone: "12345" }).emergencyContactPhone, /10-digit/);
  });

  it("requires emergency contact name and phone together", () => {
    assert.match(errors({ emergencyContactName: "Ravi Patel" }).emergencyContactPhone, /phone number too/);
    assert.match(errors({ emergencyContactPhone: "9876543210" }).emergencyContactName, /name too/);
    assert.deepEqual(errors({ emergencyContactName: "Ravi Patel", emergencyContactPhone: "9876543210" }), {});
  });

  it("date of birth: not in the future, at least 16 years old, not absurdly old", () => {
    assert.match(errors({ dateOfBirth: "2027-01-01" }).dateOfBirth, /future/);
    assert.match(errors({ dateOfBirth: "2012-01-01" }).dateOfBirth, /at least 16/);
    assert.match(errors({ dateOfBirth: "2010-12-17" }).dateOfBirth, /at least 16/);
    assert.equal(errors({ dateOfBirth: "2010-12-16" }).dateOfBirth, undefined);
    assert.match(errors({ dateOfBirth: "1900-01-01" }).dateOfBirth, /over 100/);
    assert.match(errors({ dateOfBirth: "2000-02-31" }).dateOfBirth, /valid date of birth/);
    assert.equal(errors({ dateOfBirth: "1990-05-20" }).dateOfBirth, undefined);
  });

  it("date of joining: sane range and after the 16th birthday", () => {
    assert.match(errors({ dateOfJoining: "1985-01-01" }).dateOfJoining, /before 1990/);
    assert.match(errors({ dateOfJoining: "2027-06-01" }).dateOfJoining, /too far in the future/);
    assert.equal(errors({ dateOfJoining: "2027-01-10" }).dateOfJoining, undefined);
    assert.match(errors({ dateOfJoining: "2020-01-01", dateOfBirth: "2008-06-01" }).dateOfJoining, /before the employee turned 16/);
    assert.equal(errors({ dateOfJoining: "2024-06-01", dateOfBirth: "2008-06-01" }).dateOfJoining, undefined);
    assert.match(errors({ dateOfJoining: "" }).dateOfJoining, /date of joining/);
    assert.match(errors({ dateOfJoining: "2026-02-30" }).dateOfJoining, /valid date of joining/);
  });

  it("rejects unknown enum values and non-uuid ids", () => {
    assert.match(errors({ employmentType: "SLAVE" }).employmentType, /employment type/);
    assert.ok(errors({ gender: "x" }).gender);
    assert.ok(errors({ workMode: "MOON" }).workMode);
    assert.ok(errors({ departmentId: "abc" }).departmentId);
    assert.ok(errors({ reportingManagerId: "abc" }).reportingManagerId);
    assert.equal(errors({ reportingManagerId: UUID_A }).reportingManagerId, undefined);
  });

  it("limits the address length", () => {
    assert.ok(errors({ address: "x".repeat(501) }).address);
  });
});

describe("sensitive schema (Indian formats)", () => {
  it("accepts and normalises valid values", () => {
    const parsed = sensitiveSchema.parse({
      panNumber: " abcde1234f ",
      aadhaarLast4: "1234",
      bankAccountNumber: "1234 5678 9012",
      bankIfsc: "hdfc0001234",
      bankName: "  HDFC   Bank ",
      uanNumber: "1000 2000 3000",
    });
    assert.deepEqual(parsed, {
      panNumber: "ABCDE1234F",
      aadhaarLast4: "1234",
      bankAccountNumber: "123456789012",
      bankIfsc: "HDFC0001234",
      bankName: "HDFC Bank",
      uanNumber: "100020003000",
    });
  });

  it("everything is optional; blanks mean not provided", () => {
    const parsed = sensitiveSchema.parse({ panNumber: "", bankName: "  " });
    assert.deepEqual(providedSensitiveFields(parsed), []);
    assert.deepEqual(providedSensitiveFields(sensitiveSchema.parse({ panNumber: "ABCDE1234F", uanNumber: "100020003000" })), ["panNumber", "uanNumber"]);
  });

  it("PAN must be 5 letters, 4 digits, 1 letter", () => {
    for (const bad of ["ABCDE1234", "ABCD12345F", "ABCDE12345", "1BCDE1234F", "ABCDE1234FF", "ABC-E1234F!"]) {
      assert.ok(!sensitiveSchema.safeParse({ panNumber: bad }).success, bad);
    }
    assert.ok(sensitiveSchema.safeParse({ panNumber: "AbCdE1234f" }).success);
  });

  it("IFSC must be 4 letters, a zero, then 6 alphanumerics", () => {
    for (const bad of ["HDFC1001234", "HDF00001234", "HDFC000123", "HDFC00012345", "1234 0001234"]) {
      assert.ok(!sensitiveSchema.safeParse({ bankIfsc: bad }).success, bad);
    }
    assert.ok(sensitiveSchema.safeParse({ bankIfsc: "SBIN0AB12CD" }).success);
  });

  it("Aadhaar keeps only 4 digits and rejects a full number", () => {
    assert.ok(sensitiveSchema.safeParse({ aadhaarLast4: "1234" }).success);
    for (const bad of ["123", "12345", "1234 5678 9012", "abcd"]) assert.ok(!sensitiveSchema.safeParse({ aadhaarLast4: bad }).success, bad);
  });

  it("validates bank account and UAN lengths", () => {
    assert.ok(!sensitiveSchema.safeParse({ bankAccountNumber: "12345678", bankIfsc: "HDFC0001234" }).success);
    assert.ok(!sensitiveSchema.safeParse({ bankAccountNumber: "1234567890123456789", bankIfsc: "HDFC0001234" }).success);
    assert.ok(!sensitiveSchema.safeParse({ uanNumber: "12345678901" }).success);
    assert.ok(!sensitiveSchema.safeParse({ uanNumber: "1234567890AB" }).success);
  });

  it("a bank account needs its IFSC", () => {
    const result = sensitiveSchema.safeParse({ bankAccountNumber: "123456789012" });
    assert.ok(!result.success);
    assert.match(fieldErrorsOf(result.error.issues).bankIfsc, /IFSC/);
  });

  it("error messages never echo the submitted value", () => {
    const secret = "ZZZZZ9999Q-SECRET";
    const result = sensitiveSchema.safeParse({ panNumber: secret });
    assert.ok(!result.success);
    assert.ok(!JSON.stringify(result.error.issues).includes(secret));
  });
});

describe("every problem is reported in one go", () => {
  it("cross-field checks still run when another field is invalid", () => {
    const e = errors({ phone: "12345", dateOfBirth: "2030-01-01", emergencyContactName: "Sunita" });
    assert.ok(e.phone);
    assert.match(e.dateOfBirth ?? "", /cannot be in the future/);
    assert.match(e.emergencyContactPhone ?? "", /phone number too/);
  });

  it("a bank account without an IFSC is flagged even when the PAN is also wrong", () => {
    const result = sensitiveSchema.safeParse({ panNumber: "ABCDE12345", bankAccountNumber: "123456789012" });
    assert.equal(result.success, false);
    const e = result.success ? {} : fieldErrorsOf(result.error.issues);
    assert.ok(e.panNumber);
    assert.match(e.bankIfsc ?? "", /IFSC code that goes with/);
  });
});

describe("form helpers", () => {
  it("formValues keeps only string fields and drops Next.js internals", () => {
    const fd = new FormData();
    fd.set("firstName", "Asha");
    fd.set("$ACTION_ID_abc", "x");
    fd.set("file", new Blob(["x"]), "x.txt");
    assert.deepEqual(formValues(fd), { firstName: "Asha" });
  });

  it("fieldErrorsOf keeps the first message per field", () => {
    assert.deepEqual(
      fieldErrorsOf([
        { path: ["a"], message: "one" },
        { path: ["a"], message: "two" },
        { path: [], message: "form" },
      ]),
      { a: "one", form: "form" },
    );
  });

  it("statusChangeSchema validates the dialog input", () => {
    assert.ok(statusChangeSchema.safeParse({ status: "EXITED", dateOfLeaving: "2026-12-31" }).success);
    assert.ok(!statusChangeSchema.safeParse({ status: "GONE" }).success);
    assert.ok(!statusChangeSchema.safeParse({ status: "EXITED", dateOfLeaving: "31/12/2026" }).success);
    assert.equal(statusChangeSchema.parse({ status: "ACTIVE", dateOfLeaving: "" }).dateOfLeaving, undefined);
  });
});
