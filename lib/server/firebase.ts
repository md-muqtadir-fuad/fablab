import { applicationDefault, cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

let app: App | undefined;

function jsonConfig(name: "FIREBASE_CONFIG" | "FIREBASE_WEBAPP_CONFIG") {
  const value = process.env[name];
  if (!value?.trim().startsWith("{")) return {} as Record<string, string>;
  try { return JSON.parse(value) as Record<string, string>; } catch { return {} as Record<string, string>; }
}

const systemConfig = () => ({ ...jsonConfig("FIREBASE_CONFIG"), ...jsonConfig("FIREBASE_WEBAPP_CONFIG") });

function projectId() {
  return process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT || systemConfig().projectId;
}

export function firebaseConfigured() {
  return Boolean(projectId());
}

export function firebaseApp() {
  if (app) return app;
  const existing = getApps()[0];
  if (existing) return (app = existing);
  const id = projectId();
  if (!id) throw new Error("Firebase is not configured. Set FIREBASE_PROJECT_ID.");

  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  app = initializeApp({
    projectId: id,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || systemConfig().storageBucket,
    credential: clientEmail && privateKey
      ? cert({ projectId: id, clientEmail, privateKey })
      : applicationDefault(),
  });
  return app;
}

export const firebaseAuth = () => getAuth(firebaseApp());
export const firestore = () => getFirestore(firebaseApp());
export const firebaseWebApiKey = () => process.env.FIREBASE_WEB_API_KEY || systemConfig().apiKey;
export const firebaseBucket = () => {
  const name = process.env.FIREBASE_STORAGE_BUCKET || systemConfig().storageBucket;
  if (!name) throw new Error("Firebase Storage is not configured. Set FIREBASE_STORAGE_BUCKET.");
  return getStorage(firebaseApp()).bucket(name);
};
