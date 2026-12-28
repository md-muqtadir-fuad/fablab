import { randomUUID } from "node:crypto";
import { currentUser } from "@/lib/server/auth";
import { createEnquiry, type Enquiry } from "@/lib/server/data";
import { body, checkOrigin, emailField, failure, field, HttpError, rateLimit } from "@/lib/server/http";
import { courses, subjects, validDate } from "@/lib/booking";

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    await rateLimit("requests:global", 300);
    const data = await body(request);
    const name = field(data, "name", 2, 100);
    const email = emailField(data);
    const subject = field(data, "subject");
    const organisation = field(data, "organisation", 2);
    const details = field(data, "details", 20, 5000);
    await rateLimit(`request:${email}`, 10);
    if (!subjects.includes(subject) || data.consent !== true) throw new HttpError(400, "Select a valid request and agree to be contacted.");
    const extra: Record<string, string> = {};
    if (subject === "Training registration") {
      extra.course = field(data, "course");
      if (!courses.includes(extra.course)) throw new HttpError(400, "Choose a training course.");
    }
    if (subject === "Visit request") {
      extra.date = field(data, "date");
      extra.visitors = field(data, "visitors");
      if (!validDate(extra.date) || !/^\d+$/.test(extra.visitors) || Number(extra.visitors) < 1 || Number(extra.visitors) > 50) {
        throw new HttpError(400, "Choose an open day within the next 90 days and a group of 1–50 visitors.");
      }
    }
    const user = await currentUser();
    const id = `REQ-${randomUUID()}`;
    const enquiry: Enquiry = {
      id, user_id: user?.id || null, subject, name, email, organisation, details,
      extra: JSON.stringify(extra), status: "pending", created_at: new Date().toISOString(),
    };
    await createEnquiry(enquiry);
    return Response.json({ id, status: "pending" }, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}
