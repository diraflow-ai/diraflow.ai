'use client';
import { useRef } from 'react';
import { Inl } from '@/components/BlogBody';
import { badLinkTarget } from '@/lib/cms/blog-spec';
import { isSafeUrl } from '@/lib/cms/site-config';
import './cms.css';

/**
 * Text that may use **bold**, *italic* and [link text](address). The buttons wrap the selected words and a live preview shows
 * the result. Links are checked as you type and again by the database, and nothing typed here can become raw HTML.
 */
export default function InlineText({ label, value, onChange, max, rows = 3, multiline = true, required, hint }: {
  label: string; value: string; onChange: (v: string) => void; max: number; rows?: number; multiline?: boolean; required?: boolean; hint?: string;
}) {
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);

  function wrap(before: string, after: string, fallback: string) {
    const el = ref.current;
    const s = el?.selectionStart ?? value.length;
    const e = el?.selectionEnd ?? value.length;
    const chosen = value.slice(s, e) || fallback;
    onChange(value.slice(0, s) + before + chosen + after + value.slice(e));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(s + before.length, s + before.length + chosen.length); });
  }

  function addLink() {
    const el = ref.current;
    const s = el?.selectionStart ?? value.length;
    const e = el?.selectionEnd ?? value.length;
    const url = window.prompt('Link address. Start with / for a page on this site (for example /contact), or https:// for another site.', 'https://');
    if (!url) return;
    const clean = url.trim();
    if (!isSafeUrl(clean) || /[()\s]/.test(clean)) { window.alert('That address is not allowed. Use /page or https://… with no spaces or brackets.'); return; }
    const text = (value.slice(s, e) || 'link text').replace(/[[\]\\]/g, '');
    onChange(`${value.slice(0, s)}[${text}](${clean})${value.slice(e)}`);
    requestAnimationFrame(() => el?.focus());
  }

  const bad = badLinkTarget(value);
  const formatted = /\*|\]\(/.test(value);
  return (
    <div className="cms-field">
      <span>{label}{required ? ' *' : ''} <small>{value.length}/{max}</small></span>
      <div className="cms-inl-tools">
        <button type="button" className="adm-btn adm-btn-ghost" onClick={() => wrap('**', '**', 'bold text')} aria-label="Bold"><strong>B</strong></button>
        <button type="button" className="adm-btn adm-btn-ghost" onClick={() => wrap('*', '*', 'italic text')} aria-label="Italic"><em>I</em></button>
        <button type="button" className="adm-btn adm-btn-ghost" onClick={addLink}>Link</button>
      </div>
      {multiline
        ? <textarea ref={ref} className="cms-input" rows={rows} maxLength={max} value={value} aria-label={label} onChange={e => onChange(e.target.value)} />
        : <input ref={ref} className="cms-input" maxLength={max} value={value} aria-label={label} onChange={e => onChange(e.target.value)} />}
      {bad !== null && <small className="cms-warn-text">The link address “{bad.slice(0, 40)}” is not allowed. It must start with / or https:// (or be a #anchor, mailto: or tel: link).</small>}
      {formatted && bad === null && <div className="cms-inl-preview" aria-label="Formatted preview"><Inl s={value} /></div>}
      {hint && <small>{hint}</small>}
    </div>
  );
}
