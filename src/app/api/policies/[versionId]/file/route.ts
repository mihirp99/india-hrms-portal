import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { withModule } from "@/lib/auth/api";
import { getPolicyVersionForFile } from "@/modules/policies/queries";
import { policyPdfAbsolutePath } from "@/modules/policies/storage";

type RouteContext = { params: Promise<{ versionId: string }> };

/** Streams a policy PDF. Drafts are Admin/HR only. Never put these files under public/. */
export const GET = withModule("policies", async (user, request, context: RouteContext) => {
  const { versionId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(versionId)) {
    return NextResponse.json({ error: "Unknown policy version." }, { status: 404 });
  }

  const version = await getPolicyVersionForFile(versionId, user);
  if (!version) return NextResponse.json({ error: "You do not have access to this file." }, { status: 404 });

  const filePath = policyPdfAbsolutePath(version.policyId, version.id);
  let size: number;
  try {
    size = (await stat(filePath)).size;
  } catch {
    return NextResponse.json({ error: "The PDF file is missing. Ask HR to upload it again." }, { status: 404 });
  }

  const download = new URL(request.url).searchParams.get("download") === "1";
  const stream = createReadStream(filePath);
  const body = Readable.toWeb(stream) as unknown as BodyInit;

  const headers = new Headers({
    "Content-Type": version.contentType || "application/pdf",
    "Content-Length": String(size),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${sanitizeFileName(version.originalFileName)}"`,
  });

  return new NextResponse(body, { status: 200, headers });
});

function sanitizeFileName(name: string): string {
  const base = name.replace(/[^\w.\- ()[\]]+/g, "_").trim() || "policy.pdf";
  return base.endsWith(".pdf") || base.endsWith(".PDF") ? base : `${base}.pdf`;
}
