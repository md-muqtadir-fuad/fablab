// Run through `npm run admin:create` with ADMIN_EMAIL, ADMIN_PASSWORD and ADMIN_NAME in .env.local.
const { applicationDefault, cert, getApps, initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const password = process.env.ADMIN_PASSWORD || "";
const name = (process.env.ADMIN_NAME || "FabLab Staff").trim();
const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
if (!projectId) throw new Error("Set FIREBASE_PROJECT_ID in .env.local.");
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 128) {
  throw new Error("Set ADMIN_EMAIL and ADMIN_PASSWORD (12–128 characters) in .env.local.");
}
const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
const app = getApps()[0] || initializeApp({
  projectId,
  credential: clientEmail && privateKey ? cert({ projectId, clientEmail, privateKey }) : applicationDefault(),
});

(async () => {
  const auth = getAuth(app);
  try {
    await auth.getUserByEmail(email);
    throw new Error("Account already exists. No changes made; reset it from Firebase Authentication if needed.");
  } catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
  }
  const record = await auth.createUser({ email, password, displayName: name });
  await auth.setCustomUserClaims(record.uid, { admin: true });
  await getFirestore(app).collection("users").doc(record.uid).set({ id: record.uid, name, email, updated_at: new Date().toISOString() });
  console.log("Staff account created. Ensure its email is included in ADMIN_EMAILS.");
})().catch(error => { console.error(error.message || error); process.exitCode = 1; });
