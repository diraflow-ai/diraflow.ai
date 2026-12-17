import type { SeoSiteDoc } from './catalog-spec';
import { SEO_ROUTES } from './seo-routes';
import { pageUrlPath } from './page-spec';
import { isLive, type CmsStatus } from './types';

// The "All pages" check in Admin → Website → SEO: one row per page that search engines can find, with what it will say in search results
// and a list of things worth fixing. Pure functions, so the rules are tested.

export type AuditSource = 'Fixed page' | 'Solution' | 'Industry' | 'Blog post' | 'Page';
export type AuditRow = { source: AuditSource; label: string; url: string; title: string; description: string; hidden: boolean; where: string };
export type AuditIssue = { level: 'problem' | 'warning' | 'info'; text: string };

/** Search engines usually cut titles at about this many characters and descriptions between these. */
export const TITLE_MAX = 60;
export const DESC_MIN = 70;
export const DESC_MAX = 160;

type Live = { status: CmsStatus; scheduled_at: string | null };
const live = <T extends Live>(rows: T[]) => rows.filter(r => isLive(r.status, r.scheduled_at));
const len = (s: string) => [...s].length;

export function routeRows(doc: SeoSiteDoc): AuditRow[] {
  return SEO_ROUTES.map(r => {
    const o = doc.routes[r.key];
    return { source: 'Fixed page', label: r.label, url: r.path, title: o?.title || r.title, description: o?.description || r.description, hidden: !!o?.noindex, where: 'Website → SEO' };
  });
}

export function solutionRows(rows: (Live & { slug: string; page?: { meta?: { title?: string; description?: string } } | null })[]): AuditRow[] {
  const fixed = new Set(SEO_ROUTES.map(r => r.path));
  return live(rows).filter(r => !fixed.has(`/${r.slug}`) && r.page?.meta?.title)
    .map(r => ({ source: 'Solution' as const, label: r.slug, url: `/${r.slug}`, title: r.page?.meta?.title ?? '', description: r.page?.meta?.description ?? '', hidden: false, where: 'Website → Solutions' }));
}

export function industryRows(rows: (Live & { slug: string; detail?: { title?: string; intro?: string } | null })[]): AuditRow[] {
  return live(rows).filter(r => r.detail?.title)
    .map(r => ({ source: 'Industry' as const, label: r.detail?.title ?? r.slug, url: `/industry-detail?industry=${encodeURIComponent(r.slug)}`, title: `${r.detail?.title} — Diraflow`, description: (r.detail?.intro ?? '').slice(0, 160), hidden: false, where: 'Website → Industries' }));
}

export function postRows(rows: (Live & { slug: string; title: string; excerpt: string; seo?: { title?: string; description?: string } | null })[]): AuditRow[] {
  return live(rows).map(r => ({
    source: 'Blog post' as const, label: r.title, url: `/blog-posts/${r.slug}`, title: r.seo?.title || `${r.title} — Diraflow`, description: r.seo?.description || r.excerpt, hidden: false, where: 'Website → Blog',
  }));
}

export function pageRows(rows: (Live & { slug: string; title: string })[], seo: { page_key: string; title: string | null; description: string | null; noindex: boolean }[]): AuditRow[] {
  const by = new Map(seo.map(s => [s.page_key, s]));
  return live(rows).map(r => {
    const s = by.get(`p/${r.slug}`);
    return { source: 'Page' as const, label: r.title, url: pageUrlPath(r.slug), title: s?.title || r.title, description: s?.description || '', hidden: !!s?.noindex, where: 'Website → Website pages' };
  });
}

export type AuditResult = { row: AuditRow; issues: AuditIssue[] };

export function audit(rows: AuditRow[]): AuditResult[] {
  const owners = new Map<string, AuditRow[]>();
  for (const r of rows) { const k = r.title.trim().toLowerCase(); if (k) owners.set(k, [...(owners.get(k) ?? []), r]); }
  return rows.map(row => {
    const issues: AuditIssue[] = [];
    const t = len(row.title.trim()); const d = len(row.description.trim());
    if (t === 0) issues.push({ level: 'problem', text: 'No title.' });
    else if (t > TITLE_MAX) issues.push({ level: 'warning', text: `Title is ${t} characters; search results usually cut it at about ${TITLE_MAX}.` });
    if (d === 0) issues.push({ level: 'problem', text: 'No description. Search engines will pick text from the page.' });
    else if (d < DESC_MIN) issues.push({ level: 'warning', text: `Description is short (${d} characters). About ${DESC_MIN}–${DESC_MAX} works best.` });
    else if (d > DESC_MAX) issues.push({ level: 'warning', text: `Description is ${d} characters; search results usually cut it at about ${DESC_MAX}.` });
    const twins = (owners.get(row.title.trim().toLowerCase()) ?? []).filter(o => o !== row);
    if (twins.length) issues.push({ level: 'warning', text: `Same title as ${twins.slice(0, 2).map(o => `“${o.label}”`).join(' and ')}${twins.length > 2 ? ` and ${twins.length - 2} more` : ''}.` });
    if (row.hidden) issues.push({ level: 'info', text: 'Hidden from search engines.' });
    return { row, issues };
  });
}

export function summarize(results: AuditResult[]) {
  const count = (level: AuditIssue['level']) => results.filter(r => r.issues.some(i => i.level === level)).length;
  return { total: results.length, problems: count('problem'), warnings: count('warning'), hidden: results.filter(r => r.row.hidden).length };
}

/** How a result will look in a search engine: the title and description cut where search engines usually cut them. */
export function snippet(title: string, description: string, url: string) {
  const cut = (s: string, n: number) => ([...s].length > n ? `${[...s].slice(0, n - 1).join('').trimEnd()}…` : s);
  return { title: cut(title, TITLE_MAX), description: cut(description, DESC_MAX), url: `diraflowai.com${url === '/' ? '' : url}` };
}
