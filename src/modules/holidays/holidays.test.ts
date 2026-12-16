import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { holidaySchema, parseYear } from "./schema";

describe("holiday validation", () => {
  it("accepts a normal holiday and tidies the name", () => {
    const r = holidaySchema.safeParse({ date: "2026-12-25", name: "  Christmas   Day ", isOptional: false });
    assert.equal(r.success && r.data.name, "Christmas Day");
  });

  it("rejects impossible dates and short names with friendly messages", () => {
    const bad = holidaySchema.safeParse({ date: "2026-02-30", name: "Test day", isOptional: false });
    assert.equal(bad.success, false);
    if (!bad.success) assert.match(bad.error.issues[0].message, /valid date/);
    const short = holidaySchema.safeParse({ date: "2026-12-25", name: "X", isOptional: false });
    assert.equal(short.success, false);
    if (!short.success) assert.match(short.error.issues[0].message, /at least 2 characters/);
    assert.equal(holidaySchema.safeParse({ date: "2026-12-25", name: "y".repeat(101), isOptional: true }).success, false);
  });

  it("falls back to the current year for a bad year", () => {
    assert.equal(parseYear("2027", 2026), 2027);
    assert.equal(parseYear("abc", 2026), 2026);
    assert.equal(parseYear("1850", 2026), 2026);
    assert.equal(parseYear(undefined, 2026), 2026);
  });
});
