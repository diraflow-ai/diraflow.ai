/* eslint-disable @typescript-eslint/no-explicit-any -- these tests deliberately build malformed content to check it is refused */
import test from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG_SPEC, PAGE_DOC_KEYS, validateCatalog } from './catalog-spec';
import { SEO_SITE_DEFAULT } from './catalog-defaults';
import { fillSpec } from './homepage-spec';
import { SEO_ROUTES, SEO_ROUTE_KEYS, routeByKey } from './seo-routes';
import { DEFAULT_SHARE_IMAGE, SITE_URL, absoluteUrl, finishMetadata, routeMeta } from './seo';
import { buildEntries, fallbackEntries, toXml, type SitemapInput } from './sitemap';
import { blogPostingLd, ldJson, organizationLd, websiteLd } from './jsonld';
import { audit, industryRows, pageRows, postRows, routeRows, snippet, solutionRows, summarize } from './seo-audit';
import { revalidationTargets } from './revalidation';
import { DEFAULT_SITE } from './site-config';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const future = new Date(Date.now() + 86400000).toISOString();
const row = (slug: string, extra: object = {}) => ({ slug, status: 'published' as const, scheduled_at: null, updated_at: '2026-05-01T10:00:00Z', ...extra });
const input = (o: Partial<SitemapInput> = {}): SitemapInput => ({ noindexRoutes: [], solutions: [], industries: [], posts: [], pages: [], noindexPages: [], ...o });

test('the search settings start blank and follow their rules', () => {
  assert.ok(PAGE_DOC_KEYS.includes('seo_site'));
  assert.equal(validateCatalog('seo_site', SEO_SITE_DEFAULT), null);
  assert.deepEqual(fillSpec(CATALOG_SPEC.seo_site, SEO_SITE_DEFAULT), SEO_SITE_DEFAULT);
  assert.deepEqual(Object.keys(SEO_SITE_DEFAULT.routes), SEO_ROUTE_KEYS);
  const bad = (m: (d: any) => void, re: RegExp) => { const d: any = clone(SEO_SITE_DEFAULT); m(d); assert.match(validateCatalog('seo_site', d) ?? '', re); };
  bad(d => { d.routes.home.title = 'x'.repeat(121); }, /120/);
  bad(d => { d.routes.home.description = 'x'.repeat(321); }, /320/);
  bad(d => { d.routes.careers.og_image = 'javascript:alert(1)'; }, /Share image/);
  bad(d => { d.defaults.og_image = '//evil.com/a.png'; }, /Default share image/);
  bad(d => { d.routes.blog.noindex = 'yes'; }, /./);
  const ok: any = clone(SEO_SITE_DEFAULT); ok.routes.home = { title: 'Diraflow', description: 'D', og_image: 'https://x.io/a.png', noindex: true };
  assert.equal(validateCatalog('seo_site', ok), null);
});

test('the built-in text of the 11 fixed pages is complete and unique', () => {
  assert.equal(SEO_ROUTES.length, 11);
  assert.equal(new Set(SEO_ROUTES.map(r => r.path)).size, 11);
  for (const r of SEO_ROUTES) { assert.ok(r.title.length > 5 && r.description.length > 20, r.key); assert.ok(r.path.startsWith('/')); }
  assert.equal(routeByKey('careers').path, '/careers');
});

test('every page gets a canonical address on the main domain and complete sharing cards', () => {
  const m = finishMetadata({ title: 'T — Diraflow', description: 'D' }, { path: '/x' });
  assert.equal(m.alternates?.canonical, `${SITE_URL}/x`);
  assert.equal((m.openGraph as any).url, `${SITE_URL}/x`);
  assert.equal((m.openGraph as any).siteName, 'Diraflow');
  assert.deepEqual((m.openGraph as any).images, [{ url: `${SITE_URL}${DEFAULT_SHARE_IMAGE}` }]);
  assert.equal((m.twitter as any).card, 'summary_large_image');
  assert.equal((m.twitter as any).title, 'T — Diraflow');
  assert.equal(finishMetadata({}, { path: '/x', image: '/a.png', defaultImage: '/b.png' }).twitter?.images?.[0], `${SITE_URL}/a.png`);
  assert.equal(finishMetadata({}, { path: '/x', defaultImage: '/b.png' }).twitter?.images?.[0], `${SITE_URL}/b.png`);
  assert.equal(finishMetadata({}, { path: '/x', image: 'https://cdn.io/c.png' }).twitter?.images?.[0], 'https://cdn.io/c.png');
  assert.equal(finishMetadata({ alternates: { canonical: '/p/a' } }, { path: '/p/a' }).alternates?.canonical, `${SITE_URL}/p/a`, 'a relative canonical is made absolute');
  assert.equal(finishMetadata({ alternates: { canonical: 'https://elsewhere.io/a' } }, { path: '/x' }).alternates?.canonical, 'https://elsewhere.io/a', 'a canonical the page chose is kept');
  assert.equal(finishMetadata({}, { path: '/industry-detail?industry=automotive' }).alternates?.canonical, `${SITE_URL}/industry-detail?industry=automotive`, 'the query string is kept');
  assert.equal((finishMetadata({ openGraph: { type: 'article', title: 'A' } }, { path: '/b' }).openGraph as any).type, 'article');
  assert.equal(absoluteUrl('/a'), `${SITE_URL}/a`); assert.equal(absoluteUrl('a'), `${SITE_URL}/a`);
});

test('a fixed page says what it says today until it is changed here', () => {
  const careers = routeByKey('careers');
  const m = routeMeta('careers', SEO_SITE_DEFAULT, false);
  assert.equal(m.title, careers.title); assert.equal(m.description, careers.description); assert.equal(m.robots, undefined);
  assert.equal(m.alternates?.canonical, `${SITE_URL}/careers`);
  const d: any = clone(SEO_SITE_DEFAULT); d.routes.careers = { title: 'Join Diraflow', description: 'New text.', og_image: '/c.png', noindex: false };
  const m2 = routeMeta('careers', d, false);
  assert.equal(m2.title, 'Join Diraflow'); assert.equal((m2.openGraph as any).title, 'Join Diraflow'); assert.equal((m2.openGraph as any).description, 'New text.');
  assert.equal((m2.twitter as any).images[0], `${SITE_URL}/c.png`);
  d.routes.careers.noindex = true;
  assert.deepEqual(routeMeta('careers', d, false).robots, { index: false, follow: true });
  assert.deepEqual(routeMeta('careers', SEO_SITE_DEFAULT, true).robots, { index: false, follow: false }, 'previews are never indexed');
  d.defaults.og_image = '/site.png'; d.routes.contact.og_image = '';
  assert.equal((routeMeta('contact', d, false).twitter as any).images[0], `${SITE_URL}/site.png`, 'the site-wide default image is used');
});

test('sitemap: only live, indexable pages, with real update dates', () => {
  const e = buildEntries(input({
    solutions: [row('audio-annotation'), row('draft-one', { status: 'draft' }), row('later', { status: 'scheduled', scheduled_at: future }), row('image-annotation')],
    industries: [{ ...row('automotive'), card: { link: '' } }, { ...row('healthcare'), card: { link: '/healthcare-life-sciences' } }, { ...row('old', { status: 'archived' }), card: null }],
    posts: [row('a-post', { updated_at: '2026-06-02T00:00:00Z' }), row('b-post', { updated_at: '2026-03-01T00:00:00Z' }), row('hidden-post', { status: 'unpublished' })],
    pages: [row('privacy-policy'), row('terms'), row('secret')], noindexPages: ['secret'],
  }));
  const locs = e.map(x => x.loc);
  assert.ok(locs.includes(`${SITE_URL}/`) && locs.includes(`${SITE_URL}/careers`) && locs.includes(`${SITE_URL}/image-annotation`));
  assert.equal(locs.filter(l => l === `${SITE_URL}/image-annotation`).length, 1, 'a page that is both a fixed page and a solution row is listed once');
  assert.ok(locs.includes(`${SITE_URL}/audio-annotation`) && !locs.includes(`${SITE_URL}/draft-one`) && !locs.includes(`${SITE_URL}/later`));
  assert.ok(locs.includes(`${SITE_URL}/industry-detail?industry=automotive`) && !locs.some(l => l.includes('industry=old')));
  assert.equal(locs.filter(l => l === `${SITE_URL}/healthcare-life-sciences`).length, 1, 'an industry card that links to its own page uses that page');
  assert.ok(locs.includes(`${SITE_URL}/blog-posts/a-post`) && !locs.includes(`${SITE_URL}/blog-posts/hidden-post`));
  assert.equal(e.find(x => x.loc === `${SITE_URL}/blog-posts/a-post`)?.lastmod, '2026-06-02');
  assert.equal(e.find(x => x.loc === `${SITE_URL}/blog`)?.lastmod, '2026-06-02', 'the blog page is as new as its newest post');
  assert.ok(locs.includes(`${SITE_URL}/privacy-policy`) && locs.includes(`${SITE_URL}/p/terms`) && !locs.some(l => l.includes('secret')));
  const hide = buildEntries(input({ noindexRoutes: ['careers'] })).map(x => x.loc);
  assert.ok(!hide.includes(`${SITE_URL}/careers`) && hide.includes(`${SITE_URL}/contact`), 'a page hidden in the SEO screen is left out');
  assert.equal(new Set(locs).size, locs.length, 'no address is listed twice');
});

test('sitemap: XML is valid and escaped, and the fallback lists the built-in content', () => {
  const xml = toXml([{ loc: 'https://diraflowai.com/a?x=1&y=<2>', lastmod: '2026-01-02' }, { loc: 'https://diraflowai.com/b' }]);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>') && xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));
  assert.ok(xml.includes('x=1&amp;y=&lt;2&gt;') && xml.includes('<lastmod>2026-01-02</lastmod>'));
  assert.equal((xml.match(/<url>/g) ?? []).length, 2);
  const f = fallbackEntries().map(x => x.loc);
  assert.equal(f.length, 11 + 7 + 2);
  assert.ok(f.includes(`${SITE_URL}/blog-posts/data-flywheel`) && f.includes(`${SITE_URL}/code-of-conduct`));
});

test('structured data', () => {
  const org: any = organizationLd({ ...DEFAULT_SITE, name: 'Diraflow AI', tagline: '', logo_url: '/assets/logo.jpg', contact_email: 'a@b.co', contact_phone: '', socials: [{ network: 'linkedin', url: 'https://linkedin.com/company/x' }, { network: 'x', url: 'http://insecure.io' }] } as any);
  assert.equal(org['@type'], 'Organization'); assert.equal(org.logo, `${SITE_URL}/assets/logo.jpg`); assert.deepEqual(org.sameAs, ['https://linkedin.com/company/x']);
  assert.ok(!('description' in org) && !('telephone' in org), 'empty fields are left out');
  assert.equal((websiteLd({ name: '' }) as any).name, 'Diraflow');
  const post: any = blogPostingLd({ slug: 'p', title: 'T'.repeat(200), excerpt: 'E', image: 'https://i.io/a.png', published_on: '2026-04-14', author: 'Dominic G.' }, { name: 'Diraflow', logo_url: '' });
  assert.equal(post.headline.length, 110); assert.equal(post.datePublished, '2026-04-14'); assert.equal(post.author.name, 'Dominic G.');
  assert.equal(post.mainEntityOfPage['@id'], `${SITE_URL}/blog-posts/p`); assert.ok(!('logo' in post.publisher));
  const js = ldJson({ a: '</script><script>alert(1)</script>' });
  assert.ok(!js.includes('</script>') && !js.includes('<'), 'nothing in the data can close the script tag'); assert.deepEqual(JSON.parse(js), { a: '</script><script>alert(1)</script>' });
});

test('the all-pages check finds what is worth fixing', () => {
  const rows = [
    ...routeRows(SEO_SITE_DEFAULT).slice(0, 2),
    ...postRows([{ ...row('p1'), title: 'A post', excerpt: '', seo: null }, { ...row('p2', { status: 'draft' }), title: 'Draft', excerpt: 'x' }]),
    ...pageRows([{ ...row('terms'), title: 'Terms' }], [{ page_key: 'p/terms', title: null, description: 'D'.repeat(100), noindex: true }]),
    ...solutionRows([{ ...row('audio-annotation'), page: { meta: { title: 'Audio — Diraflow', description: 'short' } } }, { ...row('image-annotation'), page: { meta: { title: 'x', description: 'y' } } }, { ...row('nometa'), page: {} }]),
    ...industryRows([{ ...row('automotive'), detail: { title: 'Automotive', intro: 'I'.repeat(300) } }]),
  ];
  assert.ok(!rows.some(r => r.label === 'Draft'), 'unpublished pages are not checked');
  assert.ok(!rows.some(r => r.url === '/image-annotation' && r.source === 'Solution') && !rows.some(r => r.label === 'nometa'));
  const res = audit(rows);
  const by = (label: string) => res.find(r => r.row.label === label)!;
  assert.ok(by('A post').issues.some(i => i.level === 'problem' && /No description/.test(i.text)));
  assert.ok(by('Terms').issues.some(i => /Hidden/.test(i.text)));
  assert.ok(by('Terms').issues.every(i => i.level === 'info'), 'a hidden page with a good description has nothing else to fix');
  assert.ok(by('audio-annotation').issues.some(i => /short/.test(i.text)));
  assert.equal(industryRows([{ ...row('automotive'), detail: { title: 'Automotive', intro: 'I'.repeat(300) } }])[0].description.length, 160);
  const twins = audit([{ source: 'Page', label: 'One', url: '/p/1', title: 'Same', description: 'd'.repeat(100), hidden: false, where: '' }, { source: 'Page', label: 'Two', url: '/p/2', title: 'same', description: 'd'.repeat(100), hidden: false, where: '' }]);
  assert.ok(twins.every(t => t.issues.some(i => /Same title/.test(i.text))), 'duplicate titles are found (ignoring capitals)');
  const long = audit([{ source: 'Page', label: 'L', url: '/p/l', title: 'T'.repeat(70), description: 'D'.repeat(200), hidden: false, where: '' }])[0];
  assert.ok(long.issues.filter(i => i.level === 'warning').length === 2);
  const s = summarize(res); assert.equal(s.total, rows.length); assert.ok(s.problems >= 1 && s.hidden === 1);
});

test('search-result preview cuts text where search engines usually do', () => {
  const s = snippet('T'.repeat(80), 'D'.repeat(200), '/careers');
  assert.equal([...s.title].length, 60); assert.ok(s.title.endsWith('…')); assert.equal([...s.description].length, 160); assert.equal(s.url, 'diraflowai.com/careers');
  assert.equal(snippet('Short', 'Short too', '/').url, 'diraflowai.com');
});

test('search and sitemap changes refresh the whole site and the page list', () => {
  const t = revalidationTargets('cms_seo');
  assert.deepEqual(t?.layouts, ['/']); assert.ok(t?.paths.includes('/sitemap-pages.xml')); assert.deepEqual(t?.tags, ['cms:seo']);
  for (const table of ['cms_posts', 'cms_pages', 'cms_solutions', 'cms_industries'] as const) assert.ok(revalidationTargets(table, 'x')?.paths.includes('/sitemap-pages.xml'), table);
});
