import { createHash } from "node:crypto";
import { firestore } from "./firebase";
import { HttpError } from "./http-error";
export { HttpError } from "./http-error";

export function checkOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(process.env.APP_URL || request.url).origin) {
    throw new HttpError(403, "Request origin was not accepted. Refresh the page and try again.");
  }
}

export async function rateLimit(key: string, limit = 20) {
  const now = Date.now();
  const reference = firestore().collection("_rateLimits").doc(createHash("sha256").update(key).digest("hex"));
  const count = await firestore().runTransaction(async transaction => {
    const snapshot = await transaction.get(reference);
    const previous = snapshot.data() as { count?: number; expires?: number } | undefined;
    const expired = !previous?.expires || previous.expires < now;
    const next = expired ? 1 : (previous.count || 0) + 1;
    transaction.set(reference, { count: next, expires: expired ? now + 15 * 60_000 : previous.expires });
    return next;
  });
  if (count > limit) throw new HttpError(429, "Too many attempts. Please try again in 15 minutes.");
}

export async function body(request: Request, limit = 30_000) {
  const text = new TextDecoder().decode(await readLimited(request, limit));
  try {
    const value = JSON.parse(text);
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    return value as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "Invalid request body.");
  }
}

export async function readLimited(request: Request, limit: number) {
  if (Number(request.headers.get("content-length") || 0) > limit) throw new HttpError(413, "Request is too large.");
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError(400, "A request body is required.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new HttpError(413, "Request is too large.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export function field(data: Record<string, unknown>, key: string, min = 1, max = 200) {
  const value = data[key];
  if (typeof value !== "string" || value.trim().length < min || value.trim().length > max) {
    throw new HttpError(400, `Please provide a valid ${key} (${min}–${max} characters).`);
  }
  return value.trim();
}

export function emailField(data: Record<string, unknown>) {
  const value = field(data, "email", 3, 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw new HttpError(400, "Enter a valid email address.");
  return value;
}

export function failure(error: unknown) {
  if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
  console.error("Request failed", error);
  return Response.json({ error: "We could not save your changes. Please try again." }, { status: 500 });
}
