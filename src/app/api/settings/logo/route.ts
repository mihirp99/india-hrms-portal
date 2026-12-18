import { readFile } from "node:fs/promises";
import { NextResponse } from "next/server";
import { getCompanyLogoFile } from "@/modules/settings/queries";
import { logoAbsolutePath } from "@/modules/settings/storage";

/**
 * The company logo is not confidential: the sign-in page shows it before anyone logs in.
 * Only the current logo is served. A missing logo is a 404 so the page can fall back.
 */
export async function GET() {
  const logo = await getCompanyLogoFile();
  if (!logo) return NextResponse.json({ error: "No company logo." }, { status: 404 });
  const filePath = logoAbsolutePath(logo.storedName);
  if (!filePath) return NextResponse.json({ error: "No company logo." }, { status: 404 });

  try {
    const bytes = await readFile(filePath);
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": logo.contentType,
        "Content-Length": String(bytes.length),
        "Cache-Control": "public, max-age=60",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "The company logo file is missing. Upload it again." }, { status: 404 });
  }
}
