import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { announcementSchema, canManageAnnouncements } from "./schema";

describe("announcements", () => {
  it("lets Admin and HR manage notices, and not Staff or Finance", () => {
    assert.equal(canManageAnnouncements("ADMIN"), true);
    assert.equal(canManageAnnouncements("HR"), true);
    assert.equal(canManageAnnouncements("STAFF"), false);
    assert.equal(canManageAnnouncements("FINANCE"), false);
  });

  it("accepts a normal notice and rejects a short title", () => {
    const ok = announcementSchema.safeParse({ title: "  Office closed  ", body: "The office is closed on Friday.", isPinned: true, isPublished: true });
    assert.equal(ok.success, true);
    if (ok.success) assert.equal(ok.data.title, "Office closed");
    assert.equal(announcementSchema.safeParse({ title: "Hi", body: "Too short title", isPinned: false, isPublished: true }).success, false);
  });
});
