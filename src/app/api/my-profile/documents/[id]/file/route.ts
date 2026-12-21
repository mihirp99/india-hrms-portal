import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/dal";
import { auditDocumentOpen, documentAccess } from "@/modules/my-profile/documents";
import { getProfileDocumentForFile } from "@/modules/my-profile/queries";
import { profileDocumentAbsolutePath } from "@/modules/my-profile/storage";

type RouteContext = { params: Promise<{ id: string }> };

/** Streams one statutory file after checking that the viewer owns it or may review employee documents. */
export async function GET(request: Request, context: RouteContext) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  if (user.mustChangePassword) return NextResponse.json({ error: "Change your temporary password first." }, { status: 403 });

  const { id } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "Unknown document." }, { status: 404 });

  const doc = await getProfileDocumentForFile(id);
  if (!doc || !(await documentAccess(user, doc.employeeId))) {
    return NextResponse.json({ error: "You do not have access to this file." }, { status: 404 });
  }

  const filePath = profileDocumentAbsolutePath(doc.storedName);
  let size: number;
  try {
    size = (await stat(filePath)).size;
  } catch {
    return NextResponse.json({ error: "The file is missing. Upload it again." }, { status: 404 });
  }

  const download = new URL(request.url).searchParams.get("download") === "1";
  await auditDocumentOpen(user, doc.employeeId, doc.kind, download);

  const stream = createReadStream(filePath);
  const body = Readable.toWeb(stream) as unknown as BodyInit;
  const safeName = doc.originalName.replace(/[^\w.\- ()[\]]+/g, "_").trim() || "document";
  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": doc.contentType || "application/octet-stream",
      "Content-Length": String(size),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${safeName}"`,
    },
  });
}
