'use client';
import { useEffect, useState } from 'react';
import { getSupabase } from '@/lib/supabase';
import { audit, summarize } from '@/lib/cms/seo-audit';
import { friendlyError } from './api';
import { loadAuditRows } from './seoAuditData';
import './cms.css';

type Counts = Record<string, number>;
type Overview = {
  counts: Record<'pages' | 'posts' | 'solutions' | 'industries' | 'jobs' | 'team' | 'testimonials', Counts>;
  media: { files: number; bytes: number };
  waiting: { kind: string; title: string; updated_at: string }[];
  scheduled: { kind: string; title: string; at: string }[];
  recent: { at: string; action: string; what: string; detail: string; who: string | null }[];
};

const TYPES: { key: keyof Overview['counts']; label: string }[] = [
  { key: 'pages', label: 'Website pages' }, { key: 'posts', label: 'Blog posts' }, { key: 'solutions', label: 'Solutions' }, { key: 'industries', label: 'Industries' },
  { key: 'jobs', label: 'Job openings' }, { key: 'team', label: 'Leadership profiles' }, { key: 'testimonials', label: 'Testimonials' },
];

const ago = (iso: string) => {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 90) return 'just now'; if (s < 3600) return `${Math.round(s / 60)} min ago`; if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const verb = (a: string) => a.replace(/^cms_/, '').replace(/_/g, ' ');
const mb = (b: number) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Admin → Website → Overview: how the website content stands right now. */
export default function OverviewManager() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seo, setSeo] = useState<{ problems: number; warnings: number } | null>(null);

  useEffect(() => {
    let live = true;
    (async () => {
      const { data: d, error: e } = await getSupabase().rpc('cms_overview');
      if (!live) return;
      if (e) { setError(friendlyError(e)); return; }
      setData(d as Overview);
    })();
    loadAuditRows().then(rows => { if (live) { const s = summarize(audit(rows)); setSeo({ problems: s.problems, warnings: s.warnings }); } }).catch(() => { /* the overview still works without the SEO line */ });
    return () => { live = false; };
  }, []);

  if (error) return <div className="cms-wrap"><p className="adm-msg adm-msg-err" role="alert">Could not load the overview: {error}{/cms_overview|does not exist|schema cache/i.test(error) && ' Run the Phase 9 migration in the Supabase SQL Editor first (see the install guide).'}</p></div>;
  if (!data) return <div className="cms-wrap"><div className="adm-boot" style={{ minHeight: 160 }}><span className="adm-spinner" /></div></div>;

  const attention = data.waiting.length + data.scheduled.length + (seo ? seo.problems : 0);
  return (
    <div className="cms-wrap">
      <h2 className="cms-ov-h">Content</h2>
      <div className="cms-ov-grid">
        {TYPES.map(t => {
          const c = data.counts[t.key] ?? {};
          const other = Object.entries(c).filter(([k]) => !['published', 'draft', 'scheduled'].includes(k)).reduce((n, [, v]) => n + v, 0);
          return (
            <div className="cms-ov-card" key={t.key}>
              <h3>{t.label}</h3>
              <div className="cms-ov-big">{c.published ?? 0}<small style={{ fontSize: '.8rem', fontWeight: 400 }}> live</small></div>
              <div className="cms-ov-sub">{c.draft ?? 0} draft · {c.scheduled ?? 0} scheduled{other ? ` · ${other} unpublished or archived` : ''}</div>
            </div>
          );
        })}
        <div className="cms-ov-card"><h3>Media library</h3><div className="cms-ov-big">{data.media.files}<small style={{ fontSize: '.8rem', fontWeight: 400 }}> files</small></div><div className="cms-ov-sub">{mb(Number(data.media.bytes))} in total</div></div>
        <div className="cms-ov-card">
          <h3>Search results</h3>
          {seo ? <><div className={'cms-ov-big ' + (seo.problems ? 'cms-sum-bad' : 'cms-sum-ok')}>{seo.problems ? `${seo.problems} to fix` : 'All good'}</div><div className="cms-ov-sub">{seo.warnings} warning{seo.warnings === 1 ? '' : 's'} · see Website → SEO → All pages check</div></> : <div className="cms-ov-sub">Checking…</div>}
        </div>
      </div>

      <div className="cms-ov-two">
        <div>
          <h2 className="cms-ov-h">Needs attention {attention === 0 && <small style={{ fontWeight: 400 }}>— nothing waiting</small>}</h2>
          <h3 className="cms-ov-h3">Changes waiting to be published ({data.waiting.length})</h3>
          {data.waiting.length === 0 ? <p className="cms-hint">Everything you edited is live.</p> : (
            <ul className="cms-ov-list">{data.waiting.map((w, i) => <li key={i}><span><strong>{w.title}</strong> <small>({w.kind})</small></span><small>{ago(w.updated_at)}</small></li>)}</ul>
          )}
          <h3 className="cms-ov-h3">Scheduled to go live ({data.scheduled.length})</h3>
          {data.scheduled.length === 0 ? <p className="cms-hint">Nothing is scheduled.</p> : (
            <ul className="cms-ov-list">{data.scheduled.map((w, i) => <li key={i}><span><strong>{w.title}</strong> <small>({w.kind})</small></span><small>{when(w.at)}</small></li>)}</ul>
          )}
        </div>
        <div>
          <h2 className="cms-ov-h">Recent website activity</h2>
          {data.recent.length === 0 ? <p className="cms-hint">No activity yet.</p> : (
            <ul className="cms-ov-list">{data.recent.map((r, i) => <li key={i}><span><strong>{verb(r.action)}</strong> {r.detail && <>· {r.detail}</>}<br /><small>{r.who ?? 'system'}</small></span><small>{ago(r.at)}</small></li>)}</ul>
          )}
        </div>
      </div>
    </div>
  );
}
