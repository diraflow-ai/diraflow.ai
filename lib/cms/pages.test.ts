/* eslint-disable @typescript-eslint/no-explicit-any -- these tests deliberately build malformed content to check it is refused */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import PageDocView from '../../components/PageDocView';
import {
  PAGE_BLOCK_TYPES, fillPage, isBlankPageBlock, isRootPage, newPageBlock, newPageDoc, pageUrlPath, validatePageBlock, validatePageBlocks, validatePageDoc, validatePageSeo,
  type PageDoc,
} from './page-spec';
import { PAGES_DEFAULT } from './pages-defaults';
import { revalidationTargets } from './revalidation';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const coc = () => clone(PAGES_DEFAULT.find(p => p.slug === 'code-of-conduct')!.doc);
const hb = () => clone(PAGES_DEFAULT.find(p => p.slug === 'privacy-policy')!.doc);
const html = (doc: PageDoc) => renderToStaticMarkup(createElement(PageDocView, { doc }));

test('the two built-in pages pass the rules as live pages, and the handbook has the expected structure', () => {
  assert.equal(PAGES_DEFAULT.length, 2);
  for (const { slug, doc } of PAGES_DEFAULT) assert.equal(validatePageDoc(doc, { live: true }), null, slug);
  const h = hb();
  const ids = h.body.flatMap(b => (b.type === 'section' ? [b.id] : []));
  assert.deepEqual(ids, ['intro', 'policy1', 'policy2', 'policy3', 'policy4', 'policy5', 'policy6', 'policy7', 'policy8', 'acknowledgement']);
  assert.equal(h.meta.length, 4);
  assert.equal(coc().body.filter(b => b.type === 'h2').length, 9);
});

test('rendering: the document layout', () => {
  const out = html(coc());
  assert.ok(out.includes('class="coc-wrap"') && out.includes('class="coc-badge"') && out.includes('coc-last-updated') && out.includes('coc-highlight'));
  assert.equal((out.match(/<hr class="coc-divider"/g) ?? []).length, 9);
  assert.ok(out.includes('href="mailto:contact@diraflowai.com"') && out.includes('coc-contact-box'));
  assert.ok(!out.includes('policy-layout'), 'no sidebar in the document layout');
});

test('rendering: the handbook layout builds its contents sidebar from the sections', () => {
  const out = html(hb());
  const links = [...out.matchAll(/<a href="#([a-z0-9-]+)">([^<]*)<\/a>/g)].map(m => [m[1], m[2]]);
  assert.equal(links.length, 10);
  assert.deepEqual(links[1], ['policy1', 'Policy 1.0 — AI Ethics']);
  for (const [id] of links) assert.ok(out.includes(`id="${id}"`), `section ${id} exists for its link`);
  assert.equal((out.match(/class="policy-block"/g) ?? []).length, 9);
  assert.ok(out.includes('class="policy-meta-box"') && out.includes('class="ack-box"') && out.includes('callout callout-danger'));
  assert.ok(out.includes('<table class="policy-table">'));
  const noSections = hb(); noSections.body = noSections.body.filter(b => b.type !== 'section');
  assert.ok(!html(noSections).includes('<aside'), 'no sidebar when there are no sections');
});

test('draft and live rules', () => {
  const d = newPageDoc(); d.body = [];   // the editor drops the empty starter block when saving
  assert.equal(validatePageDoc(d), null, 'a new page can be saved as a draft');
  assert.equal(validatePageDoc({}), null, 'even an empty one');
  assert.match(validatePageDoc(d, { live: true }) ?? '', /Title is required/);
  d.head.title = 'Terms'; d.body = [];
  assert.match(validatePageDoc(d, { live: true }) ?? '', /Add some content/);
  d.body = [{ type: 'p', text: 'x' }];
  assert.equal(validatePageDoc(d, { live: true }), null);
  assert.match(validatePageDoc({ ...d, kind: 'poster' }) ?? '', /Document or Handbook/);
  assert.match(validatePageDoc({ ...d, head: { ...d.head, title: '<script>x</script>' } }) ?? '', /<em>|only use/);
  assert.match(validatePageDoc({ ...d, meta: Array.from({ length: 7 }, () => ({ label: 'a', value: 'b' })) }) ?? '', /at most 6/);
});

test('block rules', () => {
  for (const t of PAGE_BLOCK_TYPES) {
    const b = newPageBlock(t);
    const e = validatePageBlock(b, 1, 'handbook');
    if (t === 'divider' || t === 'ack') assert.equal(e, null, `${t} is valid as soon as it is added`);
    else assert.ok(e, `${t}: an empty new block must not be valid yet`);
  }
  assert.match(validatePageBlock({ type: 'html', text: '<b>' }, 1, 'document') ?? '', /unknown type/);
  assert.match(validatePageBlock({ type: 'quote', text: 'x', cite: '' }, 1, 'document') ?? '', /unknown type/, 'blog-only blocks are not page blocks');
  assert.match(validatePageBlock({ type: 'alert', tone: 'purple', label: '', text: 'x' }, 1, 'document') ?? '', /style must be/);
  assert.match(validatePageBlock({ type: 'section', style: 'policy', id: 'a', number: '', title: 'T', nav_label: 'N', date: '' }, 1, 'document') ?? '', /Handbook layout/);
  assert.match(validatePageBlock({ type: 'section', style: 'policy', id: 'Bad Id', number: '', title: 'T', nav_label: 'N', date: '' }, 1, 'handbook') ?? '', /anchor/);
  assert.match(validatePageBlock({ type: 'p', text: '[x](javascript:alert(1))' }, 1, 'document') ?? '', /link address/);
  const sec = (id: string) => ({ type: 'section', style: 'policy', id, number: '', title: 'T', nav_label: 'N', date: '' });
  assert.match(validatePageBlocks([sec('a'), sec('a')], 'handbook') ?? '', /already used/);
  assert.equal(validatePageBlocks([sec('a'), sec('b')], 'handbook'), null);
  assert.match(validatePageBlocks(Array.from({ length: 251 }, () => ({ type: 'divider' })), 'document') ?? '', /at most 250/);
});

test('blank blocks are recognised, filled ones and dividers never are', () => {
  for (const t of PAGE_BLOCK_TYPES) {
    const b = newPageBlock(t);
    assert.equal(isBlankPageBlock(b), t === 'divider' || t === 'ack' ? false : true, t);
  }
  for (const { slug, doc } of PAGES_DEFAULT) for (const b of doc.body) assert.equal(isBlankPageBlock(b), false, `${slug}: ${b.type}`);
});

test('search settings rules mirror the search table', () => {
  assert.equal(validatePageSeo({ title: 'T', description: 'D', og_image: '/a.png', canonical_url: 'https://diraflowai.com/x', noindex: false }), null);
  assert.equal(validatePageSeo({ title: '', description: '', og_image: '', canonical_url: '', noindex: false }), null);
  assert.match(validatePageSeo({ title: 'x'.repeat(121) }) ?? '', /120/);
  assert.match(validatePageSeo({ description: 'x'.repeat(321) }) ?? '', /320/);
  assert.match(validatePageSeo({ canonical_url: 'ftp://x' }) ?? '', /canonical/);
  assert.match(validatePageSeo({ canonical_url: 'https://a b' }) ?? '', /canonical/);
  assert.match(validatePageSeo({ og_image: 'javascript:alert(1)' }) ?? '', /Share image/);
  assert.match(validatePageSeo({ noindex: 'yes' }) ?? '', /on or off/);
});

test('fillPage tolerates old or odd stored content', () => {
  assert.deepEqual(fillPage({ body: 'old plain text' }).body, []);
  assert.equal(fillPage({}).kind, 'document');
  assert.equal(fillPage({ kind: 'handbook' }).kind, 'handbook');
  assert.deepEqual(fillPage(null).meta, []);
});

test('page text is never raw HTML', () => {
  const d = coc(); d.body = [{ type: 'p', text: '<script>alert(1)</script> **ok**' }, { type: 'alert', tone: 'danger', label: '<b>x</b>', text: '<img src=x onerror=alert(1)>' }];
  d.head.title = 'Safe <em>title</em><script>x</script>';
  const out = html(d);
  assert.ok(!out.includes('<script') && !out.includes('<img src=x') && !out.includes('<b>x'), 'no markup injected');
  assert.ok(out.includes('<strong>ok</strong>'));
});

test('root pages and refresh targets', () => {
  assert.ok(isRootPage('privacy-policy') && isRootPage('code-of-conduct') && !isRootPage('terms'));
  assert.equal(pageUrlPath('privacy-policy'), '/privacy-policy');
  assert.equal(pageUrlPath('terms'), '/p/terms');
  assert.ok(revalidationTargets('cms_pages', 'privacy-policy')?.paths.includes('/privacy-policy'));
  assert.ok(!revalidationTargets('cms_pages', 'terms')?.paths.includes('/terms'));
  assert.ok(revalidationTargets('cms_pages', 'terms')?.paths.includes('/p/terms'));
});
