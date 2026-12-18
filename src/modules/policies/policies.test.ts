import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  acknowledgmentProgress,
  canManagePolicies,
  canViewVersion,
  latestPublishedVersion,
  needsAcknowledgment,
  nextVersionNumber,
} from "./rules";
import { formatByteSize, parseListFilter, policyInputSchema, validatePdfUpload } from "./schema";

describe("policyInputSchema", () => {
  it("accepts a title and optional description", () => {
    const parsed = policyInputSchema.parse({ title: "  Leave policy  ", description: "  Company leave rules  " });
    assert.equal(parsed.title, "Leave policy");
    assert.equal(parsed.description, "Company leave rules");
  });

  it("turns an empty description into null", () => {
    const parsed = policyInputSchema.parse({ title: "Code of conduct", description: "   " });
    assert.equal(parsed.description, null);
  });

  it("rejects a short title", () => {
    const result = policyInputSchema.safeParse({ title: "A", description: "" });
    assert.equal(result.success, false);
  });
});

describe("validatePdfUpload", () => {
  it("accepts a normal PDF", () => {
    assert.equal(validatePdfUpload({ fileName: "handbook.pdf", contentType: "application/pdf", byteSize: 12_000 }), null);
  });

  it("rejects non-PDF names", () => {
    assert.match(validatePdfUpload({ fileName: "notes.docx", contentType: "application/pdf", byteSize: 100 }) ?? "", /PDF/);
  });

  it("rejects files over 10 MB", () => {
    assert.match(validatePdfUpload({ fileName: "big.pdf", contentType: "application/pdf", byteSize: 11 * 1024 * 1024 }) ?? "", /10 MB/);
  });

  it("rejects empty files", () => {
    assert.match(validatePdfUpload({ fileName: "empty.pdf", contentType: "application/pdf", byteSize: 0 }) ?? "", /empty/i);
  });
});

describe("formatByteSize", () => {
  it("formats bytes, KB and MB", () => {
    assert.equal(formatByteSize(500), "500 B");
    assert.equal(formatByteSize(2048), "2.0 KB");
    assert.equal(formatByteSize(5 * 1024 * 1024), "5.0 MB");
  });
});

describe("parseListFilter", () => {
  it("defaults to all", () => {
    assert.equal(parseListFilter(undefined), "all");
    assert.equal(parseListFilter("needs"), "needs");
    assert.equal(parseListFilter("manage"), "manage");
  });
});

describe("latestPublishedVersion", () => {
  it("returns the highest published version", () => {
    const latest = latestPublishedVersion([
      { id: "a", version: 1, status: "PUBLISHED" as const },
      { id: "b", version: 3, status: "DRAFT" as const },
      { id: "c", version: 2, status: "PUBLISHED" as const },
    ]);
    assert.equal(latest?.id, "c");
    assert.equal(latest?.version, 2);
  });

  it("returns null when nothing is published", () => {
    assert.equal(latestPublishedVersion([{ id: "a", version: 1, status: "DRAFT" as const }]), null);
  });
});

describe("nextVersionNumber", () => {
  it("starts at 1 and increments", () => {
    assert.equal(nextVersionNumber([]), 1);
    assert.equal(nextVersionNumber([{ version: 1 }, { version: 4 }]), 5);
  });
});

describe("needsAcknowledgment", () => {
  it("is true only for active policies with an unacked latest version", () => {
    assert.equal(
      needsAcknowledgment({ policyIsActive: true, latestPublishedVersionId: "v2", acknowledgedVersionId: null }),
      true,
    );
    assert.equal(
      needsAcknowledgment({ policyIsActive: true, latestPublishedVersionId: "v2", acknowledgedVersionId: "v1" }),
      true,
    );
    assert.equal(
      needsAcknowledgment({ policyIsActive: true, latestPublishedVersionId: "v2", acknowledgedVersionId: "v2" }),
      false,
    );
    assert.equal(
      needsAcknowledgment({ policyIsActive: false, latestPublishedVersionId: "v2", acknowledgedVersionId: null }),
      false,
    );
    assert.equal(
      needsAcknowledgment({ policyIsActive: true, latestPublishedVersionId: null, acknowledgedVersionId: null }),
      false,
    );
  });
});

describe("acknowledgmentProgress", () => {
  it("computes a plain-English label", () => {
    const p = acknowledgmentProgress(2, 4);
    assert.equal(p.percent, 50);
    assert.equal(p.label, "2 of 4 acknowledged");
    assert.equal(acknowledgmentProgress(0, 0).label, "No active users yet");
  });
});

describe("visibility helpers", () => {
  it("lets Admin and HR manage and see drafts", () => {
    assert.equal(canManagePolicies("ADMIN"), true);
    assert.equal(canManagePolicies("HR"), true);
    assert.equal(canManagePolicies("STAFF"), false);
    assert.equal(canViewVersion("STAFF", "DRAFT"), false);
    assert.equal(canViewVersion("HR", "DRAFT"), true);
    assert.equal(canViewVersion("STAFF", "PUBLISHED"), true);
  });
});
