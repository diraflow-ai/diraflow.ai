import type { SupabaseClient } from '@supabase/supabase-js';
import { anonReader, getCmsReader } from './public';
import { fillPost, validatePostDoc, type PostDoc } from './blog-spec';
import { POSTS_DEFAULT } from './blog-defaults';
import { isLive, type CmsStatus } from './types';

// Readers for the blog. Same safety design as the other modules: if the database cannot be read (or the blog migration has
// not been run) the seven built-in posts are used, so /blog and every article keep working. An empty result with no error is
// respected (for example, every post was unpublished on purpose).

const TAG = 'cms:posts';

/** What a blog card needs (no article body). */
export type PostSummary = Pick<PostDoc, 'title' | 'excerpt' | 'blurb' | 'category' | 'accent' | 'featured' | 'image' | 'image_alt' | 'author' | 'published_on' | 'read_minutes'> & { slug: string };
export type PostView = { slug: string; doc: PostDoc; status: CmsStatus; /** Preview only: this version includes changes that are not published yet. */ pending: boolean; preview: boolean };

const INDEX_COLS = 'slug,title,excerpt,blurb,category,accent,featured,image,image_alt,author,published_on,read_minutes,status,scheduled_at';
const POST_COLS = 'id,slug,title,excerpt,blurb,category,accent,tags,featured,image,image_alt,author,published_on,read_minutes,related,seo,body,status,scheduled_at';

type Row = { slug: string; status: CmsStatus; scheduled_at: string | null; id?: string } & Record<string, unknown>;
type Res<T> = { data: T[] | null; error: unknown };

const defaultDoc = (slug: string) => POSTS_DEFAULT.find(p => p.slug === slug)?.doc;
const summary = (slug: string, d: PostDoc): PostSummary => ({
  slug, title: d.title, excerpt: d.excerpt, blurb: d.blurb, category: d.category, accent: d.accent, featured: d.featured,
  image: d.image, image_alt: d.image_alt, author: d.author, published_on: d.published_on, read_minutes: d.read_minutes,
});
const newestFirst = (a: { doc: PostDoc }, b: { doc: PostDoc }) => (a.doc.published_on < b.doc.published_on ? 1 : a.doc.published_on > b.doc.published_on ? -1 : 0);
const defaultSummaries = () => [...POSTS_DEFAULT].sort(newestFirst).map(p => summary(p.slug, p.doc));

/** Runs a query as the visitor, or as the signed-in admin in preview mode (falling back to the visitor if the preview token expired). */
async function read<T>(tags: string[], run: (sb: SupabaseClient) => PromiseLike<Res<T>>): Promise<{ rows: T[] | null; preview: boolean; sb: SupabaseClient }> {
  const reader = await getCmsReader(tags);
  let res = await run(reader.sb);
  let preview = reader.preview;
  let sb = reader.sb;
  if (res.error && preview) { preview = false; sb = anonReader(tags); res = await run(sb); }
  if (res.error) { console.error('[cms] blog unavailable, using built-in posts:', res.error); return { rows: null, preview, sb }; }
  return { rows: res.data ?? [], preview, sb };
}

/** Cards for /blog, newest first (the featured one is the first with its flag on). */
export async function getBlogIndex(): Promise<{ posts: PostSummary[]; preview: boolean }> {
  const { rows, preview } = await read<Row>([TAG], sb =>
    sb.from('cms_posts').select(INDEX_COLS).order('published_on', { ascending: false }).order('published_at', { ascending: false, nullsFirst: false }));
  if (!rows) return { posts: defaultSummaries(), preview };
  const posts = rows
    .filter(r => (preview ? r.status !== 'archived' : isLive(r.status, r.scheduled_at)))
    .flatMap(r => {
      const doc = { ...r, body: [] };
      if (validatePostDoc(doc) !== null) { const d = defaultDoc(r.slug); return d ? [summary(r.slug, d)] : []; }
      return [summary(r.slug, fillPost(doc))];
    });
  return { posts, preview };
}

/** One article. In preview an administrator also sees changes that are waiting to be published. */
export async function getPost(slug: string): Promise<PostView | null> {
  const { rows, preview, sb } = await read<Row>([TAG, `cms:post:${slug}`], c => c.from('cms_posts').select(POST_COLS).eq('slug', slug).limit(1));
  if (!rows) { const d = defaultDoc(slug); return d ? { slug, doc: d, status: 'published', pending: false, preview } : null; }
  const row = rows[0];
  if (!row) return null;

  let source: unknown = row;
  let pending = false;
  if (preview && row.id) {
    const { data } = await sb.from('cms_post_drafts').select('content').eq('post_id', row.id).maybeSingle();
    if (data?.content && validatePostDoc(data.content, { live: true }) === null) { source = data.content; pending = true; }
  }
  const live = isLive(row.status, row.scheduled_at);
  if (validatePostDoc(source, { live: live || pending }) !== null) {
    const d = defaultDoc(slug);
    return d ? { slug, doc: d, status: row.status, pending: false, preview } : null;
  }
  return { slug, doc: fillPost(source), status: row.status, pending, preview };
}

/** Up to three other posts to suggest: the ones the author picked, otherwise the newest in the same category, then the newest. */
export function pickRelated(slug: string, doc: Pick<PostDoc, 'related' | 'category'>, all: PostSummary[]): PostSummary[] {
  const others = all.filter(p => p.slug !== slug);
  const chosen = doc.related.flatMap(s => others.find(p => p.slug === s) ?? []);
  if (chosen.length > 0 || doc.related.length > 0) return chosen.slice(0, 3);
  return [...others.filter(p => p.category === doc.category), ...others.filter(p => p.category !== doc.category)].slice(0, 3);
}

/** Slugs to pre-build. Uses the visitor view (works at build time, outside a request). New posts render on demand regardless. */
export async function listPostSlugs(): Promise<string[]> {
  const res = await anonReader([TAG]).from('cms_posts').select('slug,status,scheduled_at');
  if (res.error || !res.data) return POSTS_DEFAULT.map(p => p.slug);
  return (res.data as Pick<Row, 'slug' | 'status' | 'scheduled_at'>[]).filter(r => isLive(r.status, r.scheduled_at)).map(r => r.slug);
}
