import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isSafeInternalPath, sanitizeLinkPath } from "./links";

describe("isSafeInternalPath", () => {
  it("accepts internal portal paths", () => {
    for (const p of ["/", "/modules/approvals", "/modules/approvals/3f2b?tab=mine", "/modules/notifications?view=unread&page=2", "/staff#top"]) {
      assert.equal(isSafeInternalPath(p), true, p);
    }
  });
  it("rejects other websites, schemes and protocol-relative links", () => {
    for (const p of ["https://evil.example", "http://evil.example/x", "//evil.example", "///evil.example", "javascript:alert(1)", "data:text/html,x", "mailto:a@b.c", "evil.example/path", "modules/x"]) {
      assert.equal(isSafeInternalPath(p), false, p);
    }
  });
  it("rejects tricks that browsers normalise into external links", () => {
    for (const p of ["/\\evil.example", "/\t/evil.example", "/\n/evil.example", "/ /evil.example", "/\u0000", "/a b", "/\u007f"]) {
      assert.equal(isSafeInternalPath(p), false, JSON.stringify(p));
    }
  });
  it("rejects empty, non-string and very long values", () => {
    assert.equal(isSafeInternalPath(""), false);
    assert.equal(isSafeInternalPath(null), false);
    assert.equal(isSafeInternalPath(undefined), false);
    assert.equal(isSafeInternalPath(42), false);
    assert.equal(isSafeInternalPath(`/${"a".repeat(600)}`), false);
  });
});

describe("sanitizeLinkPath", () => {
  it("returns the path or null", () => {
    assert.equal(sanitizeLinkPath("/modules/leave"), "/modules/leave");
    assert.equal(sanitizeLinkPath("https://evil.example"), null);
    assert.equal(sanitizeLinkPath(null), null);
    assert.equal(sanitizeLinkPath(undefined), null);
  });
});
