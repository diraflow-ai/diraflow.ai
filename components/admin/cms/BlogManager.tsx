'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabase } from '@/lib/supabase';
import BlogBody from '@/components/BlogBody';
import '@/components/blog-post.css';
import { CMS_STATUSES, CMS_STATUS_LABEL, SLUG_RE, isLive, slugify, type CmsStatus } from '@/lib/cms/types';
import { fillPost, isBlankBlock, newPostDoc, readingMinutes, validatePostDoc, DEFAULT_ACCENT, type PostDoc } from '@/lib/cms/blog-spec';
import { deleteContent, friendlyError, logActivity, refreshPublicSite, setStatus, startPreview } from './api';
import BlockEditor from './BlockEditor';
import ConfirmDialog from './ConfirmDialog';
import { AssetInput, ColorInput, StringListEditor, TextInput, ToggleInput } from './FormParts';
import LifecycleBar from './LifecycleBar';
import StatusBadge from './StatusBadge';
import { stable } from './stable';
import './cms.css';

const TABLE = 'cms_posts' as const;
type Notice = { kind: 'ok' | 'warn' | 'err'; text: string } | null;
const STALE_NOTE = ' The blog refreshes on its own within 5 minutes.';

type ListRow = { id: string; slug: string; title: string; category: string; featured: boolean; published_on: string; status: CmsStatus; scheduled_at: string | null; updated_at: string };
type PostRow = ListRow & Record<string, unknown>;

export default function BlogManager() {
  const [rows, setRows] = useState<ListRow[] | null>(null);
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const [loadError, setLoadError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | CmsStatus>('all');
  const [editing, setEditing] = useState<{ row: ListRow | null } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey(k => k + 1), []);

  useEffect(() => {
    let live = true;
    (async () => {
      const sb = getSupabase();
      const [posts, drafts] = await Promise.all([
        sb.from('cms_posts').select('id,slug,title,category,featured,published_on,status,scheduled_at,updated_at').order('published_on', { ascending: false }).order('created_at', { ascending: false }),
        sb.from('cms_post_drafts').select('post_id'),
      ]);
      if (!live) return;
      if (posts.error) { setLoadError(friendlyError(posts.error)); return; }
      setLoadError(null);
      setRows((posts.data ?? []) as ListRow[]);
      setPendingIds(new Set(((drafts.data ?? []) as { post_id: string }[]).map(d => d.post_id)));
    })();
    return () => { live = false; };
  }, [reloadKey]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows ?? []).filter(r => (statusFilter === 'all' || r.status === statusFilter)
      && (!needle || r.title.toLowerCase().includes(needle) || r.slug.includes(needle) || r.category.toLowerCase().includes(needle)));
  }, [rows, q, statusFilter]);

  if (editing) return <PostEditor key={editing.row?.id ?? 'new'} initial={editing.row} onClose={() => { setEditing(null); reload(); }} />;

  return (
    <div className="cms-wrap">
      <div className="cms-toolbar">
        <input className="cms-input" type="search" placeholder="Search posts…" value={q} onChange={e => setQ(e.target.value)} aria-label="Search posts" />
        <select className="cms-input cms-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value as 'all' | CmsStatus)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          {CMS_STATUSES.map(s => <option key={s} value={s}>{CMS_STATUS_LABEL[s]}</option>)}
        </select>
        <button type="button" className="adm-btn adm-btn-primary" onClick={() => setEditing({ row: null })}>New post</button>
      </div>

      {loadError && (
        <p className="adm-msg adm-msg-err" role="alert">
          Could not load posts: {loadError}
          {/cms_posts|does not exist|schema cache/i.test(loadError) && ' Run the Phase 7 blog migration in the Supabase SQL Editor first (see the install guide).'}
        </p>
      )}
      {!rows && !loadError && <div className="adm-boot" style={{ minHeight: 160 }}><span className="adm-spinner" /></div>}
      {rows && rows.length === 0 && (
        <div className="cms-empty">
          <h2>No blog posts yet</h2>
          <p>Write a post, preview it on the blog, then publish it.</p>
          <button type="button" className="adm-btn adm-btn-primary" onClick={() => setEditing({ row: null })}>Write the first post</button>
        </div>
      )}
      {rows && rows.length > 0 && visible.length === 0 && <div className="cms-empty"><p>No posts match your search.</p></div>}

      {visible.length > 0 && (
        <div className="cms-table-wrap">
          <table className="cms-table">
            <thead><tr><th>Post</th><th>Status</th><th>Date</th><th>Category</th></tr></thead>
            <tbody>
              {visible.map(r => (
                <tr key={r.id}>
                  <td>
                    <button type="button" className="cms-link" onClick={() => setEditing({ row: r })}>
                      <strong>{r.featured ? '★ ' : ''}{r.title || 'Untitled post'}</strong><span>/blog-posts/{r.slug}</span>
                    </button>
                  </td>
                  <td>
                    <StatusBadge status={r.status} scheduledAt={r.scheduled_at} />
                    {pendingIds.has(r.id) && <span className="cms-badge cms-badge-scheduled" style={{ marginLeft: 6 }}>Unpublished changes</span>}
                  </td>
                  <td>{r.published_on}</td>
                  <td>{r.category || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---- Editor -----------------------------------------------------------------------------------------------------------

/** Trims text, drops empty tags, related slots and blank blocks, and fills in the reading time if it was left blank. */
function normalize(d: PostDoc): PostDoc {
  const t = (s: string) => s.trim();
  return {
    ...d,
    title: t(d.title), excerpt: t(d.excerpt), blurb: t(d.blurb), category: t(d.category), accent: t(d.accent),
    tags: d.tags.map(t).filter(Boolean), image: t(d.image), image_alt: t(d.image_alt),
    author: { name: t(d.author.name), role: t(d.author.role), avatar: t(d.author.avatar) },
    related: d.related.filter(Boolean),
    body: d.body.filter(b => !isBlankBlock(b)),
    seo: { title: t(d.seo.title), description: t(d.seo.description), og_title: t(d.seo.og_title), og_description: t(d.seo.og_description), og_image: t(d.seo.og_image) },
    read_minutes: d.read_minutes ?? readingMinutes({ body: d.body, read_minutes: null }),
  };
}
const columnsOf = (d: PostDoc, slug: string) => ({ slug, ...d });

/** A stored reading time that matches the calculated one is shown as "automatic" (blank). */
const forEditing = (d: PostDoc): PostDoc => ({ ...d, read_minutes: d.read_minutes === readingMinutes({ body: d.body, read_minutes: null }) ? null : d.read_minutes });

function PostEditor({ initial, onClose }: { initial: ListRow | null; onClose: () => void }) {
  const [row, setRow] = useState<PostRow | null>(null);
  const [loading, setLoading] = useState(!!initial);
  const [doc, setDoc] = useState<PostDoc>(() => newPostDoc());
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(!!initial);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [others, setOthers] = useState<{ slug: string; title: string; category: string; author: PostDoc['author'] }[]>([]);

  const snap = (d: PostDoc = doc, s: string = slug) => stable({ d, s });
  const dirty = !loading && snap() !== saved;
  const live = !!row && isLive(row.status as CmsStatus, row.scheduled_at);

  /** Loads the post and any waiting changes into the form. */
  const load = useCallback(async (id: string) => {
    const sb = getSupabase();
    const [p, d] = await Promise.all([
      sb.from('cms_posts').select('*').eq('id', id).single(),
      sb.from('cms_post_drafts').select('content').eq('post_id', id).maybeSingle(),
    ]);
    if (p.error) throw p.error;
    const r = p.data as PostRow;
    const working = forEditing(fillPost(d.data?.content ?? r));
    setRow(r); setDoc(working); setSlug(r.slug); setPending(!!d.data?.content); setSaved(snap(working, r.slug));
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (initial) await load(initial.id); else setSaved(snap(newPostDoc(), ''));
      } catch (e) { if (alive) setNotice({ kind: 'err', text: friendlyError(e) }); }
      if (alive) setLoading(false);
    })();
    (async () => {
      const { data } = await getSupabase().from('cms_posts').select('slug,title,category,author').order('published_on', { ascending: false });
      if (alive && data) setOthers(data as typeof others);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categories = useMemo(() => [...new Set(others.map(o => o.category).filter(Boolean))], [others]);
  const authors = useMemo(() => {
    const m = new Map<string, PostDoc['author']>();
    for (const o of others) if (o.author?.name && !m.has(o.author.name)) m.set(o.author.name, { name: o.author.name, role: o.author.role ?? '', avatar: o.author.avatar ?? '' });
    return [...m.values()];
  }, [others]);

  const set = <K extends keyof PostDoc>(k: K, v: PostDoc[K]) => setDoc(d => ({ ...d, [k]: v }));

  /** Checks the form and writes it: to the post itself, or (for a live post) to its waiting changes. Returns the post row, or null with the reason shown. */
  async function save(opts: { forLive?: boolean } = {}): Promise<PostRow | null> {
    const d = normalize(doc);
    if (!SLUG_RE.test(slug) || slug.length > 80) { setNotice({ kind: 'err', text: 'The web address can only use lowercase letters, numbers and single hyphens.' }); return null; }
    const err = validatePostDoc(d, { live: live || !!opts.forLive });
    if (err) { setShowErrors(true); setNotice({ kind: 'err', text: err }); return null; }
    const sb = getSupabase();

    if (!row) {
      const { data, error } = await sb.from('cms_posts').insert(columnsOf(d, slug)).select('*').single();
      if (error) { setNotice({ kind: 'err', text: friendlyError(error) }); return null; }
      const r = data as PostRow;
      void logActivity('create', TABLE, r.id, r.slug);
      setRow(r); setSaved(snap()); setShowErrors(false);
      setNotice({ kind: 'ok', text: 'Draft created. Preview it on the blog, then publish when you are ready.' });
      return r;
    }

    if (!live) {
      const { data, error } = await sb.from('cms_posts').update(columnsOf(d, slug)).eq('id', row.id).select('*').single();
      if (error) { setNotice({ kind: 'err', text: friendlyError(error) }); return null; }
      await sb.from('cms_post_drafts').delete().eq('post_id', row.id);
      void logActivity('edit', TABLE, row.id, slug);
      setRow(data as PostRow); setPending(false); setSaved(snap()); setShowErrors(false);
      setNotice({ kind: 'ok', text: 'Draft saved.' });
      return data as PostRow;
    }

    // Live post: keep the visible version as it is and store the edits as waiting changes.
    if (slug !== row.slug) { setNotice({ kind: 'err', text: 'A live post keeps its web address, so existing links keep working. Unpublish the post first to change it.' }); return null; }
    const unchanged = stable(normalize(forEditing(fillPost(row)))) === stable(d);
    if (unchanged) {
      await sb.from('cms_post_drafts').delete().eq('post_id', row.id);
      setPending(false); setSaved(snap()); setShowErrors(false);
      setNotice({ kind: 'ok', text: 'No changes to the published post.' });
      return row;
    }
    const { error } = await sb.from('cms_post_drafts').upsert({ post_id: row.id, content: d }, { onConflict: 'post_id' });
    if (error) { setNotice({ kind: 'err', text: friendlyError(error) }); return null; }
    void logActivity('draft', TABLE, row.id, slug);
    setPending(true); setSaved(snap()); setShowErrors(false);
    setNotice({ kind: 'ok', text: 'Changes saved. Visitors still see the published version until you press “Publish changes”.' });
    return row;
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true); setNotice(null);
    try { await fn(); } catch (e) { setNotice({ kind: 'err', text: friendlyError(e) }); } finally { setBusy(false); }
  }
  const onSave = () => run(async () => { await save(); });

  /** Saves pending edits first, so a status change never applies to an older version of the text. */
  const change = (status: CmsStatus, done: string, scheduledAt?: string) => run(async () => {
    const goingLive = status === 'published' || status === 'scheduled';
    if (goingLive) {
      const err = validatePostDoc(normalize(doc), { live: true });
      if (err) { setShowErrors(true); setNotice({ kind: 'err', text: err + ' Complete this before publishing.' }); return; }
    }
    const r = dirty || !row ? await save({ forLive: goingLive }) : row;
    if (!r) return;
    const wasLive = isLive(r.status as CmsStatus, r.scheduled_at);
    const { refreshed } = await setStatus(TABLE, r.id, status, scheduledAt);
    if (wasLive && !goingLive && pending) {
      // Taking a live post down keeps the edits that were waiting: they become the draft's content.
      const sb = getSupabase();
      const { error } = await sb.from('cms_posts').update(columnsOf(normalize(doc), r.slug)).eq('id', r.id);
      if (!error) await sb.from('cms_post_drafts').delete().eq('post_id', r.id);
    }
    await load(r.id);
    setNotice(refreshed ? { kind: 'ok', text: done } : { kind: 'warn', text: done + ' The blog could not be refreshed right now.' + STALE_NOTE });
  });

  const publishChanges = () => run(async () => {
    if (!row) return;
    if (dirty) { const r = await save(); if (!r) return; }
    const { error } = await getSupabase().rpc('cms_publish_post_draft', { p_id: row.id });
    if (error) throw error;
    const ok = await refreshPublicSite(TABLE, [row.slug]);
    await load(row.id);
    setNotice(ok ? { kind: 'ok', text: 'Changes published. The post is updated.' } : { kind: 'warn', text: 'Changes published, but the blog could not be refreshed right now.' + STALE_NOTE });
  });

  const discardChanges = () => run(async () => {
    if (!row) return;
    const { error } = await getSupabase().rpc('cms_discard_post_draft', { p_id: row.id });
    if (error) throw error;
    setConfirmDiscard(false);
    await load(row.id);
    setNotice({ kind: 'ok', text: 'Waiting changes discarded. The form shows the published post again.' });
  });

  const onPreview = () => {
    const tab = window.open('about:blank', '_blank');
    void run(async () => {
      const r = dirty || !row ? await save() : row;
      if (!r) { tab?.close(); return; }
      try {
        const url = await startPreview(`/blog-posts/${r.slug}`);
        if (tab) tab.location.href = url; else window.location.href = url;
      } catch (e) { tab?.close(); throw e; }
    });
  };

  const onDelete = () => run(async () => {
    if (!row) return;
    await deleteContent(TABLE, row.id);
    setConfirmDelete(false); onClose();
  });

  if (loading) return <div className="cms-wrap"><div className="adm-boot" style={{ minHeight: 160 }}><span className="adm-spinner" /></div>{notice && <p className="cms-notice cms-notice-err">{notice.text}</p>}</div>;

  const relatedSlots = [0, 1, 2].map(i => doc.related[i] ?? '');
  const setRelated = (i: number, v: string) => { const n = relatedSlots.slice(); n[i] = v; set('related', n.filter(Boolean)); };
  const auto = readingMinutes({ body: doc.body, read_minutes: null });

  return (
    <div className="cms-wrap">
      <button type="button" className="cms-back" onClick={() => { if (!dirty || window.confirm('Leave without saving your changes?')) onClose(); }}>← All posts</button>

      <div className="cms-editor-head">
        <h2>{row ? (doc.title || 'Untitled post') : 'New post'}</h2>
        {row && <StatusBadge status={row.status as CmsStatus} scheduledAt={row.scheduled_at} />}
        {dirty && <span className="cms-unsaved">Unsaved changes</span>}
      </div>

      <LifecycleBar
        status={(row?.status as CmsStatus | undefined) ?? null} busy={busy}
        onSave={onSave} onPreview={onPreview}
        onPublish={() => change('published', 'Published. The post is live on the blog.')}
        onSchedule={iso => change('scheduled', 'Scheduled. The post will appear automatically.', iso)}
        onUnpublish={() => change('unpublished', 'Unpublished. The post is no longer on the blog.')}
        onArchive={() => change('archived', 'Archived. The post is no longer on the blog.')}
        onToDraft={() => change('draft', 'Moved back to draft.')}
        onDelete={() => setConfirmDelete(true)}
      />

      {live && pending && (
        <div className="cms-notice cms-notice-warn" role="status">
          <strong>This post has changes that are not published.</strong> Visitors still see the published version.
          <div className="cms-bar" style={{ marginTop: '.5rem' }}>
            <button type="button" className="adm-btn adm-btn-primary" onClick={publishChanges} disabled={busy}>Publish changes</button>
            <button type="button" className="adm-btn adm-btn-ghost cms-danger-text" onClick={() => setConfirmDiscard(true)} disabled={busy}>Discard changes</button>
          </div>
        </div>
      )}
      {live && !pending && <p className="cms-hint">This post is live. Your edits are saved as waiting changes and only go public when you press “Publish changes”.</p>}

      {notice && <p role={notice.kind === 'err' ? 'alert' : 'status'} className={'cms-notice cms-notice-' + notice.kind}>{notice.text}</p>}

      <div className="cms-form">
        <label className="cms-field"><span>Title * <small>{doc.title.length}/200</small></span>
          <input className="cms-input" value={doc.title} maxLength={200} onChange={e => { set('title', e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }} />
        </label>
        <label className="cms-field"><span>Web address</span>
          <div className="cms-slug"><em>/blog-posts/</em>
            <input className="cms-input" value={slug} maxLength={80} disabled={live} onChange={e => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }} />
          </div>
          {live && <small>A live post keeps its web address so existing links keep working. Unpublish it to change it.</small>}
        </label>
        <TextInput label="Summary" required value={doc.excerpt} max={400} multiline rows={3} hint="Shown on the blog page and used for search results unless you set a description below." onChange={v => set('excerpt', v)} />
        <TextInput label="Short summary for “More from the blog” cards" value={doc.blurb} max={160} hint="Optional. Falls back to the summary." onChange={v => set('blurb', v)} />

        <fieldset className="cms-fieldset"><legend>Category and look</legend>
          <div className="cms-two">
            <label className="cms-field"><span>Category * <small>{doc.category.length}/40</small></span>
              <input className="cms-input" list="cms-blog-cats" value={doc.category} maxLength={40} onChange={e => set('category', e.target.value)} />
              <datalist id="cms-blog-cats">{categories.map(c => <option key={c} value={c} />)}</datalist>
              <small>The blog page has a filter button for each category.</small>
            </label>
            <ColorInput label="Accent color" value={doc.accent} onChange={v => set('accent', v)} hint={`Colors the category label on the post. Blank uses the default (${DEFAULT_ACCENT}).`} />
          </div>
          <ToggleInput label="Featured post" checked={doc.featured} onChange={v => set('featured', v)} hint="The newest featured post is shown large at the top of the blog page." />
          <div className="cms-field"><span>Tags <small>optional, up to 8</small></span>
            <StringListEditor items={doc.tags} max={8} noun="Tag" maxLen={30} onChange={v => set('tags', v)} />
          </div>
        </fieldset>

        <fieldset className="cms-fieldset"><legend>Featured image</legend>
          <AssetInput label="Image *" value={doc.image} onChange={v => set('image', v)} hint="Shown at the top of the post and on its blog card." />
          {doc.image && /^(\/|https:\/\/)/.test(doc.image) && <img src={doc.image} alt="" className="cms-thumb" />}
          <TextInput label="Description for people who cannot see the image" required value={doc.image_alt} max={200} onChange={v => set('image_alt', v)} />
        </fieldset>

        <fieldset className="cms-fieldset"><legend>Author, date and reading time</legend>
          {authors.length > 0 && (
            <label className="cms-field"><span>Use an author from another post</span>
              <select className="cms-input cms-select" value="" onChange={e => { const a = authors.find(x => x.name === e.target.value); if (a) set('author', a); }}>
                <option value="">Choose…</option>
                {authors.map(a => <option key={a.name} value={a.name}>{a.name}</option>)}
              </select>
            </label>
          )}
          <div className="cms-two">
            <TextInput label="Author name" required value={doc.author.name} max={60} onChange={v => set('author', { ...doc.author, name: v })} />
            <TextInput label="Author role" value={doc.author.role} max={80} placeholder="Sales Department · Diraflow" onChange={v => set('author', { ...doc.author, role: v })} />
          </div>
          <AssetInput label="Author photo" value={doc.author.avatar} onChange={v => set('author', { ...doc.author, avatar: v })} />
          <div className="cms-two">
            <label className="cms-field"><span>Date shown on the post *</span>
              <input className="cms-input" type="date" value={doc.published_on} onChange={e => set('published_on', e.target.value)} />
              <small>Also decides the order on the blog page (newest first).</small>
            </label>
            <label className="cms-field"><span>Reading time <small>minutes</small></span>
              <input className="cms-input" type="number" min={1} max={120} value={doc.read_minutes ?? ''} placeholder={`Automatic (about ${auto})`}
                onChange={e => set('read_minutes', e.target.value === '' ? null : Math.round(Number(e.target.value)))} />
              <small>Leave blank to calculate it from the text when you save.</small>
            </label>
          </div>
        </fieldset>

        <fieldset className="cms-fieldset"><legend>Content</legend>
          <BlockEditor blocks={doc.body} onChange={b => set('body', b)} showErrors={showErrors} />
          <div className="cms-bar" style={{ marginTop: '.75rem' }}>
            <button type="button" className="adm-btn adm-btn-ghost" onClick={() => setShowPreview(s => !s)} aria-expanded={showPreview}>{showPreview ? 'Hide formatted preview' : 'Show formatted preview'}</button>
          </div>
          {showPreview && (
            <div className="pg-bp cms-body-preview"><article className="bp-post-body"><BlogBody blocks={doc.body} /></article></div>
          )}
        </fieldset>

        <fieldset className="cms-fieldset"><legend>More from the blog</legend>
          <small className="cms-hint">Choose up to three posts to suggest at the bottom of this post. Leave all blank to suggest the newest posts in the same category.</small>
          <div className="cms-three">
            {relatedSlots.map((s, i) => (
              <label className="cms-field" key={i}><span>Suggestion {i + 1}</span>
                <select className="cms-input cms-select" value={s} onChange={e => setRelated(i, e.target.value)}>
                  <option value="">None</option>
                  {others.filter(o => o.slug !== slug).map(o => <option key={o.slug} value={o.slug}>{o.title || o.slug}</option>)}
                </select>
              </label>
            ))}
          </div>
        </fieldset>

        <details className="cms-fieldset">
          <summary><strong>Search and sharing</strong> <small>optional, falls back to the title and summary</small></summary>
          <TextInput label="Page title" value={doc.seo.title} max={120} placeholder={`${doc.title || 'Post title'} — Diraflow`} onChange={v => set('seo', { ...doc.seo, title: v })} />
          <TextInput label="Description" value={doc.seo.description} max={320} multiline rows={2} onChange={v => set('seo', { ...doc.seo, description: v })} />
          <TextInput label="Title when shared" value={doc.seo.og_title} max={120} onChange={v => set('seo', { ...doc.seo, og_title: v })} />
          <TextInput label="Description when shared" value={doc.seo.og_description} max={320} multiline rows={2} onChange={v => set('seo', { ...doc.seo, og_description: v })} />
          <AssetInput label="Image when shared" value={doc.seo.og_image} onChange={v => set('seo', { ...doc.seo, og_image: v })} hint="Blank uses the featured image." />
        </details>
      </div>

      <ConfirmDialog open={confirmDelete} title="Delete this post?" danger busy={busy} confirmLabel="Delete post"
        message="The post is removed from the blog and the CMS. A copy stays in the revision history."
        onConfirm={onDelete} onCancel={() => setConfirmDelete(false)} />
      <ConfirmDialog open={confirmDiscard} title="Discard the waiting changes?" danger busy={busy} confirmLabel="Discard changes"
        message="Your unpublished edits to this post are thrown away. The published post is not affected."
        onConfirm={discardChanges} onCancel={() => setConfirmDiscard(false)} />
    </div>
  );
}
