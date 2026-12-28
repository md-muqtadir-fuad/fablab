import { cookies } from "next/headers";
import { firebaseAuth, firebaseWebApiKey } from "./firebase";
import { getUser, saveUser, type User } from "./data";
import { HttpError } from "./http-error";

export const cookieName = "fablab_session";
const sessionLength = 7 * 24 * 60 * 60 * 1000;

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return null;
  try {
    const decoded = await firebaseAuth().verifySessionCookie(token, true);
    return {
      id: decoded.uid,
      name: typeof decoded.name === "string" ? decoded.name : decoded.email?.split("@")[0] || "Member",
      email: decoded.email || "",
      admin: decoded.admin === true,
    };
  } catch {
    return null;
  }
}

export function isAdmin(user: User | null) {
  return Boolean(user?.admin === true && (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map(value => value.trim().toLowerCase())
    .filter(Boolean)
    .includes(user.email.toLowerCase()));
}

export async function createSession(idToken: string) {
  const sessionCookie = await firebaseAuth().createSessionCookie(idToken, { expiresIn: sessionLength });
  (await cookies()).set(cookieName, sessionCookie, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE !== "false",
    path: "/",
    maxAge: sessionLength / 1000,
  });
}

export async function clearSession() {
  (await cookies()).delete(cookieName);
}

export async function registerFirebaseUser(email: string, password: string, name: string) {
  if (isAdmin({ id: "", email, name })) throw new HttpError(403, "Staff accounts must be created by the site administrator.");
  try {
    const record = await firebaseAuth().createUser({ email, password, displayName: name });
    const user = { id: record.uid, name, email };
    try {
      await saveUser(user);
    } catch (error) {
      await firebaseAuth().deleteUser(record.uid);
      throw error;
    }
    return user;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "auth/email-already-exists") throw new HttpError(409, "An account already exists for this email. Sign in instead.");
    if (code === "auth/invalid-password") throw new HttpError(400, "Password must contain 12–128 characters.");
    throw error;
  }
}

export async function passwordIdToken(email: string, password: string) {
  const apiKey = firebaseWebApiKey();
  if (!apiKey) throw new Error("Firebase Authentication is not configured. Set FIREBASE_WEB_API_KEY.");
  const emulator = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const base = emulator ? `http://${emulator}/identitytoolkit.googleapis.com` : "https://identitytoolkit.googleapis.com";
  const response = await fetch(`${base}/v1/accounts:signInWithPassword?key=${encodeURIComponent(apiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
    cache: "no-store",
  });
  const result = await response.json() as { idToken?: string; localId?: string; displayName?: string };
  if (!response.ok || !result.idToken || !result.localId) throw new HttpError(401, "Email or password is incorrect.");
  const existing = await getUser(result.localId);
  if (!existing) await saveUser({ id: result.localId, email, name: result.displayName || email.split("@")[0] });
  return result.idToken;
}
