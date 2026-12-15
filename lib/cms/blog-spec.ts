// Blog posts: the content blocks, the rules every post must follow, and the validator.
// The same rules are written into the database migration (see supabase/migrations/20261201240000_cms_blog.sql), so the
// website, the admin editor and the database all enforce identical limits. Pure module (no framework imports).
import { isSafeUrl } from './site-config';
import { fillSpec, validateWithSpec, type SpecNode } from './homepage-spec';

// ---- Post document ----------------------------------------------------------------------------------------------------
export type BlockTone = 'note' | 'info';
export type CompareTone = 'good' | 'bad';
export type StepTone = 'neutral' | 'fail' | 'success';
export type OutcomeTone = 'ok' | 'err' | 'info';
export type TraceStep = { tone: StepTone; action: string; note: string; outcome: string; outcome_tone: OutcomeTone };
export type CompareColumn = { tone: CompareTone; label: string; title: string; items: string[] };
export type Block =
  | { type: 'p'; text: string }
  | { type: 'h2' | 'h3'; text: string }
  | { type: 'list'; ordered: boolean; items: string[] }
  | { type: 'quote'; text: string; cite: string }
  | { type: 'callout'; tone: BlockTone; label: string; text: string }
  | { type: 'stats'; items: { num: string; label: string }[] }
  | { type: 'compare'; columns: CompareColumn[] }
  | { type: 'table'; head: string[]; rows: string[][] }
  | { type: 'code'; text: string }
  | { type: 'steps'; label: string; steps: TraceStep[] }
  | { type: 'pillars'; items: { title: string; text: string }[] }
  | { type: 'image'; src: string; alt: string; caption: string };
export type BlockType = Block['type'];

export type PostAuthor = { name: string; role: string; avatar: string };
export type PostSeo = { title: string; description: string; og_title: string; og_description: string; og_image: string };

/** Everything an editor can change on a post (the slug and publishing state are managed separately). */
export type PostDoc = {
  title: string; excerpt: string; blurb: string; category: string; accent: string; tags: string[]; featured: boolean;
  image: string; image_alt: string; author: PostAuthor;
  /** Calendar date shown on the post, YYYY-MM-DD. */
  published_on: string;
  /** Reading time in minutes, or null to work it out from the text. */
  read_minutes: number | null;
  related: string[]; seo: PostSeo; body: Block[];
};

export const DEFAULT_ACCENT = '#d97706';
export const MAX_BLOCKS = 150;

export const BLOCK_LABEL: Record<BlockType, string> = {
  p: 'Paragraph', h2: 'Heading', h3: 'Subheading', list: 'List', quote: 'Quote', callout: 'Callout', stats: 'Number strip',
  compare: 'Two columns', table: 'Table', code: 'Code', steps: 'Step-by-step trace', pillars: 'Numbered points', image: 'Image',
};
export const BLOCK_TYPES = Object.keys(BLOCK_LABEL) as BlockType[];

// ---- Inline formatting -------------------------------------------------------------------------------------------------
// Text inside paragraphs, lists, quotes, callouts and table cells may use **bold**, *italic* and [link text](address).
// Put a backslash before * [ ] or \ to show the character itself. Everything is turned into real elements, never raw HTML,
// so < and > are just characters. A link address must pass the same check as the site's menu links.
export type Inline = string | { b: Inline[] } | { i: Inline[] } | { a: string; t: string };

const LINK_TARGET = /\]\(([^)]*)\)/g;
/** The first link address in the text that is not allowed, or null. Mirrors the database check, which looks at every ](...) pair. */
export function badLinkTarget(s: string): string | null {
  for (const m of s.matchAll(LINK_TARGET)) if (!isSafeUrl(m[1])) return m[1];
  return null;
}

type Tok = { k: 'x'; v: string } | { k: 'm'; v: '**' | '*' } | { k: 'a'; t: string; href: string };
function tokenize(s: string): Tok[] {
  const out: Tok[] = [];
  let buf = '';
  const flush = () => { if (buf) { out.push({ k: 'x', v: buf }); buf = ''; } };
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (c === '\\' && i + 1 < s.length && '\\*[]'.includes(s[i + 1])) { buf += s[i + 1]; i += 2; continue; }
    if (c === '*') { flush(); const dbl = s[i + 1] === '*'; out.push({ k: 'm', v: dbl ? '**' : '*' }); i += dbl ? 2 : 1; continue; }
    if (c === '[') {
      const m = /^\[([^[\]\\]{1,200})\]\(([^()\s]{1,500})\)/.exec(s.slice(i));
      if (m && isSafeUrl(m[2])) { flush(); out.push({ k: 'a', t: m[1], href: m[2] }); i += m[0].length; continue; }
    }
    buf += c; i++;
  }
  flush();
  return out;
}

export function parseInline(s: string): Inline[] {
  type Frame = { mark: '**' | '*' | null; nodes: Inline[] };
  const stack: Frame[] = [{ mark: null, nodes: [] }];
  const top = () => stack[stack.length - 1];
  const text = (v: string) => { const n = top().nodes; if (typeof n[n.length - 1] === 'string') n[n.length - 1] = (n[n.length - 1] as string) + v; else n.push(v); };
  for (const t of tokenize(s)) {
    if (t.k === 'x') text(t.v);
    else if (t.k === 'a') top().nodes.push({ a: t.href, t: t.t });
    else if (top().mark === t.v) {
      const f = stack.pop() as Frame;
      top().nodes.push(f.mark === '**' ? { b: f.nodes } : { i: f.nodes });
    } else stack.push({ mark: t.v, nodes: [] });
  }
  // A marker that never closed is shown as the characters the author typed.
  while (stack.length > 1) {
    const f = stack.pop() as Frame;
    const parent = top();
    parent.nodes.push(f.mark as string, ...f.nodes);
  }
  // Merge neighbouring text pieces created by the repair above.
  const merge = (nodes: Inline[]): Inline[] => nodes.reduce<Inline[]>((acc, n) => {
    if (typeof n === 'string' && typeof acc[acc.length - 1] === 'string') acc[acc.length - 1] = (acc[acc.length - 1] as string) + n;
    else acc.push(typeof n === 'string' || 'a' in n ? n : 'b' in n ? { b: merge(n.b) } : { i: merge(n.i) });
    return acc;
  }, []);
  return merge(stack[0].nodes);
}

/** Text with the formatting marks removed (for reading time, summaries and search). */
export function inlineToPlain(s: string): string {
  const walk = (ns: Inline[]): string => ns.map(n => (typeof n === 'string' ? n : 'a' in n ? n.t : walk('b' in n ? n.b : n.i))).join('');
  return walk(parseInline(s));
}

/** Escapes text so it is shown exactly as typed (used when converting existing posts). */
export const escapeInline = (s: string) => s.replace(/([\\*[\]])/g, '\\$1');

// ---- Block rules ---------------------------------------------------------------------------------------------------------
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const blank = (v: unknown) => v === undefined || v === null || v === '';
const SAFE_MEDIA = (u: unknown): u is string =>
  typeof u === 'string' && u.length >= 1 && u.length <= 500 && !/[\u0000-\u001f\u007f\\]/.test(u) && (/^\/(?!\/)/.test(u) || /^https:\/\/[^/\s]+/i.test(u));

function inlineErr(v: unknown, max: number, label: string, req: boolean, plain = false): string | null {
  if (v === undefined || v === null) return req ? `${label} is required.` : null;
  if (!isStr(v)) return `${label} must be text.`;
  if (req && v.trim() === '') return `${label} is required.`;
  if ([...v].length > max) return `${label} must be ${max} characters or fewer.`;
  if (!plain) {
    const bad = badLinkTarget(v);
    if (bad !== null) return `${label}: the link address "${bad.slice(0, 40)}" must start with / or https:// (or be a #anchor, mailto: or tel: link).`;
  }
  return null;
}
function listErr(v: unknown, min: number, max: number, label: string): string | null {
  if (v === undefined || v === null) return min > 0 ? `${label}: add at least ${min}.` : null;
  if (!Array.isArray(v)) return `${label} must be a list.`;
  if (v.length < min) return `${label}: add at least ${min}.`;
  if (v.length > max) return `${label}: at most ${max} items.`;
  return null;
}

/** The first problem with one block, written for editors, or null. `n` is its position (1-based). */
export function validateBlock(b: unknown, n: number): string | null {
  if (!isObj(b)) return `Block ${n} is not valid.`;
  const t = b.type;
  const L = (what: string) => `Block ${n} (${what})`;
  switch (t) {
    case 'p': return inlineErr(b.text, 3000, `${L('paragraph')}: text`, true);
    case 'h2': case 'h3': return inlineErr(b.text, 200, `${L(t === 'h2' ? 'heading' : 'subheading')}: text`, true, true);
    case 'list': {
      if (b.ordered !== undefined && b.ordered !== null && typeof b.ordered !== 'boolean') return `${L('list')}: numbering must be on or off.`;
      const e = listErr(b.items, 1, 30, `${L('list')}: items`);
      if (e) return e;
      for (const [i, it] of (b.items as unknown[]).entries()) { const x = inlineErr(it, 600, `${L('list')}: item ${i + 1}`, true); if (x) return x; }
      return null;
    }
    case 'quote':
      return inlineErr(b.text, 1200, `${L('quote')}: text`, true) || inlineErr(b.cite, 200, `${L('quote')}: attribution`, false, true);
    case 'callout':
      if (b.tone !== 'note' && b.tone !== 'info') return `${L('callout')}: style must be note or info.`;
      return inlineErr(b.label, 120, `${L('callout')}: label`, true, true) || inlineErr(b.text, 2000, `${L('callout')}: text`, true);
    case 'stats': {
      const e = listErr(b.items, 2, 4, `${L('number strip')}: numbers`);
      if (e) return e;
      for (const [i, it] of (b.items as unknown[]).entries()) {
        if (!isObj(it)) return `${L('number strip')}: number ${i + 1} is not valid.`;
        const x = inlineErr(it.num, 12, `${L('number strip')}: figure ${i + 1}`, true, true) || inlineErr(it.label, 160, `${L('number strip')}: caption ${i + 1}`, true, true);
        if (x) return x;
      }
      return null;
    }
    case 'compare': {
      if (!Array.isArray(b.columns) || b.columns.length !== 2) return `${L('two columns')}: needs exactly two columns.`;
      for (const [i, c] of (b.columns as unknown[]).entries()) {
        const w = `${L('two columns')}: column ${i + 1}`;
        if (!isObj(c)) return `${w} is not valid.`;
        if (c.tone !== 'good' && c.tone !== 'bad') return `${w}: style must be good or bad.`;
        const x = inlineErr(c.label, 80, `${w}: label`, true, true) || inlineErr(c.title, 120, `${w}: heading`, false, true) || listErr(c.items, 1, 10, `${w}: points`);
        if (x) return x;
        for (const [j, it] of (c.items as unknown[]).entries()) { const y = inlineErr(it, 300, `${w}: point ${j + 1}`, true); if (y) return y; }
      }
      return null;
    }
    case 'table': {
      const e = listErr(b.head, 1, 8, `${L('table')}: columns`) || listErr(b.rows, 1, 30, `${L('table')}: rows`);
      if (e) return e;
      const head = b.head as unknown[];
      for (const [i, h] of head.entries()) { const x = inlineErr(h, 120, `${L('table')}: column heading ${i + 1}`, true, true); if (x) return x; }
      for (const [r, row] of (b.rows as unknown[]).entries()) {
        if (!Array.isArray(row) || row.length !== head.length) return `${L('table')}: row ${r + 1} must have ${head.length} cells.`;
        for (const [c, cell] of row.entries()) { const x = inlineErr(cell, 400, `${L('table')}: row ${r + 1}, cell ${c + 1}`, false); if (x) return x; }
      }
      return null;
    }
    case 'code': return inlineErr(b.text, 8000, `${L('code')}: text`, true, true);
    case 'steps': {
      const e = inlineErr(b.label, 160, `${L('trace')}: title`, true, true) || listErr(b.steps, 2, 12, `${L('trace')}: steps`);
      if (e) return e;
      for (const [i, st] of (b.steps as unknown[]).entries()) {
        const w = `${L('trace')}: step ${i + 1}`;
        if (!isObj(st)) return `${w} is not valid.`;
        if (st.tone !== 'neutral' && st.tone !== 'fail' && st.tone !== 'success') return `${w}: style must be neutral, fail or success.`;
        if (st.outcome_tone !== 'ok' && st.outcome_tone !== 'err' && st.outcome_tone !== 'info') return `${w}: result style must be ok, err or info.`;
        const x = inlineErr(st.action, 200, `${w}: action`, true, true) || inlineErr(st.note, 300, `${w}: note`, false, true) || inlineErr(st.outcome, 120, `${w}: result`, false, true);
        if (x) return x;
      }
      return null;
    }
    case 'pillars': {
      const e = listErr(b.items, 2, 8, `${L('numbered points')}: points`);
      if (e) return e;
      for (const [i, it] of (b.items as unknown[]).entries()) {
        if (!isObj(it)) return `${L('numbered points')}: point ${i + 1} is not valid.`;
        const x = inlineErr(it.title, 120, `${L('numbered points')}: heading ${i + 1}`, true, true) || inlineErr(it.text, 800, `${L('numbered points')}: text ${i + 1}`, true);
        if (x) return x;
      }
      return null;
    }
    case 'image':
      if (blank(b.src)) return `${L('image')}: choose an image.`;
      if (!SAFE_MEDIA(b.src)) return `${L('image')}: the image must be a path starting with / or an https:// address.`;
      return inlineErr(b.alt, 200, `${L('image')}: description`, true, true) || inlineErr(b.caption, 400, `${L('image')}: caption`, false);
    default: return `Block ${n} has an unknown type.`;
  }
}

export function validateBlocks(body: unknown, opts: { requireContent?: boolean } = {}): string | null {
  if (body === undefined || body === null) return opts.requireContent ? 'Add some content to the post before publishing it.' : null;
  if (!Array.isArray(body)) return 'The post content must be a list of blocks.';
  if (body.length > MAX_BLOCKS) return `A post can have at most ${MAX_BLOCKS} blocks.`;
  if (opts.requireContent && body.length === 0) return 'Add some content to the post before publishing it.';
  for (const [i, b] of body.entries()) { const e = validateBlock(b, i + 1); if (e) return e; }
  return null;
}

// ---- The rest of the post (shared rules engine) ----------------------------------------------------------------------------
const text = (label: string, max: number, req = false): SpecNode => ({ t: 'text', label, max, ...(req ? { req: true } : {}) });
const obj = (label: string, fields: Record<string, SpecNode>): SpecNode => ({ t: 'obj', label, fields });

/** Rules for every post field except the body, the date and the reading time (checked in code, below). */
export const POST_SPEC: SpecNode = obj('Post', {
  title: text('Title', 200, true),
  excerpt: text('Summary', 400, true),
  blurb: text('Short summary for "More from the blog" cards', 160),
  category: text('Category', 40, true),
  accent: { t: 'color', label: 'Accent color' },
  tags: { t: 'list', label: 'Tag', min: 0, max: 8, item: text('Tag', 30, true) },
  featured: { t: 'bool', label: 'Featured' },
  image: { t: 'asset', label: 'Featured image', req: true },
  image_alt: text('Image description', 200, true),
  author: obj('Author', { name: text('Name', 60, true), role: text('Role', 80), avatar: { t: 'asset', label: 'Photo' } }),
  related: { t: 'list', label: 'Related post', min: 0, max: 3, item: text('Related post', 80, true) },
  seo: obj('Search appearance', {
    title: text('Page title', 120), description: text('Description', 320),
    og_title: text('Share title', 120), og_description: text('Share description', 320), og_image: { t: 'asset', label: 'Share image' },
  }),
});

/** The same rules with only the title required, used while a post is not visible so that early drafts can be saved. */
function relax(n: SpecNode, keep = false): SpecNode {
  switch (n.t) {
    case 'obj': return { ...n, fields: Object.fromEntries(Object.entries(n.fields).map(([k, f]) => [k, relax(f, n === POST_SPEC && k === 'title')])) };
    case 'list': return { ...n, item: relax(n.item, true) };
    case 'text': case 'link': case 'asset': case 'num': case 'rich': case 'color':
      if (keep || !('req' in n)) return n;
      return (({ req, ...rest }) => { void req; return rest; })(n) as SpecNode;
    default: return n;
  }
}
export const POST_SPEC_DRAFT: SpecNode = relax(POST_SPEC);

export const isCalendarDate = (v: unknown): v is string => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v && v >= '1970-01-01' && v <= '2100-12-31';
};

/**
 * The first problem with a post, written for editors, or null. `live` is true when visitors can see the post (or it is
 * about to be): then every required field and some content must be present. Drafts only need a title. Works on a full PostDoc or on stored (possibly older) content.
 */
export function validatePostDoc(doc: unknown, opts: { live?: boolean } = {}): string | null {
  if (!isObj(doc)) return 'The content is not valid.';
  const { body, ...rest } = doc;
  const e = validateWithSpec(opts.live ? POST_SPEC : POST_SPEC_DRAFT, rest);
  if (e) return e;
  if (!isCalendarDate(doc.published_on)) return 'Publish date must be a real date.';
  const rm = doc.read_minutes;
  if (rm !== undefined && rm !== null) {
    if (typeof rm !== 'number' || !Number.isFinite(rm) || !Number.isInteger(rm)) return 'Reading time must be a whole number of minutes.';
    if (rm < 1 || rm > 120) return 'Reading time must be between 1 and 120 minutes.';
  }
  return validateBlocks(body, { requireContent: !!opts.live });
}

/** A post with every field present and correctly typed, so code and forms never meet a missing field. Run on validated content. */
export function fillPost(v: unknown): PostDoc {
  const o = isObj(v) ? v : {};
  const base = fillSpec<Omit<PostDoc, 'published_on' | 'read_minutes' | 'body'>>(POST_SPEC, o);
  const rm = typeof o.read_minutes === 'number' && Number.isInteger(o.read_minutes) && o.read_minutes >= 1 ? o.read_minutes : null;
  return {
    ...base,
    published_on: isCalendarDate(o.published_on) ? o.published_on : new Date().toISOString().slice(0, 10),
    read_minutes: rm,
    body: Array.isArray(o.body) ? (o.body as Block[]) : [],
  };
}

// ---- Presentation helpers --------------------------------------------------------------------------------------------------
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-04-14" → "Apr 14, 2026" (no time zone surprises). */
export function formatPostDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : iso;
}

export function blockPlainText(b: Block): string {
  switch (b.type) {
    case 'p': case 'quote': return inlineToPlain(b.text);
    case 'h2': case 'h3': return b.text;
    case 'list': return b.items.map(inlineToPlain).join(' ');
    case 'callout': return `${b.label} ${inlineToPlain(b.text)}`;
    case 'stats': return b.items.map(i => `${i.num} ${i.label}`).join(' ');
    case 'compare': return b.columns.map(c => `${c.label} ${c.title} ${c.items.map(inlineToPlain).join(' ')}`).join(' ');
    case 'table': return [...b.head, ...b.rows.flat()].map(inlineToPlain).join(' ');
    case 'code': return b.text;
    case 'steps': return `${b.label} ${b.steps.map(s => `${s.action} ${s.note} ${s.outcome}`).join(' ')}`;
    case 'pillars': return b.items.map(i => `${i.title} ${inlineToPlain(i.text)}`).join(' ');
    case 'image': return b.caption ? inlineToPlain(b.caption) : '';
  }
}

/** The editor's number if set, otherwise about 220 words a minute (at least 1). */
export function readingMinutes(doc: Pick<PostDoc, 'body' | 'read_minutes'>): number {
  if (doc.read_minutes) return doc.read_minutes;
  const words = doc.body.map(blockPlainText).join(' ').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 220));
}

export const postPath = (slug: string) => `/blog-posts/${slug}`;

/** A smaller version of an image for blog cards. Unsplash images can be resized by address; anything else is used as it is. */
export function thumbUrl(src: string, width: number): string {
  try {
    const u = new URL(src);
    if (u.hostname === 'images.unsplash.com') { u.searchParams.set('w', String(width)); return u.toString(); }
  } catch { /* a relative path or an address that cannot be parsed: use as is */ }
  return src;
}

/** What search engines and social cards show; blank SEO fields fall back to the post itself. */
export function postSeo(p: Pick<PostDoc, 'title' | 'excerpt' | 'image' | 'seo'>) {
  const title = p.seo.title || `${p.title} — Diraflow`;
  const description = p.seo.description || p.excerpt;
  return { title, description, ogTitle: p.seo.og_title || title, ogDescription: p.seo.og_description || description, ogImage: p.seo.og_image || p.image };
}

/** A blank post for the editor's "New post". */
export function newPostDoc(today = new Date().toISOString().slice(0, 10)): PostDoc {
  return {
    title: '', excerpt: '', blurb: '', category: '', accent: '', tags: [], featured: false, image: '', image_alt: '',
    author: { name: '', role: '', avatar: '' }, published_on: today, read_minutes: null, related: [],
    seo: { title: '', description: '', og_title: '', og_description: '', og_image: '' }, body: [{ type: 'p', text: '' }],
  };
}

/** True when a block has no text in it at all (a block someone added but never filled in). Choices like "numbered" or "note" do not count as content. */
export function isBlankBlock(b: Block): boolean {
  const empty = (v: unknown, key = ''): boolean =>
    typeof v === 'string' ? key === 'tone' || key === 'outcome_tone' || v.trim() === ''
      : Array.isArray(v) ? v.every(x => empty(x))
        : v && typeof v === 'object' ? Object.entries(v as Record<string, unknown>).every(([k, x]) => k === 'type' || empty(x, k))
          : true;
  return empty(b);
}

export function newBlock(type: BlockType): Block {
  switch (type) {
    case 'p': return { type, text: '' };
    case 'h2': case 'h3': return { type, text: '' };
    case 'list': return { type, ordered: false, items: [''] };
    case 'quote': return { type, text: '', cite: '' };
    case 'callout': return { type, tone: 'note', label: '', text: '' };
    case 'stats': return { type, items: [{ num: '', label: '' }, { num: '', label: '' }, { num: '', label: '' }] };
    case 'steps': return { type, label: '', steps: [0, 1].map(() => ({ tone: 'neutral' as const, action: '', note: '', outcome: '', outcome_tone: 'info' as const })) };
    case 'pillars': return { type, items: [{ title: '', text: '' }, { title: '', text: '' }] };
    case 'compare': return { type, columns: [{ tone: 'bad', label: '', title: '', items: [''] }, { tone: 'good', label: '', title: '', items: [''] }] };
    case 'table': return { type, head: ['', ''], rows: [['', '']] };
    case 'code': return { type, text: '' };
    case 'image': return { type, src: '', alt: '', caption: '' };
  }
}
