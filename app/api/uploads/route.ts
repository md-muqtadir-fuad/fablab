import { randomUUID } from "node:crypto";
import { currentUser } from "@/lib/server/auth";
import { saveUpload, type UploadRecord } from "@/lib/server/data";
import { firebaseBucket } from "@/lib/server/firebase";
import { checkOrigin, failure, HttpError, rateLimit, readLimited } from "@/lib/server/http";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const user = await currentUser();
    if (!user) throw new HttpError(401, "Please sign in.");
    await rateLimit(`upload:${user.id}`, 10);
    if (Number(request.headers.get("content-length") || 0) > 11 * 1024 * 1024) throw new HttpError(413, "Maximum file size is 10 MB.");
    const bytes = await readLimited(request, 11 * 1024 * 1024);
    let form: FormData;
    try {
      form = await new Response(new Uint8Array(bytes), { headers: { "Content-Type": request.headers.get("content-type") || "" } }).formData();
    } catch {
      throw new HttpError(400, "Invalid file upload.");
    }
    const file = form.get("file");
    if (!(file instanceof File) || !file.size || file.size > 10 * 1024 * 1024 || !/\.(stl|step|stp|dxf|pdf)$/i.test(file.name)) {
      throw new HttpError(400, "Upload an STL, STEP, DXF or PDF file of up to 10 MB.");
    }
    const id = randomUUID();
    const name = file.name.replace(/[^a-zA-Z0-9._ -]/g, "_").slice(-120);
    const path = `private-uploads/${user.id}/${id}/${name}`;
    const bucketFile = firebaseBucket().file(path);
    await bucketFile.save(Buffer.from(await file.arrayBuffer()), {
      resumable: false,
      metadata: { contentType: "application/octet-stream", cacheControl: "private, no-store" },
    });
    const upload: UploadRecord = { id, user_id: user.id, booking_id: null, name, path, created_at: new Date().toISOString() };
    try {
      await saveUpload(upload);
    } catch (error) {
      await bucketFile.delete({ ignoreNotFound: true });
      throw error;
    }
    return Response.json({ id }, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}
