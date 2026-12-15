// Website pages (Code of Conduct, Privacy / Company Policy Handbook, and any page added in the admin): the content blocks,
// the rules every page must follow, and the validator. The same rules are written into the database migration
// (supabase/migrations/20261201300000_cms_pages_documents.sql), so the website, the admin editor and the database enforce
// identical limits. Pure module (no framework imports).
import { badLinkTarget, validateBlock, type Block } from './blog-spec';
import { validateWithSpec, type SpecNode } from './homepage-spec';

export type PageKind = 'document' | 'handbook';
export type AlertTone = 'warning' | 'danger' | 'info' | 'highlight';
export type SectionStyle = 'intro' | 'policy';

/** Blocks shared with the blog (and checked by the same rules). */
export type SharedPageBlock = Extract<Block, { type: 'p' | 'h2' | 'h3' | 'list' | 'table' }>;
export type PageBlock =
  | SharedPageBlock
  | { type: 'lead'; text: string }
  | { type: 'alert'; tone: AlertTone; label: string; text: string }
  | { type: 'divider' }
  | { type: 'contact'; title: string; text: string; note: string }
  | { type: 'section'; style: SectionStyle; id: string; number: string; title: string; nav_label: string; date: string }
  | { type: 'note'; text: string }
  | { type: 'ack'; text: string };
export type PageBlockType = PageBlock['type'];

export type PageDoc = {
  kind: PageKind;
  head: { label: string; title: string; intro: string };
  /** Document layout only: the pill above the text, for example "✦ Effective April 2026". */
  badge: string;
  /** Document layout only: the "Last updated" line. */
  updated: string;
  /** Handbook layout only: the small information box at the top (version, approved by, ...). */
  meta: { label: string; value: string }[];
  body: PageBlock[];
};

export const PAGE_KINDS: PageKind[] = ['document', 'handbook'];
export const PAGE_KIND_LABEL: Record<PageKind, string> = { document: 'Document (a simple page of text)', handbook: 'Handbook (contents sidebar, numbered policies)' };
export const MAX_PAGE_BLOCKS = 250;

export const PAGE_BLOCK_LABEL: Record<PageBlockType, string> = {
  p: 'Paragraph', lead: 'Intro paragraph', h2: 'Heading', h3: 'Subheading', list: 'List', table: 'Table', alert: 'Callout', divider: 'Divider line',
  contact: 'Contact box', section: 'Policy section', note: 'Small note', ack: 'Acknowledgement form',
};
export const PAGE_BLOCK_TYPES = Object.keys(PAGE_BLOCK_LABEL) as PageBlockType[];
const SHARED = new Set<string>(['p', 'h2', 'h3', 'list', 'table']);
export const ALERT_TONE_LABEL: Record<AlertTone, string> = { warning: 'Warning (gold)', danger: 'Danger (red)', info: 'Information (blue)', highlight: 'Highlighted introduction (large box)' };

// ---- Rules ---------------------------------------------------------------------------------------------------------------------
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const SECTION_ID = /^[a-z][a-z0-9-]{0,39}$/;

function text(label: string, max: number, req = false): SpecNode { return { t: 'text', label, max, ...(req ? { req: true } : {}) }; }
function obj(label: string, fields: Record<string, SpecNode>): SpecNode { return { t: 'obj', label, fields }; }

/** Rules for the page's head, badge, update line and information box (the body and layout are checked in code). `live` pages need a title. */
function specFor(live: boolean): SpecNode {
  return obj('Page', {
    head: obj('Top of page', {
      label: text('Small label above the title', 60),
      title: { t: 'rich', label: 'Title', max: 200, ...(live ? { req: true } : {}) },
      intro: text('Introduction under the title', 600),
    }),
    badge: text('Badge', 80),
    updated: text('Last updated line', 80),
    meta: { t: 'list', label: 'Information box item', min: 0, max: 6, item: obj('Item', { label: text('Label', 40, true), value: text('Value', 80, true) }) },
  });
}
export const PAGE_SPEC_LIVE: SpecNode = specFor(true);
export const PAGE_SPEC_DRAFT: SpecNode = specFor(false);

// Text inside the blocks uses the same **bold**, *italic* and [link](address) marks as blog posts. A tiny local copy of the
// inline checks keeps this module independent of the blog's private helpers; the rules are identical.
function inlineErr(v: unknown, max: number, label: string, req: boolean, plain = false): string | null {
  if (v === undefined || v === null) return req ? `${label} is required.` : null;
  if (typeof v !== 'string') return `${label} must be text.`;
  if (req && v.trim() === '') return `${label} is required.`;
  if ([...v].length > max) return `${label} must be ${max} characters or fewer.`;
  if (!plain) {
    const bad = badLinkTarget(v);
    if (bad !== null) return `${label}: the link address "${bad.slice(0, 40)}" must start with / or https:// (or be a #anchor, mailto: or tel: link).`;
  }
  return null;
}

/** The first problem with one page block, written for editors, or null. `n` is its position (1-based). */
export function validatePageBlock(b: unknown, n: number, kind: PageKind): string | null {
  if (!isObj(b)) return `Block ${n} is not valid.`;
  const t = b.type;
  if (typeof t === 'string' && SHARED.has(t)) return validateBlock(b, n);
  const L = (what: string) => `Block ${n} (${what})`;
  switch (t) {
    case 'lead': return inlineErr(b.text, 1500, `${L('intro paragraph')}: text`, true);
    case 'alert':
      if (b.tone !== 'warning' && b.tone !== 'danger' && b.tone !== 'info' && b.tone !== 'highlight') return `${L('callout')}: style must be warning, danger, info or highlight.`;
      return inlineErr(b.label, 120, `${L('callout')}: label`, false, true) || inlineErr(b.text, 2000, `${L('callout')}: text`, true);
    case 'divider': return null;
    case 'contact':
      return inlineErr(b.title, 120, `${L('contact box')}: heading`, true, true) || inlineErr(b.text, 300, `${L('contact box')}: text`, true) || inlineErr(b.note, 200, `${L('contact box')}: note`, false, true);
    case 'section':
      if (kind !== 'handbook') return `${L('policy section')}: policy sections can only be used in the Handbook layout.`;
      if (b.style !== 'intro' && b.style !== 'policy') return `${L('policy section')}: style must be intro or policy.`;
      if (typeof b.id !== 'string' || !SECTION_ID.test(b.id)) return `${L('policy section')}: the anchor must be lowercase letters, numbers and hyphens, starting with a letter (for example policy1).`;
      return inlineErr(b.number, 30, `${L('policy section')}: number`, false, true) || inlineErr(b.title, 200, `${L('policy section')}: title`, true, true)
        || inlineErr(b.nav_label, 60, `${L('policy section')}: contents label`, true, true) || inlineErr(b.date, 30, `${L('policy section')}: date`, false, true);
    case 'note': return inlineErr(b.text, 600, `${L('small note')}: text`, true);
    case 'ack': return inlineErr(b.text, 800, `${L('acknowledgement form')}: text`, true, true);
    default: return `Block ${n} has an unknown type.`;
  }
}

export function validatePageBlocks(body: unknown, kind: PageKind, opts: { requireContent?: boolean } = {}): string | null {
  if (body === undefined || body === null) return opts.requireContent ? 'Add some content to the page before publishing it.' : null;
  if (!Array.isArray(body)) return 'The page content must be a list of blocks.';
  if (body.length > MAX_PAGE_BLOCKS) return `A page can have at most ${MAX_PAGE_BLOCKS} blocks.`;
  if (opts.requireContent && body.length === 0) return 'Add some content to the page before publishing it.';
  const ids = new Set<string>();
  for (const [i, b] of body.entries()) {
    const e = validatePageBlock(b, i + 1, kind);
    if (e) return e;
    if (isObj(b) && b.type === 'section') {
      const id = b.id as string;
      if (ids.has(id)) return `Block ${i + 1} (policy section): the anchor "${id}" is already used by another section.`;
      ids.add(id);
    }
  }
  return null;
}

/**
 * The first problem with a page's content, written for editors, or null. `live` is true when visitors can see the page (or it is
 * about to be): then it needs a title and some content. Drafts only need to be well formed.
 */
export function validatePageDoc(doc: unknown, opts: { live?: boolean } = {}): string | null {
  if (!isObj(doc)) return 'The content is not valid.';
  const { body, kind, ...rest } = doc;
  if (kind !== undefined && kind !== null && kind !== 'document' && kind !== 'handbook') return 'The layout must be Document or Handbook.';
  const e = validateWithSpec(opts.live ? PAGE_SPEC_LIVE : PAGE_SPEC_DRAFT, rest);
  if (e) return e;
  return validatePageBlocks(body, (kind as PageKind | undefined | null) ?? 'document', { requireContent: !!opts.live });
}

/** A page with every field present and correctly typed. Run on validated content. */
export function fillPage(v: unknown): PageDoc {
  const o = isObj(v) ? v : {};
  const h = isObj(o.head) ? o.head : {};
  const s = (x: unknown) => (typeof x === 'string' ? x : '');
  return {
    kind: o.kind === 'handbook' ? 'handbook' : 'document',
    head: { label: s(h.label), title: s(h.title), intro: s(h.intro) },
    badge: s(o.badge), updated: s(o.updated),
    meta: Array.isArray(o.meta) ? o.meta.filter(isObj).map(m => ({ label: s(m.label), value: s(m.value) })) : [],
    body: Array.isArray(o.body) ? (o.body as PageBlock[]) : [],
  };
}

export function newPageDoc(kind: PageKind = 'document'): PageDoc {
  return { kind, head: { label: '', title: '', intro: '' }, badge: '', updated: '', meta: [], body: [{ type: 'p', text: '' }] };
}

export function newPageBlock(type: PageBlockType): PageBlock {
  switch (type) {
    case 'p': case 'h2': case 'h3': return { type, text: '' };
    case 'list': return { type, ordered: false, items: [''] };
    case 'table': return { type, head: ['', ''], rows: [['', '']] };
    case 'lead': return { type, text: '' };
    case 'alert': return { type, tone: 'info', label: '', text: '' };
    case 'divider': return { type };
    case 'contact': return { type, title: '', text: '', note: '' };
    case 'section': return { type, style: 'policy', id: '', number: '', title: '', nav_label: '', date: '' };
    case 'note': return { type, text: '' };
    case 'ack': return { type, text: DEFAULT_ACK_TEXT };
  }
}

export const DEFAULT_ACK_TEXT = 'I, the undersigned, confirm that I have read, understood, and agree to comply with all policies contained in the Diraflow Company Policy Handbook (Version 1.0, April 2026). I understand that violations of these policies may result in disciplinary action up to and including termination of employment.';

/** True when a block has no text in it at all (added but never filled in). The divider is always content. */
export function isBlankPageBlock(b: PageBlock): boolean {
  if (b.type === 'divider') return false;
  const empty = (v: unknown, key = ''): boolean =>
    typeof v === 'string' ? key === 'tone' || key === 'style' || v.trim() === ''
      : Array.isArray(v) ? v.every(x => empty(x))
        : v && typeof v === 'object' ? Object.entries(v as Record<string, unknown>).every(([k, x]) => k === 'type' || empty(x, k))
          : true;
  return b.type === 'ack' ? false : empty(b);
}


/** Search settings that wait together with the page's changes (the same limits as the search table). */
export type PageSeoDoc = { title: string; description: string; og_image: string; canonical_url: string; noindex: boolean };
export const PAGE_SEO_SPEC: SpecNode = obj('Search appearance', {
  title: text('Page title', 120), description: text('Description', 320), og_image: { t: 'asset', label: 'Share image' },
});
export function validatePageSeo(v: unknown): string | null {
  if (!isObj(v)) return 'The search settings are not valid.';
  const { canonical_url, noindex, ...rest } = v;
  const e = validateWithSpec(PAGE_SEO_SPEC, rest);
  if (e) return e;
  if (canonical_url !== undefined && canonical_url !== null && canonical_url !== '') {
    if (typeof canonical_url !== 'string' || !/^https?:\/\//.test(canonical_url) || [...canonical_url].length > 500 || /[\u0000-\u001f\u007f\s]/.test(canonical_url)) return 'The canonical address must start with http:// or https:// and have no spaces.';
  }
  if (noindex !== undefined && noindex !== null && typeof noindex !== 'boolean') return 'Hide from search engines must be on or off.';
  return null;
}

/** Pages that live at the site root (for example /privacy-policy) instead of under /p/. */
export const ROOT_PAGE_SLUGS = ['code-of-conduct', 'privacy-policy'] as const;
export const isRootPage = (slug: string) => (ROOT_PAGE_SLUGS as readonly string[]).includes(slug);
export const pageUrlPath = (slug: string) => (isRootPage(slug) ? `/${slug}` : `/p/${slug}`);
