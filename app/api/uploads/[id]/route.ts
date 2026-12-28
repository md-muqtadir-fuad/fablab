import { currentUser, isAdmin } from "@/lib/server/auth";
import { getUpload } from "@/lib/server/data";
import { firebaseBucket } from "@/lib/server/firebase";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return new Response("Unauthorized", { status: 401 });
  const { id } = await params;
  const upload = await getUpload(id);
  if (!upload || (upload.user_id !== user.id && !isAdmin(user))) return new Response("Not found", { status: 404 });
  try {
    const [content] = await firebaseBucket().file(upload.path).download();
    return new Response(new Uint8Array(content), {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename="${upload.name.replace(/["\\]/g, "_")}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
