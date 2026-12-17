import { anonReader } from './public';
import { SITE_URL, absoluteUrl } from './seo-config';
import { SEO_ROUTES, type RouteKey } from './seo-routes';
import { pageUrlPath } from './page-spec';
import { PAGES_DEFAULT } from './pages-defaults';
import { POSTS_DEFAULT } from './blog-defaults';
import { isLive, type CmsStatus } from './types';

// The list of pages for search engines (/sitemap-pages.xml, announced by /sitemap.xml). It is built from what is live right now:
// the fixed pages, solution pages, industries, blog posts and CMS pages. Unpublished, scheduled-for-later, archived and
// "hide from search engines" pages are left out.

export type SitemapEntry = { loc: string; lastmod?: string };
type Row = { status: CmsStatus; scheduled_at: string | null; updated_at: string | null };
export type SitemapInput = {
  /** Fixed pages the SEO screen marks "hide from search engines". */
  noindexRoutes: RouteKey[];
  solutions: (Row & { slug: string })[];
  industries: (Row & { slug: string; card?: { link?: string } | null })[];
  posts: (Row & { slug: string })[];
  pages: (Row & { slug: string })[];
  /** CMS pages marked "hide from search engines". */
  noindexPages: string[];
};

const day = (iso: string | null | undefined) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : undefined);
const latest = (rows: Row[]) => rows.map(r => day(r.updated_at)).filter((d): d is string => !!d).sort().pop();
const internal = (link: unknown): link is string => typeof link === 'string' && /^\/(?!\/)/.test(link);

export function buildEntries(i: SitemapInput): SitemapEntry[] {
  const live = <T extends Row>(rows: T[]) => rows.filter(r => isLive(r.status, r.scheduled_at));
  const posts = live(i.posts);
  const out: SitemapEntry[] = [];
  for (const r of SEO_ROUTES) {
    if (i.noindexRoutes.includes(r.key)) continue;
    out.push({ loc: absoluteUrl(r.path), lastmod: r.key === 'blog' ? latest(posts) : undefined });
  }
  for (const s of live(i.solutions)) out.push({ loc: absoluteUrl(`/${s.slug}`), lastmod: day(s.updated_at) });
  for (const n of live(i.industries)) out.push({ loc: absoluteUrl(internal(n.card?.link) ? n.card!.link! : `/industry-detail?industry=${encodeURIComponent(n.slug)}`), lastmod: day(n.updated_at) });
  for (const p of posts) out.push({ loc: absoluteUrl(`/blog-posts/${p.slug}`), lastmod: day(p.updated_at) });
  for (const p of live(i.pages)) if (!i.noindexPages.includes(p.slug)) out.push({ loc: absoluteUrl(pageUrlPath(p.slug)), lastmod: day(p.updated_at) });
  const seen = new Set<string>();
  return out.filter(e => (seen.has(e.loc) ? false : (seen.add(e.loc), true)));
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
export function toXml(entries: SitemapEntry[]): string {
  const body = entries.map(e => `  <url>\n    <loc>${esc(e.loc)}</loc>${e.lastmod ? `\n    <lastmod>${e.lastmod}</lastmod>` : ''}\n  </url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

/** What to list if the database cannot be read: the fixed pages and the built-in posts and pages. */
export function fallbackEntries(): SitemapEntry[] {
  const row = (slug: string): Row & { slug: string } => ({ slug, status: 'published', scheduled_at: null, updated_at: null });
  return buildEntries({ noindexRoutes: [], solutions: [], industries: [], posts: POSTS_DEFAULT.map(p => row(p.slug)), pages: PAGES_DEFAULT.map(p => row(p.slug)), noindexPages: [] });
}

const TAGS = ['cms:sitemap', 'cms:posts', 'cms:pages', 'cms:solutions', 'cms:industries', 'cms:seo'];

/** Reads everything that is live, as a visitor would. */
export async function loadSitemapEntries(): Promise<SitemapEntry[]> {
  const sb = anonReader(TAGS);
  const cols = 'slug,status,scheduled_at,updated_at';
  const [solutions, industries, posts, pages, seo, doc] = await Promise.all([
    sb.from('cms_solutions').select(cols),
    sb.from('cms_industries').select(`${cols},card`),
    sb.from('cms_posts').select(cols),
    sb.from('cms_pages').select(cols),
    sb.from('cms_seo').select('page_key,noindex').eq('noindex', true),
    sb.from('cms_settings').select('value').eq('key', 'seo_site').maybeSingle(),
  ]);
  const failed = [solutions, industries, posts, pages].find(r => r.error);
  if (failed) { console.error('[cms] sitemap: database unavailable, listing built-in pages only:', failed.error); return fallbackEntries(); }
  const routes = ((doc.data?.value as { routes?: Record<string, { noindex?: boolean }> } | undefined)?.routes) ?? {};
  return buildEntries({
    noindexRoutes: SEO_ROUTES.filter(r => routes[r.key]?.noindex === true).map(r => r.key),
    solutions: (solutions.data ?? []) as SitemapInput['solutions'], industries: (industries.data ?? []) as SitemapInput['industries'],
    posts: (posts.data ?? []) as SitemapInput['posts'], pages: (pages.data ?? []) as SitemapInput['pages'],
    noindexPages: ((seo.data ?? []) as { page_key: string }[]).map(r => r.page_key).filter(k => k.startsWith('p/')).map(k => k.slice(2)),
  });
}

export { SITE_URL };
