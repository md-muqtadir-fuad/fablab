import { unstable_cache } from "next/cache";
import { connection } from "next/server";
import type { PageTemplateProps } from "@/components/content/PageTemplate";
import { defaultPages, pageKeys, type PageKey } from "@/data/content-pages";
import { firebaseConfigured, firestore } from "./firebase";
import { HttpError } from "./http-error";

const pageSet = new Set<string>(pageKeys);

export function isPageKey(value: string): value is PageKey {
  return pageSet.has(value);
}

const cachedPageContent = unstable_cache(async (page: PageKey): Promise<PageTemplateProps> => {
  try {
    const snapshot = await firestore().collection("sitePages").doc(page).get();
    return snapshot.exists ? snapshot.data() as PageTemplateProps : defaultPages[page];
  } catch (error) {
    console.warn(`Using bundled content for ${page}:`, error instanceof Error ? error.message : error);
    return defaultPages[page];
  }
}, ["site-page-content"], { revalidate: 300, tags: ["site-pages"] });

export async function getPageContent(page: PageKey): Promise<PageTemplateProps> {
  await connection();
  if (!firebaseConfigured()) return defaultPages[page];
  return cachedPageContent(page);
}

export async function getAllPageContent() {
  const result = Object.fromEntries(pageKeys.map(page => [page, defaultPages[page]])) as Record<PageKey, PageTemplateProps>;
  if (!firebaseConfigured()) return result;
  const references = pageKeys.map(page => firestore().collection("sitePages").doc(page));
  const snapshots = await firestore().getAll(...references);
  snapshots.forEach((snapshot, index) => {
    if (snapshot.exists) result[pageKeys[index]] = snapshot.data() as PageTemplateProps;
  });
  return result;
}

function text(value: unknown, field: string, max: number, required = true) {
  if (typeof value !== "string" || (required && !value.trim()) || value.length > max) {
    throw new HttpError(400, `Enter a valid ${field}.`);
  }
  return value.trim();
}

function link(value: unknown, field: string) {
  if (!value) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) throw new HttpError(400, `Enter a valid ${field}.`);
  const input = value as Record<string, unknown>;
  const href = text(input.href, `${field} URL`, 500);
  if (!/^\/(?!\/)|^https:\/\//.test(href)) throw new HttpError(400, `${field} must use an internal path or an HTTPS URL.`);
  return { label: text(input.label, `${field} label`, 80), href };
}

export function validatePageContent(value: unknown): PageTemplateProps {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new HttpError(400, "Invalid page content.");
  const input = value as Record<string, unknown>;
  if (!Array.isArray(input.sections) || input.sections.length < 1 || input.sections.length > 12) {
    throw new HttpError(400, "A page needs between 1 and 12 sections.");
  }
  const sections = input.sections.map((section, index) => {
    if (!section || typeof section !== "object" || Array.isArray(section)) throw new HttpError(400, `Section ${index + 1} is invalid.`);
    const row = section as Record<string, unknown>;
    const items = row.items === undefined ? undefined : Array.isArray(row.items)
      ? row.items.map((item, itemIndex) => text(item, `section ${index + 1} item ${itemIndex + 1}`, 300)).slice(0, 12)
      : (() => { throw new HttpError(400, `Section ${index + 1} items are invalid.`); })();
    return {
      title: text(row.title, `section ${index + 1} title`, 120),
      text: text(row.text, `section ${index + 1} text`, 3000),
      ...(items?.length ? { items } : {}),
      ...(row.link ? { link: link(row.link, `section ${index + 1} link`) } : {}),
    };
  });
  return {
    eyebrow: text(input.eyebrow || "Advanced Fabrication Lab", "page label", 80),
    title: text(input.title, "page title", 160),
    intro: text(input.intro, "page introduction", 1000),
    sections,
    ...(input.primary ? { primary: link(input.primary, "primary action") } : {}),
    ...(input.secondary ? { secondary: link(input.secondary, "secondary action") } : {}),
  } as PageTemplateProps;
}

export async function savePageContent(page: PageKey, content: PageTemplateProps, editor: string) {
  await firestore().collection("sitePages").doc(page).set({ ...content, updated_at: new Date().toISOString(), updated_by: editor });
}
