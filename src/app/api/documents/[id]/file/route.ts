import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { withModule } from "@/lib/auth/api";
import { getDocumentForFile } from "@/modules/documents/queries";
import { documentAbsolutePath } from "@/modules/documents/storage";

type RouteContext = { params: Promise<{ id: string }> };

/** Streams an HR document. Hidden or restricted files return 404 for people who may not download them. */
export const GET = withModule("documents", async (user, _request, context: RouteContext) => {
  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Unknown document." }, { status: 404 });
  }

  const doc = await getDocumentForFile(id, user);
  if (!doc) return NextResponse.json({ error: "You do not have access to this file." }, { status: 404 });

  const filePath = documentAbsolutePath(doc.storedFileName);
  let size: number;
  try {
    size = (await stat(filePath)).size;
  } catch {
    return NextResponse.json({ error: "The file is missing. Ask HR to upload it again." }, { status: 404 });
  }

  const stream = createReadStream(filePath);
  const body = Readable.toWeb(stream) as unknown as BodyInit;
  const headers = new Headers({
    "Content-Type": doc.contentType || "application/octet-stream",
    "Content-Length": String(size),
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Disposition": `attachment; filename="${sanitizeFileName(doc.originalFileName)}"`,
  });

  return new NextResponse(body, { status: 200, headers });
});

function sanitizeFileName(name: string): string {
  return name.replace(/[^\w.\- ()[\]]+/g, "_").trim() || "document";
}
