import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { absoluteUrl, escapeHtml, renderEmail, sanitizeSubject } from "./email-template";

const base = { title: "Approval needed: Leave", body: "Asha sent a request.\n\nPlease decide soon.", appUrl: "https://team.solidcam.in/", recipientName: "Priya Nair" };

describe("renderEmail", () => {
  it("builds branded HTML and a plain text version with the same content", () => {
    const mail = renderEmail({ ...base, linkPath: "/modules/approvals/abc" });
    assert.equal(mail.subject, "Approval needed: Leave");
    assert.match(mail.html, /SolidCAM/);
    assert.match(mail.html, /Hello Priya,/);
    assert.match(mail.html, /href="https:\/\/team\.solidcam\.in\/modules\/approvals\/abc"/);
    assert.match(mail.text, /Hello Priya,/);
    assert.match(mail.text, /Asha sent a request\./);
    assert.match(mail.text, /https:\/\/team\.solidcam\.in\/modules\/approvals\/abc/);
    assert.doesNotMatch(mail.text, /<[a-z]/i);
  });
  it("escapes HTML in titles and bodies", () => {
    const mail = renderEmail({ ...base, title: "<script>alert(1)</script>", body: 'Click <a href="x">here</a> & "there"' });
    assert.doesNotMatch(mail.html, /<script>alert/);
    assert.match(mail.html, /&lt;script&gt;/);
    assert.match(mail.html, /&lt;a href=&quot;x&quot;&gt;/);
    assert.match(mail.html, /&amp;/);
  });
  it("drops links that are not internal portal paths", () => {
    for (const linkPath of ["https://evil.example", "//evil.example", "javascript:alert(1)"]) {
      const mail = renderEmail({ ...base, linkPath });
      assert.doesNotMatch(mail.html, /evil\.example|javascript:/);
      assert.doesNotMatch(mail.text, /evil\.example|javascript:/);
    }
  });
  it("works without a link or a name", () => {
    const mail = renderEmail({ title: "Hi", body: "Body", appUrl: "http://localhost:3000" });
    assert.match(mail.text, /^Hello,/);
    assert.doesNotMatch(mail.html, /<a /);
  });
  it("keeps the subject on one line", () => {
    const mail = renderEmail({ ...base, title: "Line one\r\nBcc: attacker@example.com" });
    assert.doesNotMatch(mail.subject, /[\r\n]/);
  });
});

describe("helpers", () => {
  it("escapes the five dangerous characters", () => {
    assert.equal(escapeHtml(`<>&"'`), "&lt;&gt;&amp;&quot;&#39;");
  });
  it("sanitises subjects", () => {
    assert.equal(sanitizeSubject("  a\r\nb  "), "a b");
    assert.equal(sanitizeSubject("x".repeat(300)).length, 200);
  });
  it("joins the app address and the path without doubling slashes", () => {
    assert.equal(absoluteUrl("https://team.solidcam.in/", "/modules/x"), "https://team.solidcam.in/modules/x");
    assert.equal(absoluteUrl("https://team.solidcam.in", "https://evil.example"), null);
  });
});
