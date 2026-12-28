"use client";

import { useMemo, useState } from "react";
import type { PageTemplateProps } from "@/components/content/PageTemplate";
import { Button } from "@/components/ui/button";
import { pageKeys, type PageKey } from "@/data/content-pages";

type ContentMap = Record<PageKey, PageTemplateProps>;
type Section = PageTemplateProps["sections"][number];

const labels: Record<PageKey, string> = {
  explore: "Explore", make: "Make", learn: "Learn", research: "Research",
  "research-themes": "Research themes", facilities: "Facilities",
  training: "Training", collaborate: "Collaborate", about: "About",
  accessibility: "Accessibility", privacy: "Privacy policy", terms: "Terms of use",
};

const clone = <T,>(value: T): T => JSON.parse(JSON.stringify(value));

export function CmsEditor({ initial, defaults }: { initial: ContentMap; defaults: ContentMap }) {
  const [page, setPage] = useState<PageKey>("about");
  const [pages, setPages] = useState<ContentMap>(() => clone(initial));
  const [savedPages, setSavedPages] = useState<ContentMap>(() => clone(initial));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const content = pages[page];
  const changed = useMemo(() => JSON.stringify(content) !== JSON.stringify(savedPages[page]), [content, savedPages, page]);

  function update(next: PageTemplateProps) {
    setPages(current => ({ ...current, [page]: next }));
    setMessage("");
  }

  function updateSection(index: number, next: Section) {
    update({ ...content, sections: content.sections.map((section, position) => position === index ? next : section) });
  }

  async function save() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ page, content }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to save page.");
      setSavedPages(current => ({ ...current, [page]: clone(content) }));
      setMessage("Published successfully.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to save page.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="mt-16 border-t border-neutral-300 pt-12" aria-labelledby="cms-heading">
    <div className="grid gap-5 md:grid-cols-[1fr_auto] md:items-end">
      <div><p className="eyebrow">Website content</p><h2 id="cms-heading" className="mt-3 text-3xl font-bold text-buet-red-dark">Page editor</h2><p className="mt-3 max-w-2xl text-neutral-600">Update public information pages. Changes publish immediately and remain editable here.</p></div>
      <label className="form-label min-w-56">Page<select className="form-field" value={page} onChange={event => { setPage(event.target.value as PageKey); setMessage(""); }}>{pageKeys.map(key => <option key={key} value={key}>{labels[key]}</option>)}</select></label>
    </div>

    <div className="mt-8 space-y-8 border border-neutral-300 bg-white p-5 sm:p-8">
      <div className="grid gap-5 md:grid-cols-2">
        <label className="form-label">Small page label<input className="form-field" value={content.eyebrow || ""} maxLength={80} onChange={event => update({ ...content, eyebrow: event.target.value })}/></label>
        <label className="form-label">Page title<input className="form-field" value={content.title} maxLength={160} onChange={event => update({ ...content, title: event.target.value })}/></label>
      </div>
      <label className="form-label">Introduction<textarea className="form-field min-h-28" value={content.intro} maxLength={1000} onChange={event => update({ ...content, intro: event.target.value })}/></label>

      <div className="grid gap-5 md:grid-cols-2">
        {(["primary", "secondary"] as const).map(action => <fieldset key={action} className="border border-neutral-200 p-4"><legend className="px-2 text-sm font-bold capitalize">{action} action</legend><div className="grid gap-4 sm:grid-cols-2"><label className="form-label">Label<input className="form-field" value={content[action]?.label || ""} maxLength={80} onChange={event => update({ ...content, [action]: event.target.value || content[action]?.href ? { label: event.target.value, href: content[action]?.href || "/" } : undefined })}/></label><label className="form-label">URL<input className="form-field" value={content[action]?.href || ""} maxLength={500} onChange={event => update({ ...content, [action]: event.target.value || content[action]?.label ? { label: content[action]?.label || "Learn more", href: event.target.value } : undefined })}/></label></div></fieldset>)}
      </div>

      <div className="space-y-5"><div className="flex items-center justify-between gap-4"><h3 className="text-xl font-bold">Page sections</h3><Button type="button" variant="outline" onClick={() => update({ ...content, sections: [...content.sections, { title: "New section", text: "Add the section content." }] })} disabled={content.sections.length >= 12}>Add section</Button></div>
        {content.sections.map((section, index) => <fieldset key={`${page}-${index}`} className="border-l-4 border-l-buet-red border-y border-r border-neutral-200 p-4 sm:p-6"><legend className="px-2 text-sm font-bold">Section {index + 1}</legend><div className="space-y-4">
          <label className="form-label">Heading<input className="form-field" value={section.title} maxLength={120} onChange={event => updateSection(index, { ...section, title: event.target.value })}/></label>
          <label className="form-label">Text<textarea className="form-field min-h-28" value={section.text} maxLength={3000} onChange={event => updateSection(index, { ...section, text: event.target.value })}/></label>
          <label className="form-label">List items <span className="font-normal text-neutral-500">(one per line, optional)</span><textarea className="form-field min-h-24" value={section.items?.join("\n") || ""} onChange={event => updateSection(index, { ...section, items: event.target.value.split("\n").map(value => value.trim()).filter(Boolean) })}/></label>
          <div className="grid gap-4 sm:grid-cols-2"><label className="form-label">External link label<input className="form-field" value={section.link?.label || ""} onChange={event => updateSection(index, { ...section, link: event.target.value || section.link?.href ? { label: event.target.value, href: section.link?.href || "https://" } : undefined })}/></label><label className="form-label">External HTTPS URL<input className="form-field" value={section.link?.href || ""} onChange={event => updateSection(index, { ...section, link: event.target.value || section.link?.label ? { label: section.link?.label || "Learn more", href: event.target.value } : undefined })}/></label></div>
          {content.sections.length > 1 && <Button type="button" variant="outline" onClick={() => update({ ...content, sections: content.sections.filter((_, position) => position !== index) })}>Remove section</Button>}
        </div></fieldset>)}
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-neutral-200 pt-6"><Button type="button" onClick={save} disabled={busy || !changed}>{busy ? "Publishing…" : "Publish changes"}</Button><Button type="button" variant="outline" disabled={busy} onClick={() => update(clone(defaults[page]))}>Restore bundled text</Button>{message && <p role="status" className="text-sm font-semibold text-buet-red-dark">{message}</p>}</div>
    </div>
  </section>;
}
