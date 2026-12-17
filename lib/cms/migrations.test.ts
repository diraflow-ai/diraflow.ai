import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CATALOG_SPEC, PEOPLE_SPEC } from './catalog-spec';
import { PAGE_SEO_SPEC, PAGE_SPEC_DRAFT, PAGE_SPEC_LIVE } from './page-spec';
import { PAGES_DEFAULT } from './pages-defaults';
import { SEO_SITE_DEFAULT } from './catalog-defaults';
import { PAGE_TEAM_DEFAULT, PAGE_TESTIMONIALS_DEFAULT, TEAM_DEFAULT } from './catalog-defaults';
import { INDUSTRIES_DEFAULT, PAGE_INDUSTRIES_DEFAULT, PAGE_SOLUTIONS_DEFAULT, SOLUTIONS_DEFAULT } from './catalog-defaults';
import { HOMEPAGE_DEFAULTS } from './homepage-defaults';
import { POST_SPEC, POST_SPEC_DRAFT } from './blog-spec';
import { POSTS_DEFAULT } from './blog-defaults';
import { HOMEPAGE_KEYS, HOMEPAGE_SPEC } from './homepage-spec';
import { DEFAULTS as SITE_DEFAULTS, SETTING_KEYS } from './site-config';

// Guards against shipping a database migration that is out of step with the website code: each migration must embed the
// CURRENT rules and the CURRENT starting content. (A migration that predates a code change once seeded stale content.)
// Skipped for any migration file that is not in the project (for example when only part of the CMS is installed).
const dir = join(process.cwd(), 'supabase', 'migrations');
const sql = (name: string) => { const p = join(dir, name); return existsSync(p) ? readFileSync(p, 'utf8') : null; };
/** The same escaping the generators use when they write JSON into a SQL string literal. */
// The kinds of content the Phase 6 migrations know about (later phases add their own kinds in their own migrations).
const PHASE8A_KINDS = [...(['solution_card', 'solution_page', 'industry_card', 'industry_detail', 'page_solutions', 'page_industries'] as const), 'page_team', 'page_testimonials'] as const;
const PHASE6_KINDS = ['solution_card', 'solution_page', 'industry_card', 'industry_detail', 'page_solutions', 'page_industries'] as const;
const lit = (v: unknown) => JSON.stringify(v).replace(/'/g, "''");

test('Phase 4 migration (site settings) seeds the current defaults', t => {
  const s = sql('20261201150000_cms_site_settings.sql'); if (!s) return t.skip('migration file not present');
  for (const k of SETTING_KEYS) assert.ok(s.includes(lit(SITE_DEFAULTS[k])), `seed for ${k} is stale`);
});

test('Phase 5 migration (homepage) embeds the current rules and content', t => {
  const s = sql('20261201180000_cms_homepage.sql'); if (!s) return t.skip('migration file not present');
  for (const k of HOMEPAGE_KEYS) {
    assert.ok(s.includes(lit(HOMEPAGE_SPEC[k])), `rules for ${k} are stale`);
    assert.ok(s.includes(lit(HOMEPAGE_DEFAULTS[k])), `seed for ${k} is stale`);
  }
});

test('Phase 6 migration (catalog) embeds the current rules and content', t => {
  const s = sql('20261201210000_cms_catalog.sql'); if (!s) return t.skip('migration file not present');
  for (const k of PHASE6_KINDS) assert.ok(s.includes(lit(CATALOG_SPEC[k])), `rules for ${k} are stale`);
  for (const x of SOLUTIONS_DEFAULT) { assert.ok(s.includes(lit(x.card)), `seed card for solution ${x.slug} is stale`); assert.ok(s.includes(lit(x.page)), `seed page for solution ${x.slug} is stale`); }
  for (const x of INDUSTRIES_DEFAULT) { assert.ok(s.includes(lit(x.card)), `seed card for industry ${x.slug} is stale`); assert.ok(s.includes(lit(x.detail)), `seed detail for industry ${x.slug} is stale`); }
  assert.ok(s.includes(lit(PAGE_SOLUTIONS_DEFAULT)), 'Solutions page text seed is stale');
  assert.ok(s.includes(lit(PAGE_INDUSTRIES_DEFAULT)), 'Industries page text seed is stale');
});

test('Phase 6 repair script carries the current rules and cards', t => {
  const s = sql('20261201213000_cms_catalog_repair.sql'); if (!s) return t.skip('migration file not present');
  for (const k of PHASE6_KINDS) assert.ok(s.includes(lit(CATALOG_SPEC[k])), `rules for ${k} are stale`);
  for (const x of INDUSTRIES_DEFAULT) assert.ok(s.includes(lit(x.card)), `industry card ${x.slug} is stale`);
});

test('Phase 7 migration (blog) embeds the current rules and content', t => {
  const s = sql('20261201240000_cms_blog.sql'); if (!s) return t.skip('migration file not present');
  assert.ok(s.includes(lit(POST_SPEC)), 'post rules (live) are stale');
  assert.ok(s.includes(lit(POST_SPEC_DRAFT)), 'post rules (draft) are stale');
  for (const p of POSTS_DEFAULT) assert.ok(s.includes(lit(p.doc)), `seed for post ${p.slug} is stale`);
  assert.equal((s.match(/insert into public\.cms_posts/g) ?? []).length, POSTS_DEFAULT.length, 'one seed per built-in post');
});

test('Phase 8 migration (team and testimonials) embeds the current rules and content', t => {
  const s = sql('20261201270000_cms_team_testimonials.sql'); if (!s) return t.skip('migration file not present');
  for (const k of PHASE8A_KINDS) assert.ok(s.includes(lit(CATALOG_SPEC[k])), `rules for ${k} are stale`);
  for (const k of Object.keys(PEOPLE_SPEC) as (keyof typeof PEOPLE_SPEC)[]) assert.ok(s.includes(lit(PEOPLE_SPEC[k])), `rules for ${k} are stale`);
  assert.ok(s.includes(lit(PAGE_TEAM_DEFAULT)), 'team page text seed is stale');
  assert.ok(s.includes(lit(PAGE_TESTIMONIALS_DEFAULT)), 'testimonials text seed is stale');
  for (const m of TEAM_DEFAULT) assert.ok(s.includes(lit({ name: m.name, role: m.role, photo: m.photo, linkedin: m.linkedin })), `seed for ${m.name} is stale`);
});

test('Phase 8b migration (pages) embeds the current rules and content', t => {
  const s = sql('20261201300000_cms_pages_documents.sql'); if (!s) return t.skip('migration file not present');
  assert.ok(s.includes(lit(PAGE_SPEC_LIVE)), 'page rules (live) are stale');
  assert.ok(s.includes(lit(PAGE_SPEC_DRAFT)), 'page rules (draft) are stale');
  assert.ok(s.includes(lit(PAGE_SEO_SPEC)), 'search settings rules are stale');
  for (const p of PAGES_DEFAULT) {
    assert.ok(s.includes(lit(p.doc)), `seed for ${p.slug} is stale`);
    assert.ok(s.includes(`'${p.seo.title.replace(/'/g, "''")}'`) && s.includes(`'${p.seo.description.replace(/'/g, "''")}'`), `search seed for ${p.slug} is stale`);
  }
});

test('Phase 9 migration (search settings and overview) embeds the current rules and content', t => {
  const s = sql('20261201330000_cms_seo_overview.sql'); if (!s) return t.skip('migration file not present');
  for (const k of Object.keys(CATALOG_SPEC) as (keyof typeof CATALOG_SPEC)[]) assert.ok(s.includes(lit(CATALOG_SPEC[k])), `rules for ${k} are stale`);
  assert.ok(s.includes(lit(SEO_SITE_DEFAULT)), 'the blank search settings seed is stale');
  assert.ok(s.includes("'seo_site'") && s.includes('cms_overview'), 'the new document and the overview function are present');
});
