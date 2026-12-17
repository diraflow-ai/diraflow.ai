'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { SeoSiteDoc } from '@/lib/cms/catalog-spec';
import { SEO_SITE_DEFAULT } from '@/lib/cms/catalog-defaults';
import { audit, summarize, type AuditResult } from '@/lib/cms/seo-audit';
import { friendlyError } from './api';
import DocEditor from './DocEditor';
import { SeoDocForm } from './SeoForms';
import { loadAuditRows } from './seoAuditData';
import './cms.css';

const ICON = { problem: '✕', warning: '!', info: 'i' } as const;

/** Admin → Website → SEO: what each fixed page says to search engines, and a check of every page. */
export default function SeoManager() {
  const [tab, setTab] = useState<'settings' | 'audit'>('settings');
  const dirty = useRef(false);
  const onDirty = useCallback((d: boolean) => { dirty.current = d; }, []);
  const [results, setResults] = useState<AuditResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [onlyIssues, setOnlyIssues] = useState(true);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (tab !== 'audit') return;
    let live = true;
    loadAuditRows().then(rows => { if (live) setResults(audit(rows)); }).catch(e => { if (live) setError(friendlyError(e)); });
    return () => { live = false; };
  }, [tab, reload]);

  const sum = useMemo(() => (results ? summarize(results) : null), [results]);
  const shown = useMemo(() => (results ?? []).filter(r => !onlyIssues || r.issues.some(i => i.level !== 'info')), [results, onlyIssues]);

  return (
    <div className="cms-wrap">
      <div className="cms-seg" role="tablist" aria-label="SEO sections">
        <button type="button" role="tab" aria-selected={tab === 'settings'} onClick={() => setTab('settings')}>Page settings</button>
        <button type="button" role="tab" aria-selected={tab === 'audit'} onClick={() => { if (tab === 'settings' && dirty.current && !window.confirm('Leave without saving your changes?')) return; dirty.current = false; setResults(null); setError(null); setTab('audit'); }}>All pages check</button>
      </div>

      {tab === 'settings' && (
        <DocEditor<SeoSiteDoc> docKey="seo_site" defaults={SEO_SITE_DEFAULT} refreshTable="cms_seo" previewPath="/" onDirtyChange={onDirty}>
          {(v, set) => <SeoDocForm v={v} set={set} />}
        </DocEditor>
      )}

      {tab === 'audit' && (
        <>
          <p className="cms-note">Every page that search engines can find, with the title and description it will show and anything worth fixing. Fix a page in the place named in the last column. This checks what is <strong>published</strong>.</p>
          {error && <p className="adm-msg adm-msg-err" role="alert">Could not load the pages: {error}</p>}
          {!results && !error && <div className="adm-boot" style={{ minHeight: 140 }}><span className="adm-spinner" /></div>}
          {sum && (
            <>
              <div className="cms-seo-sum">
                <span><strong>{sum.total}</strong> pages</span>
                <span className={sum.problems ? 'cms-sum-bad' : 'cms-sum-ok'}><strong>{sum.problems}</strong> with problems</span>
                <span className={sum.warnings ? 'cms-sum-warn' : 'cms-sum-ok'}><strong>{sum.warnings}</strong> with warnings</span>
                <span><strong>{sum.hidden}</strong> hidden from search</span>
                <label className="cms-check"><input type="checkbox" checked={onlyIssues} onChange={e => setOnlyIssues(e.target.checked)} /> Only pages with problems or warnings</label>
                <button type="button" className="adm-btn adm-btn-ghost" onClick={() => { setResults(null); setError(null); setReload(n => n + 1); }}>Check again</button>
              </div>
              {shown.length === 0 ? <div className="cms-empty"><p>{onlyIssues ? 'No problems or warnings. Every page has a title and a good description.' : 'No pages.'}</p></div> : (
                <div className="cms-table-wrap"><table className="cms-table">
                  <thead><tr><th>Page</th><th>Shows in search results</th><th>To fix</th><th>Edit in</th></tr></thead>
                  <tbody>{shown.map(({ row, issues }) => (
                    <tr key={row.url}>
                      <td><strong>{row.label}</strong><br /><small>{row.source} · {row.url}</small></td>
                      <td><div className="cms-seo-title">{row.title || '—'}</div><small>{row.description || 'No description'}</small></td>
                      <td>{issues.length === 0 ? <span className="cms-sum-ok">✓ Looks good</span> : <ul className="cms-issues">{issues.map((i, k) => <li key={k} className={'cms-issue-' + i.level}><b aria-hidden>{ICON[i.level]}</b> {i.text}</li>)}</ul>}</td>
                      <td>{row.where}</td>
                    </tr>
                  ))}</tbody>
                </table></div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
