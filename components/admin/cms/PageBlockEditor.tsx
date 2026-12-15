'use client';
import { useState } from 'react';
import {
  ALERT_TONE_LABEL, MAX_PAGE_BLOCKS, PAGE_BLOCK_LABEL, PAGE_BLOCK_TYPES, newPageBlock, validatePageBlock,
  type AlertTone, type PageBlock, type PageBlockType, type PageKind,
} from '@/lib/cms/page-spec';
import type { Block } from '@/lib/cms/blog-spec';
import { BlockFields } from './BlockEditor';
import { TextInput } from './FormParts';
import InlineText from './InlineText';
import './cms.css';

const SHARED = new Set<PageBlockType>(['p', 'h2', 'h3', 'list', 'table']);

function PageOnlyFields({ b, set, kind }: { b: PageBlock; set: (b: PageBlock) => void; kind: PageKind }) {
  switch (b.type) {
    case 'lead': return <InlineText label="Intro paragraph" value={b.text} max={1500} rows={4} onChange={text => set({ ...b, text })} />;
    case 'note': return <InlineText label="Small note" value={b.text} max={600} rows={2} onChange={text => set({ ...b, text })} hint="Shown in small, muted text (for example an abbreviation key under a table)." />;
    case 'alert':
      return (
        <>
          <label className="cms-field"><span>Style</span>
            <select className="cms-input cms-select" value={b.tone} onChange={e => set({ ...b, tone: e.target.value as AlertTone })}>
              {(Object.keys(ALERT_TONE_LABEL) as AlertTone[]).map(t => <option key={t} value={t}>{ALERT_TONE_LABEL[t]}</option>)}
            </select>
          </label>
          <TextInput label="Bold label (optional)" value={b.label} max={120} placeholder="Core Principle" onChange={label => set({ ...b, label })} />
          <InlineText label="Text" value={b.text} max={2000} rows={3} onChange={text => set({ ...b, text })} />
        </>
      );
    case 'divider': return <p className="cms-hint" style={{ margin: 0 }}>A thin horizontal line between sections. Nothing to fill in.</p>;
    case 'contact':
      return (
        <>
          <TextInput label="Heading" value={b.title} max={120} placeholder="Have a concern or question?" onChange={title => set({ ...b, title })} />
          <InlineText label="Text" value={b.text} max={300} rows={3} onChange={text => set({ ...b, text })} hint="Press Enter for a new line. For an email link type [contact@diraflowai.com](mailto:contact@diraflowai.com)." />
          <TextInput label="Small note (optional)" value={b.note} max={200} placeholder="We respond within one business day." onChange={note => set({ ...b, note })} />
        </>
      );
    case 'section':
      return (
        <>
          <p className="cms-hint" style={{ margin: 0 }}>{kind === 'handbook' ? 'Starts a new numbered section. Everything below it, up to the next section, belongs to it, and it appears in the contents sidebar.' : 'Policy sections are only available in the Handbook layout.'}</p>
          <label className="cms-field"><span>Style</span>
            <select className="cms-input cms-select" value={b.style} onChange={e => set({ ...b, style: e.target.value as 'intro' | 'policy' })}>
              <option value="policy">Policy (number, title and date header)</option>
              <option value="intro">Introduction (small badge, no header)</option>
            </select>
          </label>
          <div className="cms-two">
            <TextInput label="Anchor" required value={b.id} max={40} placeholder="policy1" hint="Lowercase letters, numbers and hyphens. Used for the link in the contents sidebar." onChange={id => set({ ...b, id: id.toLowerCase() })} />
            <TextInput label="Label in the contents sidebar" required value={b.nav_label} max={60} placeholder="Policy 1.0 — AI Ethics" onChange={nav_label => set({ ...b, nav_label })} />
          </div>
          <TextInput label="Title" required value={b.title} max={200} onChange={title => set({ ...b, title })} />
          {b.style === 'policy' && (
            <div className="cms-two">
              <TextInput label="Number" value={b.number} max={30} placeholder="Policy 1.0" onChange={number => set({ ...b, number })} />
              <TextInput label="Date" value={b.date} max={30} placeholder="Apr 2026" onChange={date => set({ ...b, date })} />
            </div>
          )}
        </>
      );
    case 'ack':
      return (
        <label className="cms-field"><span>Declaration text <small>{b.text.length}/800</small></span>
          <textarea className="cms-input" rows={4} maxLength={800} value={b.text} onChange={e => set({ ...b, text: e.target.value })} />
          <small className="cms-warn-text">Shows the name, job title, signature and date form. It does not send or store anything, exactly as before.</small>
        </label>
      );
    default: return null;
  }
}

/** Add, edit, reorder and remove the content blocks of a page. */
export default function PageBlockEditor({ blocks, kind, onChange, showErrors }: { blocks: PageBlock[]; kind: PageKind; onChange: (next: PageBlock[]) => void; showErrors: boolean }) {
  const types = PAGE_BLOCK_TYPES.filter(t => kind === 'handbook' || t !== 'section');
  const [adding, setAdding] = useState<PageBlockType>('p');
  const full = blocks.length >= MAX_PAGE_BLOCKS;
  const make = (t: PageBlockType): PageBlock => {
    const b = newPageBlock(t);
    if (b.type === 'section') { const used = new Set(blocks.flatMap(x => (x.type === 'section' ? [x.id] : []))); let n = blocks.filter(x => x.type === 'section').length + 1; while (used.has(`section${n}`)) n++; return { ...b, id: `section${n}` }; }
    return b;
  };
  const insertAt = (i: number, t: PageBlockType) => onChange([...blocks.slice(0, i), make(t), ...blocks.slice(i)]);
  const move = (i: number, by: -1 | 1) => { const j = i + by; if (j < 0 || j >= blocks.length) return; const n = blocks.slice(); [n[i], n[j]] = [n[j], n[i]]; onChange(n); };
  const duplicate = (i: number) => {
    const c = JSON.parse(JSON.stringify(blocks[i])) as PageBlock;
    if (c.type === 'section') { const m = make('section'); if (m.type === 'section') c.id = m.id; }   // anchors must stay unique
    onChange([...blocks.slice(0, i + 1), c, ...blocks.slice(i + 1)]);
  };
  const update = (i: number, nb: PageBlock) => onChange(blocks.map((x, j) => (j === i ? nb : x)));

  return (
    <div className="cms-blocks">
      {blocks.length === 0 && <p className="cms-qb-empty">This page has no content yet. Add a first block below.</p>}
      {blocks.map((b, i) => {
        const err = showErrors ? validatePageBlock(b, i + 1, kind) : null;
        return (
          <fieldset className={'cms-q cms-block' + (err ? ' cms-block-bad' : '')} key={i}>
            <legend>{i + 1}. {PAGE_BLOCK_LABEL[b.type]}</legend>
            <div className="cms-q-tools">
              <button type="button" className="adm-btn adm-btn-ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move block ${i + 1} up`}>↑</button>
              <button type="button" className="adm-btn adm-btn-ghost" onClick={() => move(i, 1)} disabled={i === blocks.length - 1} aria-label={`Move block ${i + 1} down`}>↓</button>
              <button type="button" className="adm-btn adm-btn-ghost" onClick={() => duplicate(i)} disabled={full} aria-label={`Duplicate block ${i + 1}`}>Duplicate</button>
              <button type="button" className="adm-btn adm-btn-ghost cms-danger-text" onClick={() => onChange(blocks.filter((_, j) => j !== i))} aria-label={`Remove block ${i + 1}`}>Remove</button>
            </div>
            {SHARED.has(b.type) ? <BlockFields b={b as Block} set={nb => update(i, nb as PageBlock)} /> : <PageOnlyFields b={b} set={nb => update(i, nb)} kind={kind} />}
            {err && <p className="cms-notice cms-notice-err" role="alert">{err}</p>}
            <label className="cms-insert"><span>Insert below</span>
              <select className="cms-input cms-select" value="" disabled={full} onChange={e => { if (e.target.value) insertAt(i + 1, e.target.value as PageBlockType); }} aria-label={`Insert a block below block ${i + 1}`}>
                <option value="">Choose a block…</option>
                {types.map(t => <option key={t} value={t}>{PAGE_BLOCK_LABEL[t]}</option>)}
              </select>
            </label>
          </fieldset>
        );
      })}
      <div className="cms-qb-add">
        <select className="cms-input cms-select" value={types.includes(adding) ? adding : 'p'} onChange={e => setAdding(e.target.value as PageBlockType)} aria-label="Type of block to add">
          {types.map(t => <option key={t} value={t}>{PAGE_BLOCK_LABEL[t]}</option>)}
        </select>
        <button type="button" className="adm-btn adm-btn-primary" disabled={full} onClick={() => insertAt(blocks.length, types.includes(adding) ? adding : 'p')}>Add block</button>
        <small>{blocks.length}/{MAX_PAGE_BLOCKS} blocks</small>
      </div>
    </div>
  );
}
