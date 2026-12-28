import { currentUser, isAdmin } from "@/lib/server/auth";
import { updateRecordStatus } from "@/lib/server/data";
import { body, checkOrigin, failure, field, HttpError } from "@/lib/server/http";

export async function PATCH(request: Request) {
  try {
    checkOrigin(request);
    if (!isAdmin(await currentUser())) throw new HttpError(403, "Staff access required.");
    const data = await body(request);
    const id = field(data, "id");
    const status = field(data, "status");
    const kind = String(data.kind);
    if (!["approved", "rejected", "completed"].includes(status) || !["bookings", "requests"].includes(kind)) {
      throw new HttpError(400, "Invalid status change.");
    }
    await updateRecordStatus(kind as "bookings" | "requests", id, status);
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
