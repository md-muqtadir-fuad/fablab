import { getPageContent } from "@/lib/server/content";
import type { PageKey } from "@/data/content-pages";
import { PageTemplate } from "./PageTemplate";

export async function ContentPage({ page }: { page: PageKey }) {
  return <PageTemplate {...await getPageContent(page)} />;
}
