/* eslint-disable @typescript-eslint/no-explicit-any -- these tests deliberately build malformed content to check it is refused */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import HomeSections from '../../components/home/HomeSections';
import Testimonials from '../../components/home/Testimonials';
import Rich from '../../components/Rich';
import { CATALOG_SPEC, PAGE_DOC_KEYS, PEOPLE_SPEC, validateCatalog, validatePeople } from './catalog-spec';
import { PAGE_TEAM_DEFAULT, PAGE_TESTIMONIALS_DEFAULT, TEAM_DEFAULT } from './catalog-defaults';
import { HOMEPAGE_DEFAULTS } from './homepage-defaults';
import { HOMEPAGE_KEYS } from './homepage-spec';
import { fillSpec } from './homepage-spec';
import type { HomeSection } from './homepage';
import { revalidationTargets } from './revalidation';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const sections = HOMEPAGE_KEYS.map(k => ({ key: k, content: HOMEPAGE_DEFAULTS[k] })) as HomeSection[];
const items = [{ id: 'a', quote: 'Their data lifted our evals.', name: 'Sam Lee', role: 'Head of Data, Acme AI', photo: '' }];
const html = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);

test('the built-in Team page text and leaders pass the rules', () => {
  assert.equal(validateCatalog('page_team', PAGE_TEAM_DEFAULT), null);
  assert.equal(validateCatalog('page_testimonials', PAGE_TESTIMONIALS_DEFAULT), null);
  for (const m of TEAM_DEFAULT) assert.equal(validatePeople('team_member', m), null, m.name);
  assert.deepEqual(fillSpec(CATALOG_SPEC.page_team, PAGE_TEAM_DEFAULT), PAGE_TEAM_DEFAULT);
  assert.deepEqual(fillSpec(CATALOG_SPEC.page_testimonials, PAGE_TESTIMONIALS_DEFAULT), PAGE_TESTIMONIALS_DEFAULT);
  assert.ok(PAGE_DOC_KEYS.includes('page_team') && PAGE_DOC_KEYS.includes('page_testimonials'));
  assert.equal(Object.keys(PEOPLE_SPEC).length, 2);
});

test('Team page text rules', () => {
  const bad = (mut: (d: any) => void, re: RegExp) => { const d: any = clone(PAGE_TEAM_DEFAULT); mut(d); assert.match(validateCatalog('page_team', d) ?? '', re); };
  bad(d => { d.head.title = ''; }, /Title is required/);
  bad(d => { d.mission.paragraphs = []; }, /at least 1/);
  bad(d => { d.values.items = []; }, /at least 1/);
  bad(d => { d.cta.primary.href = 'javascript:alert(1)'; }, /Link address/);
  bad(d => { d.cta.primary.label = ''; }, /Button text is required/);
  bad(d => { d.head.title = 'Hello <script>alert(1)</script>'; }, /only use|allowed|<em>/i);
  const ok: any = clone(PAGE_TEAM_DEFAULT); ok.cta.secondary = { label: '', href: '' }; ok.mission.stats = [];
  assert.equal(validateCatalog('page_team', ok), null, 'the second button and the numbers are optional');
});

test('profile and testimonial rules', () => {
  assert.match(validatePeople('team_member', { name: 'A', role: 'B', photo: '' }) ?? '', /Photo is required/);
  assert.match(validatePeople('team_member', { name: 'A', role: 'B', photo: '/a.jpg', linkedin: 'javascript:alert(1)' }) ?? '', /LinkedIn address/);
  assert.match(validatePeople('team_member', { name: '', role: 'B', photo: '/a.jpg' }) ?? '', /Name is required/);
  assert.equal(validatePeople('team_member', { name: 'A', role: 'B', photo: '/a.jpg' }), null, 'LinkedIn is optional');
  assert.match(validatePeople('testimonial', { quote: '', name: 'N' }) ?? '', /Quote is required/);
  assert.match(validatePeople('testimonial', { quote: 'x'.repeat(601), name: 'N' }) ?? '', /600/);
  assert.equal(validatePeople('testimonial', { quote: 'Great.', name: 'N' }), null, 'role and photo are optional');
  assert.equal(validatePeople('team_member', { name: 'A', role: 'B', photo: '/a.jpg', linkedin: '' }), null, 'an empty LinkedIn address is fine');
});

test('lengths count characters the way the database does (an emoji is one character)', () => {
  const d: any = clone(PAGE_TEAM_DEFAULT); d.values.items[0].icon = '🎯'.repeat(8);
  assert.equal(validateCatalog('page_team', d), null);
  d.values.items[0].icon = '🎯'.repeat(9);
  assert.match(validateCatalog('page_team', d) ?? '', /8 characters/);
});

test('the testimonials block is drawn only when there is something to show, and sits after the case studies', () => {
  assert.equal(html(createElement(Testimonials, { doc: PAGE_TESTIMONIALS_DEFAULT, items: [], alt: false })), '');
  const without = html(createElement(HomeSections, { sections }));
  assert.equal(html(createElement(HomeSections, { sections, testimonials: { doc: PAGE_TESTIMONIALS_DEFAULT, items: [] } })), without, 'no testimonials: the homepage is byte-for-byte the same');
  const withT = html(createElement(HomeSections, { sections, testimonials: { doc: PAGE_TESTIMONIALS_DEFAULT, items } }));
  const iT = withT.indexOf('id="testimonials"'), iC = withT.indexOf('case-studies-grid'), iP = withT.indexOf('process-step');
  assert.ok(iC > -1 && iT > iC && (iP === -1 || iT < iP), 'between the case studies and "how we work"');
  assert.ok(withT.includes('Their data lifted our evals.') && withT.includes('Head of Data, Acme AI'));
  const hidden = sections.filter(s => s.key !== 'case_studies');
  const h = html(createElement(HomeSections, { sections: hidden, testimonials: { doc: PAGE_TESTIMONIALS_DEFAULT, items } }));
  assert.ok(h.includes('id="testimonials"'), 'still shown when the case studies are hidden');
});

test('testimonial text and headings are never raw HTML', () => {
  const evil = [{ id: 'x', quote: '<script>alert(1)</script>', name: '<img src=x onerror=alert(1)>', role: '', photo: '' }];
  const out = html(createElement(Testimonials, { doc: { ...PAGE_TESTIMONIALS_DEFAULT, title: 'A <em>b</em> <script>x</script>' }, items: evil, alt: false }));
  assert.ok(!out.includes('<script') && !out.includes('<img src=x'), 'no markup injected');
  assert.ok(html(createElement(Rich, { text: 'Built to make <em>AI</em><br/>trusted' })).includes('<em>AI</em><br/>'));
});

test('team and testimonial changes refresh the right pages', () => {
  assert.deepEqual(revalidationTargets('cms_team')?.paths, ['/team']);
  assert.deepEqual(revalidationTargets('cms_testimonials')?.paths, ['/']);
});
