import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { withModule } from "@/lib/auth/api";
import { saveOwnProfileDocument } from "@/modules/my-profile/documents";

/** The signed-in employee uploads or replaces one of their own statutory files. */
export const POST = withModule("my-profile", async (user, request) => {
  const form = await request.formData();
  const file = form.get("file");
  const result = await saveOwnProfileDocument(user, form.get("kind"), file instanceof File ? file : null);
  if (result.error) return NextResponse.json({ error: result.error }, { status: 400 });
  revalidatePath("/modules/my-profile");
  return NextResponse.json({ message: result.message });
});
