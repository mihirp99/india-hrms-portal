import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { companyProfileSchema } from "./schema";
import { logoFileMeta, validateLogoUpload } from "./rules";

const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe("company settings", () => {
  it("accepts a company profile and rejects a bad PIN or website", () => {
    const ok = companyProfileSchema.safeParse({
      companyName: "  SolidCAM India  ",
      legalName: "",
      address: "Pune",
      city: "Pune",
      state: "Maharashtra",
      pinCode: "411001",
      phone: "",
      email: "hr@solidcam.in",
      website: "https://www.solidcam.com",
    });
    assert.equal(ok.success, true);
    if (ok.success) {
      assert.equal(ok.data.companyName, "SolidCAM India");
      assert.equal(ok.data.legalName, null);
    }
    assert.equal(companyProfileSchema.safeParse({ companyName: "SolidCAM India", legalName: "", address: "", city: "", state: "", pinCode: "012345", phone: "", email: "", website: "" }).success, false);
    assert.equal(companyProfileSchema.safeParse({ companyName: "SolidCAM India", legalName: "", address: "", city: "", state: "", pinCode: "", phone: "", email: "", website: "solidcam.com" }).success, false);
  });

  it("accepts a PNG logo and rejects a renamed text file", () => {
    assert.equal(validateLogoUpload({ fileName: "mark.png", byteSize: png.length, bytes: png }), null);
    assert.equal(logoFileMeta("mark.PNG")?.storedName, "logo.png");
    assert.match(validateLogoUpload({ fileName: "mark.png", byteSize: 4, bytes: Uint8Array.from([1, 2, 3, 4]) }) ?? "", /does not look like/);
    assert.match(validateLogoUpload({ fileName: "mark.svg", byteSize: 20 }) ?? "", /PNG, JPG or WebP/);
    assert.match(validateLogoUpload({ fileName: "mark.png", byteSize: 2 * 1024 * 1024, bytes: png }) ?? "", /1 MB/);
  });
});
