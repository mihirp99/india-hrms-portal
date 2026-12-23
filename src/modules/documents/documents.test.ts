import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canManageDocuments, canViewDocument, rolesWhoCanDownload } from "./rules";
import {
  documentInputSchema,
  formatByteSize,
  parseListFilter,
  parseSearch,
  storedFileNameFor,
  validateDocumentUpload,
} from "./schema";

describe("documentInputSchema", () => {
  it("accepts a title, category and visibility", () => {
    const parsed = documentInputSchema.parse({
      title: "  Leave form  ",
      description: "  Print and sign  ",
      category: "FORM",
      visibility: "EVERYONE",
    });
    assert.equal(parsed.title, "Leave form");
    assert.equal(parsed.description, "Print and sign");
  });

  it("turns an empty description into null", () => {
    const parsed = documentInputSchema.parse({ title: "Handbook", description: "   ", category: "HANDBOOK", visibility: "ADMIN_HR" });
    assert.equal(parsed.description, null);
  });

  it("rejects a short title", () => {
    const result = documentInputSchema.safeParse({ title: "A", description: "", category: "OTHER", visibility: "EVERYONE" });
    assert.equal(result.success, false);
  });
});

describe("validateDocumentUpload", () => {
  it("accepts a PDF with the right magic bytes", () => {
    const bytes = Buffer.from("%PDF-1.1");
    assert.equal(validateDocumentUpload({ fileName: "form.pdf", byteSize: bytes.length, bytes }), null);
  });

  it("rejects a renamed file", () => {
    const bytes = Buffer.from("not a pdf");
    assert.match(validateDocumentUpload({ fileName: "form.pdf", byteSize: bytes.length, bytes }) ?? "", /does not look/);
  });

  it("rejects unknown extensions", () => {
    assert.match(validateDocumentUpload({ fileName: "notes.txt", byteSize: 12 }) ?? "", /PDF, Word/);
  });

  it("rejects files over 10 MB", () => {
    assert.match(validateDocumentUpload({ fileName: "big.pdf", byteSize: 11 * 1024 * 1024 }) ?? "", /10 MB/);
  });
});

describe("helpers", () => {
  it("builds a stored file name from the id and extension", () => {
    assert.equal(storedFileNameFor("abc", "Leave Form.PDF"), "abc.pdf");
  });

  it("formats sizes and parses filters", () => {
    assert.equal(formatByteSize(500), "500 B");
    assert.equal(parseListFilter("forms"), "forms");
    assert.equal(parseListFilter(undefined), "all");
    assert.equal(parseSearch("  leave   form "), "leave form");
  });
});

describe("visibility rules", () => {
  it("lets Admin and HR manage and see hidden files", () => {
    assert.equal(canManageDocuments("HR"), true);
    assert.equal(canManageDocuments("STAFF"), false);
    assert.equal(canViewDocument("HR", "ADMIN_HR", false), true);
    assert.equal(canViewDocument("STAFF", "EVERYONE", false), false);
  });

  it("applies the simple access rules", () => {
    assert.equal(canViewDocument("STAFF", "EVERYONE", true), true);
    assert.equal(canViewDocument("STAFF", "ADMIN_HR", true), false);
    assert.equal(canViewDocument("FINANCE", "ADMIN_HR_FINANCE", true), true);
    assert.equal(canViewDocument("STAFF", "ADMIN_HR_FINANCE", true), false);
    assert.deepEqual(rolesWhoCanDownload("ADMIN_HR"), ["SUPER_ADMIN", "ADMIN", "HR"]);
  });
});
