import { randomUUID } from "node:crypto";
import { currentUser } from "@/lib/server/auth";
import { createBooking, occupiedSlots, type Booking } from "@/lib/server/data";
import { body, checkOrigin, failure, field, HttpError, rateLimit } from "@/lib/server/http";
import { dateSlots } from "@/lib/booking";
import { mockEquipment } from "@/data/fixtures/equipment";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const date = url.searchParams.get("date") || "";
    const id = url.searchParams.get("equipment") || "";
    const equipment = mockEquipment.find(item => item.id === id);
    if (!equipment) throw new HttpError(404, "Equipment not found.");
    const validSlots = dateSlots(date);
    const occupied = await occupiedSlots(id, date, validSlots);
    return Response.json({
      slots: ["maintenance", "unavailable"].includes(equipment.status)
        ? []
        : validSlots.filter(slot => !occupied.has(slot)),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    const user = await currentUser();
    if (!user) throw new HttpError(401, "Please sign in before booking.");
    await rateLimit(`booking:${user.id}`);
    const data = await body(request);
    const equipmentId = field(data, "equipmentId");
    const date = field(data, "date");
    const slot = field(data, "slot");
    const project = field(data, "project", 3);
    const organisation = field(data, "organisation", 2);
    const material = field(data, "material");
    const training = field(data, "training", 3, 500);
    const equipment = mockEquipment.find(item => item.id === equipmentId);
    if (!equipment) throw new HttpError(404, "Equipment not found.");
    if (["maintenance", "unavailable"].includes(equipment.status)) throw new HttpError(409, "This machine is unavailable for reservations.");
    if (!dateSlots(date).includes(slot)) throw new HttpError(400, "Choose an open date and time within the next 90 days. Bookings start from tomorrow.");
    if (!equipment.supportedMaterials.includes(material) || data.agreement !== true) throw new HttpError(400, "Select an approved material and accept the safety agreement.");
    const id = `FAB-${randomUUID()}`;
    const estimate = equipment.externalRate * 2;
    const booking: Booking = {
      id, user_id: user.id, name: user.name, email: user.email, equipment_id: equipmentId,
      date, slot, project, organisation, material, training, estimate, status: "pending",
      created_at: new Date().toISOString(),
    };
    await createBooking(booking, typeof data.uploadId === "string" && data.uploadId ? data.uploadId : undefined);
    return Response.json({ id, estimate, status: "pending" }, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}
