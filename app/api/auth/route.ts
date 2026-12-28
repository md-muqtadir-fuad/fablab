import { clearSession, createSession, currentUser, isAdmin, passwordIdToken, registerFirebaseUser } from "@/lib/server/auth";
import { body, checkOrigin, emailField, failure, field, HttpError, rateLimit } from "@/lib/server/http";

export const runtime = "nodejs";

export async function GET() {
  const user = await currentUser();
  return Response.json({ user, admin: isAdmin(user) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    checkOrigin(request);
    await rateLimit("auth:global", 300);
    const data = await body(request);
    const email = emailField(data);
    await rateLimit(`auth:${email}`, 12);
    const password = data.password;
    if (typeof password !== "string" || password.length < 12 || password.length > 128) {
      throw new HttpError(400, "Password must contain 12–128 characters.");
    }
    if (data.mode === "register") {
      await registerFirebaseUser(email, password, field(data, "name", 2, 100));
    } else if (data.mode !== "login") {
      throw new HttpError(400, "Invalid sign-in action.");
    }
    await createSession(await passwordIdToken(email, password));
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request) {
  try {
    checkOrigin(request);
    await clearSession();
    return Response.json({ ok: true });
  } catch (error) {
    return failure(error);
  }
}
