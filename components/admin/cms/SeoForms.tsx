'use client';
import type { SeoSiteDoc } from '@/lib/cms/catalog-spec';
import { DEFAULT_SHARE_IMAGE } from '@/lib/cms/seo-config';
import { DESC_MAX, DESC_MIN, TITLE_MAX, snippet } from '@/lib/cms/seo-audit';
import { SEO_ROUTES } from '@/lib/cms/seo-routes';
import { AssetInput, TextInput, ToggleInput } from './FormParts';
import './cms.css';

type P = { v: SeoSiteDoc; set: (v: SeoSiteDoc) => void };

/** What a page will look like in search results (title and description cut where search engines usually cut them). */
function Snippet({ title, description, url }: { title: string; description: string; url: string }) {
  const s = snippet(title, description, url);
  return (
    <div className="cms-snippet" aria-label="Search result preview">
      <div className="cms-snippet-url">{s.url}</div>
      <div className="cms-snippet-title">{s.title}</div>
      <div className="cms-snippet-desc">{s.description}</div>
    </div>
  );
}

const hint = (n: number, lo: number | null, hi: number) => (n === 0 ? '' : n > hi ? ` — long, may be cut at about ${hi}` : lo && n < lo ? ' — a bit short' : ' — good length');

/** Admin → Website → SEO → Page settings: one block per fixed page, plus the site-wide default share image. */
export function SeoDocForm({ v, set }: P) {
  const upd = (key: (typeof SEO_ROUTES)[number]['key'], patch: Partial<SeoSiteDoc['routes'][typeof key]>) =>
    set({ ...v, routes: { ...v.routes, [key]: { ...v.routes[key], ...patch } } });
  return (
    <>
      <p className="cms-note">Leave a field empty to keep the text the page has today (shown in grey). Titles and descriptions you enter replace it in search results and in the cards that appear when the page is shared. Blog posts, solutions, industries and added pages have their own search settings in their own editors; the <strong>All pages</strong> tab checks them all.</p>
      <details className="cms-fieldset" open>
        <summary><strong>Site-wide default</strong></summary>
        <AssetInput label="Default share image" value={v.defaults.og_image} onChange={x => set({ ...v, defaults: { ...v.defaults, og_image: x } })}
          hint={`Shown when a page is shared and has no image of its own. Best size 1200×630. Leave empty to use the built-in Diraflow card (${DEFAULT_SHARE_IMAGE}).`} />
      </details>
      {SEO_ROUTES.map(r => {
        const o = v.routes[r.key];
        const title = o.title || r.title; const desc = o.description || r.description;
        return (
          <details className="cms-fieldset" key={r.key}>
            <summary><strong>{r.label}</strong> <small>{r.path}{o.noindex ? ' · hidden from search engines' : ''}{o.title || o.description || o.og_image ? ' · customised' : ''}</small></summary>
            <Snippet title={title} description={desc} url={r.path} />
            <TextInput label={`Title (${[...title].length} characters${hint([...title].length, null, TITLE_MAX)})`} value={o.title} max={120} placeholder={r.title} onChange={x => upd(r.key, { title: x })} />
            <TextInput label={`Description (${[...desc].length} characters${hint([...desc].length, DESC_MIN, DESC_MAX)})`} value={o.description} max={320} multiline rows={2} placeholder={r.description} onChange={x => upd(r.key, { description: x })} />
            <AssetInput label="Share image (optional)" value={o.og_image} onChange={x => upd(r.key, { og_image: x })} hint="Empty uses the site-wide default." />
            <ToggleInput label="Hide this page from search engines" checked={o.noindex} onChange={x => upd(r.key, { noindex: x })} hint="It stays reachable by its address but is asked not to appear in search results, and is left out of the sitemap." />
          </details>
        );
      })}
    </>
  );
}
