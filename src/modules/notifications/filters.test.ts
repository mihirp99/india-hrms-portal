import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pageCount, parseNotificationFilters, parseOutboxFilters } from "./filters";
import { notifyInputSchema } from "./schema";

const UID = "11111111-1111-4111-8111-111111111111";

describe("parseNotificationFilters", () => {
  it("defaults to all, page 1", () => {
    assert.deepEqual(parseNotificationFilters({}), { view: "all", page: 1 });
  });
  it("accepts unread and a page number", () => {
    assert.deepEqual(parseNotificationFilters({ view: "unread", page: "3" }), { view: "unread", page: 3 });
  });
  it("ignores junk", () => {
    assert.deepEqual(parseNotificationFilters({ view: "x", page: "-5" }), { view: "all", page: 1 });
    assert.deepEqual(parseNotificationFilters({ page: "99999999" }), { view: "all", page: 1 });
  });
});

describe("parseOutboxFilters", () => {
  it("accepts the four statuses only", () => {
    assert.equal(parseOutboxFilters({ status: "FAILED" }).status, "FAILED");
    assert.equal(parseOutboxFilters({ status: "SENT" }).status, "SENT");
    assert.equal(parseOutboxFilters({ status: "DELETE" }).status, "");
  });
});

describe("pageCount", () => {
  it("is at least one page", () => {
    assert.equal(pageCount(0, 20), 1);
    assert.equal(pageCount(20, 20), 1);
    assert.equal(pageCount(21, 20), 2);
  });
});

describe("notifyInputSchema", () => {
  const ok = { userId: UID, type: "approval.requested", title: "Title", body: "Body" };
  it("accepts one user or a list of users", () => {
    assert.equal(notifyInputSchema.safeParse(ok).success, true);
    assert.equal(notifyInputSchema.safeParse({ ...ok, userId: undefined, userIds: [UID] }).success, true);
  });
  it("needs exactly one of userId and userIds", () => {
    assert.equal(notifyInputSchema.safeParse({ ...ok, userId: undefined }).success, false);
    assert.equal(notifyInputSchema.safeParse({ ...ok, userIds: [UID] }).success, false);
  });
  it("validates the type key, title and body", () => {
    assert.equal(notifyInputSchema.safeParse({ ...ok, type: "Not A Key" }).success, false);
    assert.equal(notifyInputSchema.safeParse({ ...ok, title: "  " }).success, false);
    assert.equal(notifyInputSchema.safeParse({ ...ok, body: "x".repeat(2001) }).success, false);
  });
});
