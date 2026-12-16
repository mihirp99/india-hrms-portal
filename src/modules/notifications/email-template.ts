/**
 * The SolidCAM-branded email layout (plain HTML tables with inline styles, which every mail client understands)
 * and the matching plain-text version. Pure functions: no sending, no database.
 * Never pass passwords or tokens into an email. Temporary passwords are only ever shown to the Admin on screen.
 */

import { sanitizeLinkPath } from "./links";

export interface EmailContent {
  /** Short headline inside the email. */
  title: string;
  /** Plain text paragraphs separated by blank lines. */
  body: string;
  /** Internal portal path, turned into a button. Invalid paths are dropped. */
  linkPath?: string | null;
  /** Text of the button. */
  linkLabel?: string;
  /** Public address of the portal, for example https://team.solidcam.in */
  appUrl: string;
  /** Recipient name for the greeting. */
  recipientName?: string | null;
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

const RED = "#d31a22";
const BLACK = "#1d1d1b";
const PAPER = "#f7f4ef";

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** A subject is one line: line breaks would let text smuggle in extra mail headers. */
export function sanitizeSubject(subject: string): string {
  return subject.replace(/[\r\n\u2028\u2029]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
}

export function absoluteUrl(appUrl: string, linkPath: string | null | undefined): string | null {
  const path = sanitizeLinkPath(linkPath ?? null);
  if (!path) return null;
  return `${appUrl.replace(/\/+$/, "")}${path}`;
}

function firstName(name: string | null | undefined): string | null {
  const first = name?.trim().split(/\s+/)[0];
  return first || null;
}

export function renderEmail(content: EmailContent): RenderedEmail {
  const subject = sanitizeSubject(content.title);
  const url = absoluteUrl(content.appUrl, content.linkPath);
  const label = content.linkLabel?.trim() || "Open in the portal";
  const greeting = firstName(content.recipientName) ? `Hello ${firstName(content.recipientName)},` : "Hello,";
  const paragraphs = content.body
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const text = [greeting, "", ...paragraphs.flatMap((p) => [p, ""]), ...(url ? [`${label}: ${url}`, ""] : []), "SolidCAM India HRMS", "This is an automatic message. Please do not reply to it."].join("\n");

  const htmlParagraphs = paragraphs
    .map((p) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#191916;">${escapeHtml(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const button = url
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 24px;"><tr><td style="background:${RED};border-radius:8px;"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;">${escapeHtml(label)}</a></td></tr></table>`
    : "";

  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:${PAPER};font-family:'Segoe UI',Helvetica,Arial,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:12px;border:1px solid #e8e0d4;overflow:hidden;">
<tr><td style="background:${BLACK};padding:18px 24px;border-bottom:4px solid ${RED};"><span style="font-size:20px;font-weight:700;letter-spacing:0.04em;color:#ffffff;">Solid<span style="color:${RED};">CAM</span></span> <span style="font-size:12px;letter-spacing:0.14em;color:#e3d2ad;margin-left:8px;">INDIA HRMS</span></td></tr>
<tr><td style="padding:28px 24px 8px;">
<h1 style="margin:0 0 16px;font-size:20px;line-height:1.3;color:${BLACK};">${escapeHtml(content.title)}</h1>
<p style="margin:0 0 16px;font-size:15px;color:#191916;">${escapeHtml(greeting)}</p>
${htmlParagraphs}${button}
</td></tr>
<tr><td style="padding:16px 24px;background:#faf7f1;border-top:1px solid #e8e0d4;font-size:12px;line-height:1.5;color:#554f4e;">SolidCAM India HRMS. This is an automatic message, please do not reply to it.</td></tr>
</table></td></tr></table></body></html>`;

  return { subject, text, html };
}
