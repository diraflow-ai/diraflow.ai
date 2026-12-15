'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { getSupabase } from '@/lib/supabase';
import { CMS_STATUSES, CMS_STATUS_LABEL, SLUG_RE, isLive, pageSeoKey, slugify, type CmsStatus } from '@/lib/cms/types';
import {
  PAGE_KINDS, PAGE_KIND_LABEL, fillPage, isBlankPageBlock, isRootPage, newPageDoc, pageUrlPath, validatePageDoc, validatePageSeo,
  type PageDoc, type PageKind, type PageSeoDoc,
} from '@/lib/cms/page-spec';
import { deleteContent, friendlyError, logActivity, refreshPublicSite, setStatus, startPreview } from './api';
import ConfirmDialog from './ConfirmDialog';
import { AssetInput, ListEditor, RichInput, TextInput, ToggleInput } from './FormParts';
import LifecycleBar from './LifecycleBar';
import PageBlockEditor from './PageBlockEditor';
import StatusBadge from './StatusBadge';
import { stable } from './stable';
import './cms.css';

const TABLE = 'cms_pages' as const;
type Notice = { kind: 'ok' | 'warn' | 'err'; text: string } | null;
const STALE_NOTE = ' The live site refreshes on its own within 5 minutes.';

type ListRow = { id: string; slug: string; title: string; status: CmsStatus; scheduled_at: string | null; updated_at: string };
type PageRow = ListRow & { content: unknown };
const emptySeo = (): PageSeoDoc => ({ title: '', description: '', og_image: '', canonical_url: '', noindex: false });

export default function PagesManager() {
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
      const [pages, drafts] = await Promise.all([
        sb.from('cms_pages').select('id,slug,title,status,scheduled_at,updated_at').order('updated_at', { ascending: false }),
        sb.from('cms_page_drafts').select('page_id'),
      ]);
      if (!live) return;
      if (pages.error) { setLoadError(friendlyError(pages.error)); return; }
      setLoadError(null);
      setRows((pages.data ?? []) as ListRow[]);
      setPendingIds(new Set(((drafts.data ?? []) as { page_id: string }[]).map(d => d.page_id)));
    })();
    return () => { live = false; };
  }, [reloadKey]);

  const visible = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (rows ?? []).filter(r => (statusFilter === 'all' || r.status === statusFilter) && (!needle || r.title.toLowerCase().includes(needle) || r.slug.includes(needle)));
  }, [rows, q, statusFilter]);

  if (editing) return <PageEditor key={editing.row?.id ?? 'new'} initial={editing.row} onClose={() => { setEditing(null); reload(); }} />;

  return (
    <div className="cms-wrap">
      <div className="cms-toolbar">
        <input className="cms-input" type="search" placeholder="Search pages…" value={q} onChange={e => setQ(e.target.value)} aria-label="Search pages" />
        <select className="cms-input cms-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value as 'all' | CmsStatus)} aria-label="Filter by status">
          <option value="all">All statuses</option>
          {CMS_STATUSES.map(s => <option key={s} value={s}>{CMS_STATUS_LABEL[s]}</option>)}
        </select>
        <button type="button" className="adm-btn adm-btn-primary" onClick={() => setEditing({ row: null })}>New page</button>
      </div>

      {loadError && (
        <p className="adm-msg adm-msg-err" role="alert">
          Could not load pages: {loadError}
          {/cms_page_drafts|does not exist|schema cache/i.test(loadError) && ' Run the Phase 8b pages migration in the Supabase SQL Editor first (see the install guide).'}
        </p>
      )}
      {!rows && !loadError && <div className="adm-boot" style={{ minHeight: 160 }}><span className="adm-spinner" /></div>}
      {rows && rows.length === 0 && (
        <div className="cms-empty">
          <h2>No pages yet</h2>
          <p>Create a page, preview it, then publish it. It appears on the website without a redeploy.</p>
          <button type="button" className="adm-btn adm-btn-primary" onClick={() => setEditing({ row: null })}>Create the first page</button>
        </div>
      )}
      {rows && rows.length > 0 && visible.length === 0 && <div className="cms-empty"><p>No pages match your search.</p></div>}

      {visible.length > 0 && (
        <div className="cms-table-wrap">
          <table className="cms-table">
            <thead><tr><th>Page</th><th>Status</th><th>Last updated</th></tr></thead>
            <tbody>
              {visible.map(r => (
                <tr key={r.id}>
                  <td><button type="button" className="cms-link" onClick={() => setEditing({ row: r })}><strong>{r.title}</strong><span>{pageUrlPath(r.slug)}</span></button></td>
                  <td>
                    <StatusBadge status={r.status} scheduledAt={r.scheduled_at} />
                    {pendingIds.has(r.id) && <span className="cms-badge cms-badge-scheduled" style={{ marginLeft: 6 }}>Unpublished changes</span>}
                  </td>
                  <td>{new Date(r.updated_at).toLocaleString(undefined, { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---- Editor ---------------------------------------------------------------------------------------------------------------

/** Trims text and drops blank blocks and empty information-box items before checking or saving. */
function normalize(d: PageDoc): PageDoc {
  const t = (s: string) => s.trim();
  return {
    ...d, head: { label: t(d.head.label), title: t(d.head.title), intro: t(d.head.intro) }, badge: t(d.badge), updated: t(d.updated),
    meta: d.meta.map(m => ({ label: t(m.label), value: t(m.value) })).filter(m => m.label || m.value),
    body: d.body.filter(b => !isBlankPageBlock(b)),
  };
}
const normSeo = (s: PageSeoDoc): PageSeoDoc => ({ title: s.title.trim(), description: s.description.trim(), og_image: s.og_image.trim(), canonical_url: s.canonical_url.trim(), noindex: s.noindex });
const wantsSeo = (s: PageSeoDoc) => !!(s.title || s.description || s.og_image || s.canonical_url || s.noindex);
const seoFrom = (x: Partial<Record<keyof PageSeoDoc, unknown>> | null | undefined): PageSeoDoc => ({
  title: String(x?.title ?? ''), description: String(x?.description ?? ''), og_image: String(x?.og_image ?? ''), canonical_url: String(x?.canonical_url ?? ''), noindex: !!x?.noindex,
});

/** Writes (or removes) the page's row in the search table. Returns the error, if any. */
async function writeSeo(slug: string, seo: PageSeoDoc, oldSlug?: string | null) {
  const sb = getSupabase();
  if (oldSlug && oldSlug !== slug) await sb.from('cms_seo').delete().eq('page_key', pageSeoKey(oldSlug));
  if (!wantsSeo(seo)) { await sb.from('cms_seo').delete().eq('page_key', pageSeoKey(slug)); return null; }
  const { error } = await sb.from('cms_seo').upsert({
    page_key: pageSeoKey(slug), title: seo.title || null, description: seo.description || null, og_image: seo.og_image || null, canonical_url: seo.canonical_url || null, noindex: seo.noindex,
  }, { onConflict: 'page_key' });
  return error;
}

function PageEditor({ initial, onClose }: { initial: ListRow | null; onClose: () => void }) {
  const [row, setRow] = useState<PageRow | null>(null);
  const [loading, setLoading] = useState(!!initial);
  const [title, setTitle] = useState(initial?.title ?? '');
  const [slug, setSlug] = useState(initial?.slug ?? '');
  const [slugTouched, setSlugTouched] = useState(!!initial);
  const [doc, setDoc] = useState<PageDoc>(() => newPageDoc());
  const [seo, setSeo] = useState<PageSeoDoc>(emptySeo);
  const [pending, setPending] = useState(false);
  const [saved, setSaved] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  const snap = (v = { title, slug, doc, seo }) => stable(v);
  const dirty = !loading && snap() !== saved;
  const live = !!row && isLive(row.status, row.scheduled_at);

  /** Loads the page, its search settings and any waiting changes into the form. */
  const load = useCallback(async (id: string) => {
    const sb = getSupabase();
    const p = await sb.from('cms_pages').select('*').eq('id', id).single();
    if (p.error) throw p.error;
    const r = p.data as PageRow;
    const [d, s] = await Promise.all([
      sb.from('cms_page_drafts').select('title,content,seo').eq('page_id', id).maybeSingle(),
      sb.from('cms_seo').select('title,description,og_image,canonical_url,noindex').eq('page_key', pageSeoKey(r.slug)).maybeSingle(),
    ]);
    const wDoc = fillPage(d.data?.content ?? r.content);
    const wTitle = d.data?.title ?? r.title;
    const wSeo = seoFrom(d.data?.seo ?? s.data);
    setRow(r); setTitle(wTitle); setSlug(r.slug); setDoc(wDoc); setSeo(wSeo); setPending(!!d.data); setSaved(snap({ title: wTitle, slug: r.slug, doc: wDoc, seo: wSeo }));
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try { if (initial) await load(initial.id); else setSaved(snap({ title: '', slug: '', doc: newPageDoc(), seo: emptySeo() })); }
      catch (e) { if (alive) setNotice({ kind: 'err', text: friendlyError(e) }); }
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setHead = (patch: Partial<PageDoc['head']>) => setDoc(d => ({ ...d, head: { ...d.head, ...patch } }));

  /** Checks the form and writes it: to the page itself, or (for a live page) to its waiting changes. Returns the page row, or null with the reason shown. */
  async function save(opts: { forLive?: boolean } = {}): Promise<PageRow | null> {
    const d = normalize(doc); const sc = normSeo(seo); const name = title.trim();
    if (!name) { setNotice({ kind: 'err', text: 'Enter a title.' }); return null; }
    if (name.length > 200) { setNotice({ kind: 'err', text: 'The title is limited to 200 characters.' }); return null; }
    if (!SLUG_RE.test(slug) || slug.length > 80) { setNotice({ kind: 'err', text: 'The web address can only use lowercase letters, numbers and single hyphens.' }); return null; }
    const err = validatePageDoc(d, { live: live || !!opts.forLive }) || validatePageSeo(sc);
    if (err) { setShowErrors(true); setNotice({ kind: 'err', text: err }); return null; }
    const sb = getSupabase();

    if (!row) {
      const { data, error } = await sb.from('cms_pages').insert({ title: name, slug, content: d }).select('*').single();
      if (error) { setNotice({ kind: 'err', text: friendlyError(error) }); return null; }
      const r = data as PageRow;
      const sErr = await writeSeo(slug, sc);
      void logActivity('create', TABLE, r.id, r.slug);
      setRow(r); setSaved(snap()); setShowErrors(false);
      setNotice(sErr ? { kind: 'warn', text: 'Page created, but its search settings were not saved: ' + friendlyError(sErr) } : { kind: 'ok', text: 'Draft created. Preview it, then publish when you are ready.' });
      return r;
    }

    if (!live) {
      const { data, error } = await sb.from('cms_pages').update({ title: name, slug, content: d }).eq('id', row.id).select('*').single();
      if (error) { setNotice({ kind: 'err', text: friendlyError(error) }); return null; }
      const sErr = await writeSeo(slug, sc, row.slug);
      await sb.from('cms_page_drafts').delete().eq('page_id', row.id);
      void logActivity('edit', TABLE, row.id, slug);
      setRow(data as PageRow); setPending(false); setSaved(snap()); setShowErrors(false);
      setNotice(sErr ? { kind: 'warn', text: 'Saved, but the search settings were not: ' + friendlyError(sErr) } : { kind: 'ok', text: 'Draft saved.' });
      return data as PageRow;
    }

    // Live page: keep the visible version as it is and store the edits as waiting changes.
    if (slug !== row.slug) { setNotice({ kind: 'err', text: 'A live page keeps its web address, so existing links keep working. Unpublish the page first to change it.' }); return null; }
    const { data: liveSeo } = await sb.from('cms_seo').select('title,description,og_image,canonical_url,noindex').eq('page_key', pageSeoKey(row.slug)).maybeSingle();
    const unchanged = stable({ t: row.title, d: normalize(fillPage(row.content)), s: normSeo(seoFrom(liveSeo)) }) === stable({ t: name, d, s: sc });
    if (unchanged) {
      await sb.from('cms_page_drafts').delete().eq('page_id', row.id);
      setPending(false); setSaved(snap()); setShowErrors(false);
      setNotice({ kind: 'ok', text: 'No changes to the published page.' });
      return row;
    }
    const { error } = await sb.from('cms_page_drafts').upsert({ page_id: row.id, title: name, content: d, seo: sc }, { onConflict: 'page_id' });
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
      const err = validatePageDoc(normalize(doc), { live: true });
      if (err) { setShowErrors(true); setNotice({ kind: 'err', text: err + ' Complete this before publishing.' }); return; }
    }
    const r = dirty || !row ? await save({ forLive: goingLive }) : row;
    if (!r) return;
    const wasLive = isLive(r.status, r.scheduled_at);
    const { refreshed } = await setStatus(TABLE, r.id, status, scheduledAt);
    if (wasLive && !goingLive && pending) {
      // Taking a live page down keeps the edits that were waiting: they become the draft's content.
      const sb = getSupabase();
      const { error } = await sb.from('cms_pages').update({ title: title.trim(), content: normalize(doc) }).eq('id', r.id);
      if (!error) { await writeSeo(r.slug, normSeo(seo)); await sb.from('cms_page_drafts').delete().eq('page_id', r.id); }
    }
    await load(r.id);
    setNotice(refreshed ? { kind: 'ok', text: done } : { kind: 'warn', text: done + ' The site could not be refreshed right now.' + STALE_NOTE });
  });

  const publishChanges = () => run(async () => {
    if (!row) return;
    if (dirty) { const r = await save(); if (!r) return; }
    const { error } = await getSupabase().rpc('cms_publish_page_draft', { p_id: row.id });
    if (error) throw error;
    const ok = await refreshPublicSite(TABLE, [row.slug]);
    await load(row.id);
    setNotice(ok ? { kind: 'ok', text: 'Changes published. The page is updated.' } : { kind: 'warn', text: 'Changes published, but the site could not be refreshed right now.' + STALE_NOTE });
  });

  const discardChanges = () => run(async () => {
    if (!row) return;
    const { error } = await getSupabase().rpc('cms_discard_page_draft', { p_id: row.id });
    if (error) throw error;
    setConfirmDiscard(false);
    await load(row.id);
    setNotice({ kind: 'ok', text: 'Waiting changes discarded. The form shows the published page again.' });
  });

  const onPreview = () => {
    const tab = window.open('about:blank', '_blank');
    void run(async () => {
      const r = dirty || !row ? await save() : row;
      if (!r) { tab?.close(); return; }
      try {
        const url = await startPreview(pageUrlPath(r.slug));
        if (tab) tab.location.href = url; else window.location.href = url;
      } catch (e) { tab?.close(); throw e; }
    });
  };

  const onDelete = () => run(async () => { if (!row) return; await deleteContent(TABLE, row.id); setConfirmDelete(false); onClose(); });

  if (loading) return <div className="cms-wrap"><div className="adm-boot" style={{ minHeight: 160 }}><span className="adm-spinner" /></div>{notice && <p className="cms-notice cms-notice-err">{notice.text}</p>}</div>;

  return (
    <div className="cms-wrap">
      <button type="button" className="cms-back" onClick={() => { if (!dirty || window.confirm('Leave without saving your changes?')) onClose(); }}>← All pages</button>
      <div className="cms-editor-head">
        <h2>{row ? title || 'Untitled page' : 'New page'}</h2>
        {row && <StatusBadge status={row.status} scheduledAt={row.scheduled_at} />}
        {dirty && <span className="cms-unsaved">Unsaved changes</span>}
      </div>

      <LifecycleBar
        status={row?.status ?? null} busy={busy} onSave={onSave} onPreview={onPreview}
        onPublish={() => change('published', 'Published. The page is live.')}
        onSchedule={iso => change('scheduled', 'Scheduled. The page will appear automatically.', iso)}
        onUnpublish={() => change('unpublished', 'Unpublished. The page is no longer on the site.')}
        onArchive={() => change('archived', 'Archived. The page is no longer on the site.')}
        onToDraft={() => change('draft', 'Moved back to draft.')}
        onDelete={() => setConfirmDelete(true)}
      />

      {live && pending && (
        <div className="cms-notice cms-notice-warn" role="status">
          <strong>This page has changes that are not published.</strong> Visitors still see the published version.
          <div className="cms-bar" style={{ marginTop: '.5rem' }}>
            <button type="button" className="adm-btn adm-btn-primary" onClick={publishChanges} disabled={busy}>Publish changes</button>
            <button type="button" className="adm-btn adm-btn-ghost cms-danger-text" onClick={() => setConfirmDiscard(true)} disabled={busy}>Discard changes</button>
          </div>
        </div>
      )}
      {live && !pending && <p className="cms-hint">This page is live. Your edits are saved as waiting changes and only go public when you press “Publish changes”. Every publish is kept in the history.</p>}
      {notice && <p role={notice.kind === 'err' ? 'alert' : 'status'} className={'cms-notice cms-notice-' + notice.kind}>{notice.text}</p>}

      <div className="cms-form">
        <label className="cms-field"><span>Title * <small>{title.length}/200</small></span>
          <input className="cms-input" value={title} maxLength={200} onChange={e => { setTitle(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }} />
          <small>Used in the admin and as the default browser title.</small>
        </label>
        <label className="cms-field"><span>Web address</span>
          <div className="cms-slug"><em>{isRootPage(slug) ? '/' : '/p/'}</em>
            <input className="cms-input" value={slug} maxLength={80} disabled={live} onChange={e => { setSlugTouched(true); setSlug(e.target.value.toLowerCase()); }} />
          </div>
          {live ? <small>A live page keeps its web address so existing links keep working. Unpublish it to change it.</small> : <small>The Code of Conduct and the Policy Handbook live at the top level (for example /privacy-policy); new pages live under /p/.</small>}
        </label>
        <label className="cms-field"><span>Layout</span>
          <select className="cms-input cms-select" value={doc.kind} onChange={e => setDoc(d => ({ ...d, kind: e.target.value as PageKind }))}>
            {PAGE_KINDS.map(k => <option key={k} value={k}>{PAGE_KIND_LABEL[k]}</option>)}
          </select>
        </label>

        <fieldset className="cms-fieldset"><legend>Top of the page</legend>
          <TextInput label="Small label above the title" value={doc.head.label} max={60} onChange={label => setHead({ label })} />
          <RichInput label="Title" value={doc.head.title} max={200} required onChange={t => setHead({ title: t })} />
          <TextInput label="Introduction" value={doc.head.intro} max={600} multiline rows={2} onChange={intro => setHead({ intro })} />
        </fieldset>

        {doc.kind === 'document' ? (
          <fieldset className="cms-fieldset"><legend>Badge and update line</legend>
            <div className="cms-two">
              <TextInput label="Badge" value={doc.badge} max={80} placeholder="✦ Effective April 2026" onChange={badge => setDoc(d => ({ ...d, badge }))} />
              <TextInput label="“Last updated” line" value={doc.updated} max={80} placeholder="Last updated: April 24, 2026" onChange={updated => setDoc(d => ({ ...d, updated }))} />
            </div>
          </fieldset>
        ) : (
          <fieldset className="cms-fieldset"><legend>Information box (above the policies)</legend>
            <ListEditor<{ label: string; value: string }> items={doc.meta} max={6} noun="Item" newItem={() => ({ label: '', value: '' })} onChange={meta => setDoc(d => ({ ...d, meta }))}>
              {(m, setM) => (
                <div className="cms-two">
                  <TextInput label="Label" value={m.label} max={40} placeholder="Version" onChange={label => setM({ ...m, label })} />
                  <TextInput label="Value" value={m.value} max={80} placeholder="1.0 — April 2026" onChange={value => setM({ ...m, value })} />
                </div>
              )}
            </ListEditor>
          </fieldset>
        )}

        <fieldset className="cms-fieldset"><legend>Content</legend>
          <PageBlockEditor blocks={doc.body} kind={doc.kind} onChange={body => setDoc(d => ({ ...d, body }))} showErrors={showErrors} />
        </fieldset>

        <details className="cms-fieldset">
          <summary><strong>Search and sharing</strong> <small>optional</small></summary>
          <TextInput label="Page title for search engines" value={seo.title} max={120} placeholder={`${title || 'Page title'} — Diraflow`} onChange={v => setSeo(s => ({ ...s, title: v }))} />
          <TextInput label="Description" value={seo.description} max={320} multiline rows={2} onChange={v => setSeo(s => ({ ...s, description: v }))} />
          <AssetInput label="Image when shared" value={seo.og_image} onChange={v => setSeo(s => ({ ...s, og_image: v }))} />
          <TextInput label="Canonical address" value={seo.canonical_url} max={500} placeholder="https://…" hint="Leave blank unless you know you need it." onChange={v => setSeo(s => ({ ...s, canonical_url: v }))} />
          <ToggleInput label="Ask search engines not to list this page" checked={seo.noindex} onChange={v => setSeo(s => ({ ...s, noindex: v }))} />
        </details>
      </div>

      <ConfirmDialog open={confirmDelete} title="Delete this page?" danger busy={busy} confirmLabel="Delete page"
        message="The page is removed from the site and the CMS. A copy stays in the revision history."
        onConfirm={onDelete} onCancel={() => setConfirmDelete(false)} />
      <ConfirmDialog open={confirmDiscard} title="Discard the waiting changes?" danger busy={busy} confirmLabel="Discard changes"
        message="Your unpublished edits to this page are thrown away. The published page is not affected."
        onConfirm={discardChanges} onCancel={() => setConfirmDiscard(false)} />
    </div>
  );
}
