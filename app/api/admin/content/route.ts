import { revalidatePath, revalidateTag } from "next/cache";
import { currentUser, isAdmin } from "@/lib/server/auth";
import { isPageKey, savePageContent, validatePageContent } from "@/lib/server/content";
import { body, checkOrigin, failure, HttpError } from "@/lib/server/http";

const routes: Record<string, string> = { "research-themes": "/research/themes" };

export async function PUT(request: Request) {
  try {
    checkOrigin(request);
    const user = await currentUser();
    if (!isAdmin(user) || !user) throw new HttpError(403, "Staff access required.");
    const data = await body(request, 60_000);
    const page = typeof data.page === "string" ? data.page : "";
    if (!isPageKey(page)) throw new HttpError(400, "Choose a valid page.");
    await savePageContent(page, validatePageContent(data.content), user.email);
    revalidateTag("site-pages");
    revalidatePath(routes[page] || `/${page}`);
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
