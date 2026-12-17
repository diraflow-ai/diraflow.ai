import type { Metadata } from 'next';
import type { SupabaseClient } from '@supabase/supabase-js';
import { anonReader, getCmsReader } from './public';
import { fillPage, validatePageDoc, type PageDoc } from './page-spec';
import { PAGES_DEFAULT } from './pages-defaults';
import { metadataFor } from './seo';
import { pageUrlPath } from './page-spec';
import { isLive, type CmsSeo, type CmsStatus } from './types';

// Reader for website pages (Code of Conduct, Privacy / Company Policy Handbook, and pages added in the admin). Same safety design as
// the blog: if the database cannot be read (or the pages migration has not been run) the two built-in pages are used; a page that is
// readable but not live is a 404.

export type PageSeo = Pick<CmsSeo, 'title' | 'description' | 'og_image' | 'canonical_url' | 'noindex'>;
export type PageView = {
  slug: string; title: string; doc: PageDoc; seo: PageSeo | null; status: CmsStatus;
  /** Preview only: this version includes changes that are not published yet. */
  pending: boolean; preview: boolean;
};

type Row = { id: string; slug: string; title: string; content: unknown; status: CmsStatus; scheduled_at: string | null };
const defaultFor = (slug: string) => PAGES_DEFAULT.find(p => p.slug === slug);
const fromDefault = (slug: string, preview: boolean): PageView | null => {
  const d = defaultFor(slug);
  return d ? { slug, title: d.title, doc: d.doc, seo: { title: d.seo.title, description: d.seo.description, og_image: null, canonical_url: null, noindex: false }, status: 'published', pending: false, preview } : null;
};

export async function getDocPage(slug: string): Promise<PageView | null> {
  const tags = ['cms:pages', `cms:page:${slug}`];
  const reader = await getCmsReader(tags);
  const run = (sb: SupabaseClient) => sb.from('cms_pages').select('id,slug,title,content,status,scheduled_at').eq('slug', slug).limit(1);
  let sb = reader.sb; let preview = reader.preview;
  let res = await run(sb);
  if (res.error && preview) { preview = false; sb = anonReader(tags); res = await run(sb); }
  if (res.error) { console.error('[cms] pages unavailable, using built-in pages:', res.error); return fromDefault(slug, preview); }
  const row = (res.data as Row[] | null)?.[0];
  if (!row) return null;
  const live = isLive(row.status, row.scheduled_at);
  if (!preview && !live) return null;

  let title = row.title; let content: unknown = row.content; let seoOverride: PageSeo | null | undefined; let pending = false;
  if (preview) {
    const { data } = await sb.from('cms_page_drafts').select('title,content,seo').eq('page_id', row.id).maybeSingle();
    if (data?.content && validatePageDoc(data.content, { live: true }) === null) {
      title = data.title; content = data.content; pending = true;
      seoOverride = data.seo ? { title: data.seo.title ?? null, description: data.seo.description ?? null, og_image: data.seo.og_image ?? null, canonical_url: data.seo.canonical_url ?? null, noindex: !!data.seo.noindex } : null;
    }
  }
  if (validatePageDoc(content, { live: live || pending }) !== null) return fromDefault(slug, preview);
  let seo: PageSeo | null = null;
  if (seoOverride !== undefined) seo = seoOverride;
  else {
    const { data } = await sb.from('cms_seo').select('title,description,og_image,canonical_url,noindex').eq('page_key', `p/${slug}`).maybeSingle();
    seo = (data as PageSeo | null) ?? null;
  }
  return { slug, title, doc: fillPage(content), seo, status: row.status, pending, preview };
}

/** Browser title, description and sharing details for a page. */
export async function docPageMetadata(slug: string, defaultCanonical?: string): Promise<Metadata> {
  const v = await getDocPage(slug);
  if (!v) return { robots: { index: false, follow: false } };
  const canonical = v.seo?.canonical_url || defaultCanonical;
  return metadataFor({
    title: v.seo?.title || v.title,
    description: v.seo?.description || undefined,
    alternates: canonical ? { canonical } : undefined,
    robots: v.preview || v.seo?.noindex ? { index: false, follow: false } : undefined,
  }, { path: pageUrlPath(slug), image: v.seo?.og_image });
}
