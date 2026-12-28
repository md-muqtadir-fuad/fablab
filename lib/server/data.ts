import { createHash } from "node:crypto";
import { firestore } from "./firebase";
import { HttpError } from "./http-error";

export type User = { id: string; name: string; email: string; admin?: boolean };
export type Booking = {
  id: string; user_id: string; equipment_id: string; date: string; slot: string;
  project: string; organisation: string; material: string; training: string;
  estimate: number; status: string; created_at: string; name?: string; email?: string;
  upload_id?: string; upload_name?: string;
};
export type Enquiry = {
  id: string; user_id?: string | null; subject: string; name: string; email: string;
  organisation: string; details: string; extra: string; status: string; created_at: string;
};
export type UploadRecord = {
  id: string; user_id: string; booking_id: string | null; name: string; path: string; created_at: string;
};

const newest = <T extends { created_at: string }>(rows: T[]) =>
  rows.sort((a, b) => b.created_at.localeCompare(a.created_at));

export async function saveUser(user: User) {
  await firestore().collection("users").doc(user.id).set({ ...user, updated_at: new Date().toISOString() }, { merge: true });
}

export async function getUser(id: string): Promise<User | null> {
  const snapshot = await firestore().collection("users").doc(id).get();
  return snapshot.exists ? snapshot.data() as User : null;
}

export async function occupiedSlots(equipmentId: string, date: string, slots: string[]) {
  if (!slots.length) return new Set<string>();
  const refs = slots.map(slot => firestore().collection("bookingSlots").doc(slotKey(equipmentId, date, slot)));
  const snapshots = await firestore().getAll(...refs);
  return new Set(snapshots.filter(snapshot => snapshot.exists).map(snapshot => String(snapshot.data()?.slot)));
}

function slotKey(equipmentId: string, date: string, slot: string) {
  return createHash("sha256").update(`${equipmentId}|${date}|${slot}`).digest("hex");
}

export async function createBooking(booking: Booking, uploadId?: string) {
  const database = firestore();
  const bookingRef = database.collection("bookings").doc(booking.id);
  const slotRef = database.collection("bookingSlots").doc(slotKey(booking.equipment_id, booking.date, booking.slot));
  const uploadRef = uploadId ? database.collection("uploads").doc(uploadId) : null;

  await database.runTransaction(async transaction => {
    const slotSnapshot = await transaction.get(slotRef);
    if (slotSnapshot.exists) throw new HttpError(409, "Someone just reserved that slot. Choose another time.");
    const uploadSnapshot = uploadRef ? await transaction.get(uploadRef) : null;
    if (uploadSnapshot && (!uploadSnapshot.exists || uploadSnapshot.data()?.user_id !== booking.user_id || uploadSnapshot.data()?.booking_id)) {
      throw new HttpError(400, "The attachment is unavailable. Upload it again.");
    }
    const upload = uploadSnapshot?.data() as UploadRecord | undefined;
    transaction.create(slotRef, { booking_id: booking.id, equipment_id: booking.equipment_id, date: booking.date, slot: booking.slot });
    transaction.create(bookingRef, upload ? { ...booking, upload_id: upload.id, upload_name: upload.name } : booking);
    if (uploadRef) transaction.update(uploadRef, { booking_id: booking.id });
  });
}

export async function getBooking(id: string) {
  const snapshot = await firestore().collection("bookings").doc(id).get();
  return snapshot.exists ? snapshot.data() as Booking : null;
}

export async function cancelBooking(id: string, userId: string) {
  const database = firestore();
  const reference = database.collection("bookings").doc(id);
  await database.runTransaction(async transaction => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists || snapshot.data()?.user_id !== userId) throw new HttpError(404, "Booking not found.");
    const booking = snapshot.data() as Booking;
    if (!["pending", "approved"].includes(booking.status)) throw new HttpError(409, "This booking is already closed.");
    transaction.update(reference, { status: "cancelled" });
    transaction.delete(database.collection("bookingSlots").doc(slotKey(booking.equipment_id, booking.date, booking.slot)));
  });
}

export async function createEnquiry(enquiry: Enquiry) {
  await firestore().collection("requests").doc(enquiry.id).create(enquiry);
}

export async function userRecords(userId: string) {
  const database = firestore();
  const [bookingSnapshots, requestSnapshots] = await Promise.all([
    database.collection("bookings").where("user_id", "==", userId).limit(500).get(),
    database.collection("requests").where("user_id", "==", userId).limit(500).get(),
  ]);
  return {
    bookings: newest(bookingSnapshots.docs.map(document => document.data() as Booking)),
    requests: newest(requestSnapshots.docs.map(document => document.data() as Enquiry)),
  };
}

export async function allRecords() {
  const database = firestore();
  const [bookingSnapshots, requestSnapshots] = await Promise.all([
    database.collection("bookings").orderBy("created_at", "desc").limit(500).get(),
    database.collection("requests").orderBy("created_at", "desc").limit(500).get(),
  ]);
  return {
    bookings: bookingSnapshots.docs.map(document => document.data() as Booking),
    requests: requestSnapshots.docs.map(document => document.data() as Enquiry),
  };
}

export async function updateRecordStatus(kind: "bookings" | "requests", id: string, status: string) {
  const database = firestore();
  const reference = database.collection(kind).doc(id);
  await database.runTransaction(async transaction => {
    const snapshot = await transaction.get(reference);
    if (!snapshot.exists) throw new HttpError(404, "Record not found.");
    const row = snapshot.data() as Booking | Enquiry;
    if ((status === "completed" && row.status !== "approved") || (status !== "completed" && row.status !== "pending")) {
      throw new HttpError(409, "The request status changed. Refresh and try again.");
    }
    if (kind === "bookings") {
      const booking = row as Booking;
      if (status === "approved" && new Date(`${booking.date}T${booking.slot.slice(0, 5)}:00+06:00`).getTime() < Date.now()) {
        throw new HttpError(409, "This session has already passed. Reject the request and ask the member to rebook.");
      }
      if (status === "rejected" || status === "completed") {
        transaction.delete(database.collection("bookingSlots").doc(slotKey(booking.equipment_id, booking.date, booking.slot)));
      }
    }
    transaction.update(reference, { status });
  });
}

export async function saveUpload(upload: UploadRecord) {
  await firestore().collection("uploads").doc(upload.id).create(upload);
}

export async function getUpload(id: string) {
  const snapshot = await firestore().collection("uploads").doc(id).get();
  return snapshot.exists ? snapshot.data() as UploadRecord : null;
}
