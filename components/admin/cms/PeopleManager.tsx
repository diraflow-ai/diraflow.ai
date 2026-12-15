'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSupabase } from '@/lib/supabase';
import { validatePeople, type TeamPageDoc, type TestimonialsDoc } from '@/lib/cms/catalog-spec';
import { PAGE_TEAM_DEFAULT, PAGE_TESTIMONIALS_DEFAULT } from '@/lib/cms/catalog-defaults';
import { CMS_STATUSES, CMS_STATUS_LABEL, isLive, type CmsStatus } from '@/lib/cms/types';
import { deleteContent, friendlyError, logActivity, refreshPublicSite, setStatus, startPreview } from './api';
import { TeamDocForm, TestimonialsDocForm } from './CatalogForms';
import ConfirmDialog from './ConfirmDialog';
import DocEditor from './DocEditor';
import { AssetInput, TextInput } from './FormParts';
import LifecycleBar from './LifecycleBar';
import StatusBadge from './StatusBadge';
import { stable } from './stable';
import './cms.css';

type Kind = 'team' | 'testimonial';
type Notice = { kind: 'ok' | 'warn' | 'err'; text: string } | null;
type Row = {
  id: string; name: string; role: string; photo: string; linkedin?: string; quote?: string;
  display_order: number; status: CmsStatus; scheduled_at: string | null; updated_at: string;
};

const CFG = {
  team: {
    table: 'cms_team' as const, noun: 'profile', plural: 'leadership profiles', listTab: 'Leadership', textTab: 'Team page text', newLabel: 'New profile',
    cols: 'id,name,role,photo,linkedin,display_order,status,scheduled_at,updated_at', previewPath: '/team', page: 'The Team page',
    migration: 'Phase 8', headRole: 'Role',
  },
  testimonial: {
    table: 'cms_testimonials' as const, noun: 'testimonial', plural: 'testimonials', listTab: 'Testimonials', textTab: 'Section heading', newLabel: 'New testimonial',
    cols: 'id,quote,name,role,photo,display_order,status,scheduled_at,updated_at', previewPath: '/', page: 'The homepage',
    migration: 'Phase 8', headRole: 'Role and company',
  },
};

const STALE = (k: Kind) => ` ${CFG[k].page} refreshes on its own within 5 minutes.`;

/** Admin → Website → Team and Testimonials: an ordered list plus the text around it. */
function PeopleManager({ kind }: { kind: Kind }) {
  const cfg = CFG[kind];
  const [tab, setTab] = useState<'list' | 'text'>('list');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<'all' | CmsStatus>('all');
  const [editing, setEditing] = useState<{ row: Row | null } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [moveNotice, setMoveNotice] = useState<Notice>(null);
  const reload = useCallback(() => setReloadKey(k => k + 1), []);
  const dirty = useRef(false);
  const onDirty = useCallback((d: boolean) => { dirty.current = d; }, []);

  useEffect(() => {
    let live = true;
    (async () => {
      const { data, error } = await getSupabase().from(cfg.table).select(cfg.cols).order('display_order').order('created_at');
      if (!live) return;
      if (error) { setLoadError(friendlyError(error)); return; }
      setLoadError(null); setRows((data ?? []) as unknown as Row[]);
    })();
    return () => { live = false; };
  }, [reloadKey, cfg.table, cfg.cols]);

  const visible = useMemo(() => (rows ?? []).filter(r => statusFilter === 'all' || r.status === statusFilter), [rows, statusFilter]);

  /** Swaps the display order of two neighbours in the full list, then refreshes the live page. */
  async function move(r: Row, dir: -1 | 1) {
    if (!rows) return;
    const i = rows.findIndex(x => x.id === r.id); const o = rows[i + dir];
    if (!o) return;
    setMoveNotice(null);
    const sb = getSupabase();
    // If two rows share a number, spread them out first so the swap always changes the order.
    const a = r.display_order === o.display_order ? o.display_order + dir : o.display_order;
    const b = r.display_order;
    const [x, y] = await Promise.all([sb.from(cfg.table).update({ display_order: a }).eq('id', r.id), sb.from(cfg.table).update({ display_order: b }).eq('id', o.id)]);
    if (x.error || y.error) { setMoveNotice({ kind: 'err', text: friendlyError(x.error ?? y.error) }); return; }
    const ok = await refreshPublicSite(cfg.table, []);
    setMoveNotice(ok ? { kind: 'ok', text: 'Order updated.' } : { kind: 'warn', text: 'Order saved, but the site could not be refreshed right now.' + STALE(kind) });
    reload();
  }

  if (editing) return <ProfileEditor kind={kind} key={editing.row?.id ?? 'new'} initial={editing.row} nextOrder={Math.max(-10, ...(rows ?? []).map(r => r.display_order)) + 10} onClose={() => { setEditing(null); reload(); }} />;

  return (
    <div className="cms-wrap">
      <div className="cms-seg" role="tablist" aria-label={`${cfg.listTab} sections`}>
        <button type="button" role="tab" aria-selected={tab === 'list'} onClick={() => { if (tab === 'text' && dirty.current && !window.confirm('Leave without saving your changes?')) return; dirty.current = false; setTab('list'); }}>{cfg.listTab}</button>
        <button type="button" role="tab" aria-selected={tab === 'text'} onClick={() => setTab('text')}>{cfg.textTab}</button>
      </div>

      {tab === 'text' && kind === 'team' && (
        <DocEditor<TeamPageDoc> docKey="page_team" defaults={PAGE_TEAM_DEFAULT} refreshTable="cms_team" previewPath="/team" onDirtyChange={onDirty}>
          {(v, set) => <TeamDocForm v={v} set={set} />}
        </DocEditor>
      )}
      {tab === 'text' && kind === 'testimonial' && (
        <DocEditor<TestimonialsDoc> docKey="page_testimonials" defaults={PAGE_TESTIMONIALS_DEFAULT} refreshTable="cms_testimonials" previewPath="/" onDirtyChange={onDirty}>
          {(v, set) => <TestimonialsDocForm v={v} set={set} />}
        </DocEditor>
      )}

      {tab === 'list' && (
        <>
          {kind === 'testimonial' && <p className="cms-hint">Published testimonials appear on the homepage, right after the case studies (up to 9). With none published, the block is not shown at all.</p>}
          <div className="cms-toolbar">
            <select className="cms-input cms-select" value={statusFilter} onChange={e => setStatusFilter(e.target.value as 'all' | CmsStatus)} aria-label="Filter by status">
              <option value="all">All statuses</option>{CMS_STATUSES.map(s => <option key={s} value={s}>{CMS_STATUS_LABEL[s]}</option>)}
            </select>
            <button type="button" className="adm-btn adm-btn-primary" onClick={() => setEditing({ row: null })} disabled={!rows}>{cfg.newLabel}</button>
          </div>
          {moveNotice && <p role={moveNotice.kind === 'err' ? 'alert' : 'status'} className={'cms-notice cms-notice-' + moveNotice.kind}>{moveNotice.text}</p>}
          {loadError && (
            <p className="adm-msg adm-msg-err" role="alert">
              Could not load {cfg.plural}: {loadError}
              {/cms_team|cms_testimonials|does not exist|schema cache/i.test(loadError) && ` Run the ${cfg.migration} team and testimonials migration in the Supabase SQL Editor first (see the install guide).`}
            </p>
          )}
          {!rows && !loadError && <div className="adm-boot" style={{ minHeight: 160 }}><span className="adm-spinner" /></div>}
          {rows && rows.length === 0 && (
            <div className="cms-empty"><h2>No {cfg.plural} yet</h2><button type="button" className="adm-btn adm-btn-primary" onClick={() => setEditing({ row: null })}>{cfg.newLabel}</button></div>
          )}
          {rows && rows.length > 0 && visible.length === 0 && <div className="cms-empty"><p>Nothing has that status.</p></div>}
          {visible.length > 0 && (
            <div className="cms-table-wrap"><table className="cms-table">
              <thead><tr><th>{kind === 'team' ? 'Person' : 'Testimonial'}</th><th>{cfg.headRole}</th><th>Status</th><th>Order</th></tr></thead>
              <tbody>{visible.map(r => (
                <tr key={r.id}>
                  <td>
                    <button type="button" className="cms-link" onClick={() => setEditing({ row: r })}>
                      <strong>{kind === 'team' ? r.name : `“${(r.quote ?? '').slice(0, 70)}${(r.quote ?? '').length > 70 ? '…' : ''}”`}</strong>
                      <span>{kind === 'team' ? '' : r.name}</span>
                    </button>
                  </td>
                  <td>{r.role || '—'}</td>
                  <td><StatusBadge status={r.status} scheduledAt={r.scheduled_at} /></td>
                  <td>
                    <button type="button" className="adm-btn adm-btn-ghost" disabled={statusFilter !== 'all' || r.id === rows?.[0]?.id} onClick={() => void move(r, -1)} aria-label={`Move ${r.name} up`}>↑</button>
                    <button type="button" className="adm-btn adm-btn-ghost" disabled={statusFilter !== 'all' || r.id === rows?.[rows.length - 1]?.id} onClick={() => void move(r, 1)} aria-label={`Move ${r.name} down`}>↓</button>
                  </td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </>
      )}
    </div>
  );
}

function ProfileEditor({ kind, initial, nextOrder, onClose }: { kind: Kind; initial: Row | null; nextOrder: number; onClose: () => void }) {
  const cfg = CFG[kind];
  const [row, setRow] = useState<Row | null>(initial);
  const [name, setName] = useState(initial?.name ?? '');
  const [role, setRole] = useState(initial?.role ?? '');
  const [photo, setPhoto] = useState(initial?.photo ?? '');
  const [linkedin, setLinkedin] = useState(initial?.linkedin ?? '');
  const [quote, setQuote] = useState(initial?.quote ?? '');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const snap = (v = { name, role, photo, linkedin, quote }) => stable(v);
  const [saved, setSaved] = useState(() => snap());
  const dirty = snap() !== saved;
  const live = !!row && isLive(row.status, row.scheduled_at);

  const doc = () => (kind === 'team'
    ? { name: name.trim(), role: role.trim(), photo: photo.trim(), linkedin: linkedin.trim() }
    : { quote: quote.trim(), name: name.trim(), role: role.trim(), photo: photo.trim() });

  async function save(): Promise<Row | null> {
    const d = doc();
    const err = validatePeople(kind === 'team' ? 'team_member' : 'testimonial', d);
    if (err) { setNotice({ kind: 'err', text: err }); return null; }
    const sb = getSupabase();
    const { data, error } = await (row ? sb.from(cfg.table).update(d).eq('id', row.id) : sb.from(cfg.table).insert({ ...d, display_order: nextOrder })).select(cfg.cols).single();
    if (error) { setNotice({ kind: 'err', text: friendlyError(error) }); return null; }
    const r = data as unknown as Row;
    void logActivity(row ? 'edit' : 'create', cfg.table, r.id, r.name);
    setRow(r); setSaved(snap());
    if (row && isLive(r.status, r.scheduled_at)) {
      const ok = await refreshPublicSite(cfg.table, []);
      setNotice(ok ? { kind: 'ok', text: `Saved. ${cfg.page} is updated.` } : { kind: 'warn', text: `Saved, but ${kind === 'team' ? 'the Team page' : 'the homepage'} could not be refreshed right now.` + STALE(kind) });
    } else {
      setNotice({ kind: 'ok', text: row ? 'Draft saved.' : `Draft created. Preview it, then publish when you are ready.` });
    }
    return r;
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true); setNotice(null);
    try { await fn(); } catch (e) { setNotice({ kind: 'err', text: friendlyError(e) }); } finally { setBusy(false); }
  }
  const onSave = () => run(async () => { await save(); });

  /** Saves pending edits first, so a status change never applies to an older version. */
  const change = (status: CmsStatus, done: string, scheduledAt?: string) => run(async () => {
    const r = dirty || !row ? await save() : row;
    if (!r) return;
    const { refreshed } = await setStatus(cfg.table, r.id, status, scheduledAt);
    const { data } = await getSupabase().from(cfg.table).select(cfg.cols).eq('id', r.id).single();
    if (data) setRow(data as unknown as Row);
    setNotice(refreshed ? { kind: 'ok', text: done } : { kind: 'warn', text: done + ` ${cfg.page} could not be refreshed right now.` + STALE(kind) });
  });

  const onPreview = () => {
    const tab = window.open('about:blank', '_blank');
    void run(async () => {
      const r = dirty || !row ? await save() : row;
      if (!r) { tab?.close(); return; }
      try {
        const url = await startPreview(cfg.previewPath);
        if (tab) tab.location.href = url; else window.location.href = url;
      } catch (e) { tab?.close(); throw e; }
    });
  };

  const onDelete = () => run(async () => { if (!row) return; await deleteContent(cfg.table, row.id); setConfirmDelete(false); onClose(); });
  const where = kind === 'team' ? 'the Team page' : 'the homepage';

  return (
    <div className="cms-wrap">
      <button type="button" className="cms-back" onClick={() => { if (!dirty || window.confirm('Leave without saving your changes?')) onClose(); }}>← All {cfg.plural}</button>
      <div className="cms-editor-head">
        <h2>{row ? row.name || `Untitled ${cfg.noun}` : cfg.newLabel}</h2>
        {row && <StatusBadge status={row.status} scheduledAt={row.scheduled_at} />}
        {dirty && <span className="cms-unsaved">Unsaved changes</span>}
      </div>
      <LifecycleBar
        status={row?.status ?? null} busy={busy} onSave={onSave} onPreview={onPreview}
        onPublish={() => change('published', `Published. It is live on ${where}.`)}
        onSchedule={iso => change('scheduled', 'Scheduled. It will appear automatically.', iso)}
        onUnpublish={() => change('unpublished', `Unpublished. It is no longer on ${where}.`)}
        onArchive={() => change('archived', `Archived. It is no longer on ${where}.`)}
        onToDraft={() => change('draft', 'Moved back to draft.')}
        onDelete={() => setConfirmDelete(true)}
      />
      {live && <p className="cms-hint">This {cfg.noun} is live: saving changes updates {where} straight away.</p>}
      {notice && <p role={notice.kind === 'err' ? 'alert' : 'status'} className={'cms-notice cms-notice-' + notice.kind}>{notice.text}</p>}

      <div className="cms-form">
        {kind === 'testimonial' && <TextInput label="Quote" required multiline rows={4} value={quote} max={600} hint="Shown in italics with quotation marks added by the design. Do not type the quotation marks." onChange={setQuote} />}
        <div className="cms-two">
          <TextInput label="Name" required value={name} max={80} onChange={setName} />
          <TextInput label={cfg.headRole} required={kind === 'team'} value={role} max={kind === 'team' ? 100 : 120} placeholder={kind === 'team' ? 'Chief Executive Officer' : 'Head of Data, Acme AI'} onChange={setRole} />
        </div>
        <AssetInput label={kind === 'team' ? 'Photo' : 'Photo (optional)'} value={photo} onChange={setPhoto} hint={kind === 'team' ? 'A square or portrait photo works best. Required.' : 'A small round picture shown beside the name.'} />
        {photo && /^(\/|https:\/\/)/.test(photo) && <img src={photo} alt="" className="cms-thumb" />}
        {kind === 'team' && <TextInput label="LinkedIn address" value={linkedin} max={500} placeholder="https://www.linkedin.com/in/…" hint="Optional. Shows a “LinkedIn →” button on the card." onChange={setLinkedin} />}
      </div>

      <ConfirmDialog open={confirmDelete} title={`Delete this ${cfg.noun}?`} danger busy={busy} confirmLabel={`Delete ${cfg.noun}`}
        message={`It is removed from ${where} and the CMS. A copy stays in the revision history.`}
        onConfirm={onDelete} onCancel={() => setConfirmDelete(false)} />
    </div>
  );
}

export const TeamManager = () => <PeopleManager kind="team" />;
export const TestimonialsManager = () => <PeopleManager kind="testimonial" />;
