/* eslint-disable @typescript-eslint/no-explicit-any -- these tests deliberately build malformed content to check it is refused */
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as cheerio from 'cheerio';
import BlogBody from '../../components/BlogBody';
import {
  POST_SPEC, badLinkTarget, escapeInline, fillPost, formatPostDate, inlineToPlain, newBlock, newPostDoc, parseInline, postSeo, readingMinutes,
  validateBlock, validateBlocks, validatePostDoc, thumbUrl, isBlankBlock, BLOCK_TYPES, type Block, type PostDoc,
} from './blog-spec';
import { POSTS_DEFAULT } from './blog-defaults';
import { revalidationTargets } from './revalidation';

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
const first = () => clone(POSTS_DEFAULT[0].doc);

/**
 * Reduces HTML to a comparable form: tag names, sorted attributes, whitespace collapsed to single spaces (code blocks are
 * kept exactly). Spaces next to block-level tags are dropped because browsers ignore them, but spaces around inline
 * elements (bold, italic, links) are kept, so a missing space between words is caught.
 */
function canon(html: string): string {
  const $ = cheerio.load(html, null, false);
  const walk = (n: any, inPre: boolean): string => {
    if (n.type === 'text') return inPre ? n.data : n.data.replace(/\s+/g, ' ');
    if (n.type !== 'tag') return '';
    const attrs = Object.entries(n.attribs ?? {}).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}="${v}"`).join(' ');
    const pre = inPre || n.name === 'pre';
    return `<${n.name}${attrs ? ' ' + attrs : ''}>${n.children.map((c: any) => walk(c, pre)).join('')}</${n.name}>`;
  };
  const raw = $.root().contents().toArray().map((n: any) => walk(n, false)).join('');
  return raw.replace(/ *(<\/?(?:p|div|h[1-6]|ul|ol|li|table|thead|tbody|tr|th|td|blockquote|figure|figcaption|cite)(?: [^>]*)?>) */g, '$1');
}
const render = (blocks: Block[]) => renderToStaticMarkup(createElement(BlogBody, { blocks }));

test('every built-in post passes the rules as a live post', () => {
  assert.equal(POSTS_DEFAULT.length, 7);
  for (const { slug, doc } of POSTS_DEFAULT) assert.equal(validatePostDoc(doc, { live: true }), null, slug);
});

test('rendering the converted blocks gives back the original post HTML (six HTML posts)', t => {
  for (const { slug, doc } of POSTS_DEFAULT) {
    const file = join(process.cwd(), 'content', 'blog', `${slug}.html`);
    if (!existsSync(file)) continue; // the seventh post was a hand-written page; it was checked when it was converted
    assert.equal(canon(render(doc.body)), canon(readFileSync(file, 'utf8')), `${slug} changed when converted`);
  }
  t.diagnostic('compared whichever original HTML files are present');
});

test('inline formatting: bold, italic, links, escapes and unclosed marks', () => {
  assert.deepEqual(parseInline('a **b** *c* d'), ['a ', { b: ['b'] }, ' ', { i: ['c'] }, ' d']);
  assert.deepEqual(parseInline('see [us](/contact) now'), ['see ', { a: '/contact', t: 'us' }, ' now']);
  assert.deepEqual(parseInline('2 \\* 3 \\[x\\]'), ['2 * 3 [x]']);
  assert.deepEqual(parseInline('unclosed **mark'), ['unclosed **mark']);
  assert.deepEqual(parseInline('[bad](javascript:alert(1))'), ['[bad](javascript:alert(1))']);
  assert.equal(inlineToPlain('**Bold** and [link](https://x.io)'), 'Bold and link');
  for (const s of ['a*b', 'x [y](z) **', '\\', 'p < q > r', '1 ** 2 * 3 [a]']) assert.equal(inlineToPlain(escapeInline(s)), s, `escape round trip: ${s}`);
});

test('link addresses are checked everywhere, including ones that are not parsed as links', () => {
  assert.equal(badLinkTarget('[ok](/contact) [ok2](https://a.io) [m](mailto:a@b.co) [h](#top)'), null);
  assert.equal(badLinkTarget('[x](javascript:alert(1))'), 'javascript:alert(1'); // the address ends at the first )
  assert.equal(badLinkTarget('[x](data:text/html,hi)'), 'data:text/html,hi');
  assert.equal(badLinkTarget('[x](//evil.com)'), '//evil.com');
  assert.equal(badLinkTarget('oops ](not a link)'), 'not a link');
  const d = first(); d.body = [{ type: 'p', text: 'click [here](javascript:alert(1))' }];
  assert.match(validatePostDoc(d) ?? '', /link address/);
});

test('block rules', () => {
  for (const t of BLOCK_TYPES) {
    const b = newBlock(t);
    assert.ok(validateBlock(b, 1), `${t}: an empty new block must not be valid yet`);
  }
  assert.equal(validateBlock({ type: 'p', text: 'Hello' }, 1), null);
  assert.match(validateBlock({ type: 'p', text: 'x'.repeat(3001) }, 1) ?? '', /3000/);
  assert.match(validateBlock({ type: 'nope' }, 3) ?? '', /unknown type/);
  assert.match(validateBlock({ type: 'image', src: 'javascript:alert(1)', alt: 'a', caption: '' }, 1) ?? '', /image must be/);
  assert.match(validateBlock({ type: 'image', src: '//evil.com/a.png', alt: 'a', caption: '' }, 1) ?? '', /image must be/);
  assert.match(validateBlock({ type: 'table', head: ['a', 'b'], rows: [['1']] }, 1) ?? '', /must have 2 cells/);
  assert.match(validateBlock({ type: 'stats', items: [{ num: '1', label: 'a' }] }, 1) ?? '', /at least 2/);
  assert.match(validateBlock({ type: 'compare', columns: [] }, 1) ?? '', /exactly two/);
  assert.match(validateBlocks(Array.from({ length: 151 }, () => ({ type: 'p', text: 'x' }))) ?? '', /at most 150/);
  assert.match(validateBlocks([], { requireContent: true }) ?? '', /Add some content/);
  assert.equal(validateBlocks([]), null);
});

test('post rules', () => {
  const ok = first();
  assert.equal(validatePostDoc(ok, { live: true }), null);
  for (const [k, v, re] of [
    ['title', '', /Title is required/], ['excerpt', '', /Summary is required/], ['category', '', /Category is required/],
    ['image', 'javascript:alert(1)', /Featured image/], ['image', '', /Featured image is required/], ['accent', 'red', /Accent color/],
    ['published_on', '2026-02-30', /real date/], ['published_on', 'yesterday', /real date/], ['read_minutes', 0, /between 1 and 120/], ['read_minutes', 2.5, /whole number/],
  ] as const) { const d: any = clone(ok); d[k] = v; assert.match(validatePostDoc(d, { live: true }) ?? '', re, `${k}`); }
  const d: any = clone(ok); d.author.name = ''; assert.match(validatePostDoc(d, { live: true }) ?? '', /Author: Name is required/); assert.equal(validatePostDoc(d), null, 'a draft needs no author yet');
  d.author.name = 'A'; d.tags = Array.from({ length: 9 }, () => 't'); assert.match(validatePostDoc(d) ?? '', /at most 8/);
  const blankDraft: any = newPostDoc(); blankDraft.title = 'Idea'; blankDraft.body = [];
  assert.equal(validatePostDoc(blankDraft), null, 'a draft with only a title saves');
  blankDraft.title = ''; assert.match(validatePostDoc(blankDraft) ?? '', /Title is required/);
  const live: any = clone(ok); live.body = [];
  assert.equal(validatePostDoc(live), null, 'a draft may be empty');
  assert.match(validatePostDoc(live, { live: true }) ?? '', /Add some content/);
});

test('fillPost fills gaps and keeps the reading time optional', () => {
  const p = fillPost({ title: 'x', body: 'nope' });
  assert.equal(p.read_minutes, null); assert.deepEqual(p.body, []); assert.deepEqual(p.tags, []); assert.equal(p.author.name, '');
  assert.equal(fillPost({ read_minutes: 5 }).read_minutes, 5);
  assert.equal(Object.keys(POST_SPEC.t === 'obj' ? POST_SPEC.fields : {}).length, 12);
});

test('helpers: dates, reading time, search appearance', () => {
  assert.equal(formatPostDate('2026-04-14'), 'Apr 14, 2026');
  assert.equal(formatPostDate('2026-12-01'), 'Dec 1, 2026');
  const d: PostDoc = newPostDoc('2026-01-01'); d.body = [{ type: 'p', text: Array.from({ length: 440 }, () => 'w').join(' ') }];
  assert.equal(readingMinutes(d), 2); d.read_minutes = 9; assert.equal(readingMinutes(d), 9);
  d.read_minutes = null; d.body = []; assert.equal(readingMinutes(d), 1);
  const s = postSeo({ title: 'T', excerpt: 'E', image: '/i.png', seo: { title: '', description: '', og_title: '', og_description: '', og_image: '' } });
  assert.deepEqual(s, { title: 'T — Diraflow', description: 'E', ogTitle: 'T — Diraflow', ogDescription: 'E', ogImage: '/i.png' });
});

test('blocks nobody filled in are recognised as blank, and filled ones never are', () => {
  for (const type of BLOCK_TYPES) assert.equal(isBlankBlock(newBlock(type)), true, `${type} (new)`);
  for (const { slug, doc } of POSTS_DEFAULT) for (const b of doc.body) assert.equal(isBlankBlock(b), false, `${slug}: ${b.type}`);
  assert.equal(isBlankBlock({ type: 'list', ordered: true, items: ['', '  '] }), true);
  assert.equal(isBlankBlock({ type: 'callout', tone: 'info', label: '', text: 'x' }), false);
});

test('card images: Unsplash images are resized, everything else is left alone', () => {
  assert.equal(thumbUrl('https://images.unsplash.com/photo-1?q=80&w=1400&auto=format&fit=crop', 700), 'https://images.unsplash.com/photo-1?q=80&w=700&auto=format&fit=crop');
  assert.equal(thumbUrl('https://images.unsplash.com/photo-1', 900), 'https://images.unsplash.com/photo-1?w=900');
  assert.equal(thumbUrl('/assets/a.jpg', 700), '/assets/a.jpg');
  assert.equal(thumbUrl('https://x.supabase.co/storage/v1/object/public/cms-media/a.png', 700), 'https://x.supabase.co/storage/v1/object/public/cms-media/a.png');
  assert.equal(thumbUrl('not a url', 700), 'not a url');
});

test('the renderer never emits raw HTML from text', () => {
  const html = render([{ type: 'p', text: '<script>alert(1)</script> <img src=x onerror=alert(1)> **ok**' }, { type: 'code', text: '<b>x</b>' }]);
  assert.ok(!html.includes('<script') && !html.includes('<img') && !html.includes('<b>'));
  assert.ok(html.includes('&lt;script&gt;') && html.includes('<strong>ok</strong>'));
});

test('blog changes refresh the blog pages', () => {
  const t = revalidationTargets('cms_posts', 'my-post');
  assert.ok(t, 'cms_posts must be a known target');
  assert.ok(t.paths.includes('/blog') && t.paths.includes('/blog-posts/my-post'));
});
