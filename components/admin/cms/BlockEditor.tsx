'use client';
import { useState } from 'react';
import {
  BLOCK_LABEL, BLOCK_TYPES, MAX_BLOCKS, newBlock, validateBlock, type Block, type BlockType, type CompareColumn, type TraceStep,
} from '@/lib/cms/blog-spec';
import { AssetInput, ListEditor, TextInput, ToggleInput } from './FormParts';
import InlineText from './InlineText';
import './cms.css';

const Select = <T extends string>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: [T, string][] }) => (
  <label className="cms-field"><span>{label}</span>
    <select className="cms-input cms-select" value={value} onChange={e => onChange(e.target.value as T)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  </label>
);

/** The fields for one block. Every field has the same limits the database enforces. */
export function BlockFields({ b, set }: { b: Block; set: (b: Block) => void }) {
  switch (b.type) {
    case 'p':
      return <InlineText label="Paragraph" value={b.text} max={3000} rows={5} onChange={text => set({ ...b, text })} />;
    case 'h2': case 'h3':
      return <TextInput label={b.type === 'h2' ? 'Heading' : 'Subheading'} value={b.text} max={200} onChange={text => set({ ...b, text })} />;
    case 'list':
      return (
        <>
          <ToggleInput label="Numbered list" checked={b.ordered} onChange={ordered => set({ ...b, ordered })} />
          <ListEditor<string> items={b.items} min={1} max={30} noun="Item" newItem={() => ''} onChange={items => set({ ...b, items })}>
            {(it, setIt) => <InlineText label="Text" value={it} max={600} rows={2} onChange={setIt} />}
          </ListEditor>
        </>
      );
    case 'quote':
      return (
        <>
          <InlineText label="Quote" value={b.text} max={1200} rows={3} onChange={text => set({ ...b, text })} />
          <TextInput label="Who said it" value={b.cite} max={200} placeholder="— Name, role" onChange={cite => set({ ...b, cite })} />
        </>
      );
    case 'callout':
      return (
        <>
          <Select label="Style" value={b.tone} onChange={tone => set({ ...b, tone })} options={[['note', 'Note (gold)'], ['info', 'Information (blue)']]} />
          <TextInput label="Label" value={b.label} max={120} placeholder="Key insight" onChange={label => set({ ...b, label })} />
          <InlineText label="Text" value={b.text} max={2000} rows={3} onChange={text => set({ ...b, text })} />
        </>
      );
    case 'stats':
      return (
        <ListEditor<{ num: string; label: string }> items={b.items} min={2} max={4} noun="Number" newItem={() => ({ num: '', label: '' })} onChange={items => set({ ...b, items })}>
          {(it, setIt) => (
            <div className="cms-two">
              <TextInput label="Figure" value={it.num} max={12} placeholder="94%" onChange={num => setIt({ ...it, num })} />
              <TextInput label="Caption" value={it.label} max={160} onChange={label => setIt({ ...it, label })} />
            </div>
          )}
        </ListEditor>
      );
    case 'compare': {
      const upd = (i: number, c: CompareColumn) => set({ ...b, columns: b.columns.map((x, j) => (j === i ? c : x)) });
      return (
        <div className="cms-two">
          {b.columns.map((c, i) => (
            <fieldset className="cms-fieldset" key={i}><legend>Column {i + 1}</legend>
              <Select label="Style" value={c.tone} onChange={tone => upd(i, { ...c, tone })} options={[['bad', 'Problem (✗)'], ['good', 'Better (✓)']]} />
              <TextInput label="Label" value={c.label} max={80} onChange={label => upd(i, { ...c, label })} />
              <TextInput label="Heading" value={c.title} max={120} onChange={title => upd(i, { ...c, title })} />
              <ListEditor<string> items={c.items} min={1} max={10} noun="Point" newItem={() => ''} onChange={items => upd(i, { ...c, items })}>
                {(it, setIt) => <InlineText label="Text" value={it} max={300} rows={2} onChange={setIt} />}
              </ListEditor>
            </fieldset>
          ))}
        </div>
      );
    }
    case 'table': {
      const cols = b.head.length;
      const setHead = (i: number, v: string) => set({ ...b, head: b.head.map((h, j) => (j === i ? v : h)) });
      const setCell = (r: number, c: number, v: string) => set({ ...b, rows: b.rows.map((row, i) => (i === r ? row.map((x, j) => (j === c ? v : x)) : row)) });
      return (
        <div className="cms-field">
          <div className="cms-table-wrap" style={{ overflowX: 'auto' }}>
            <table className="cms-table cms-edit-table">
              <thead><tr>{b.head.map((h, i) => <th key={i}><input className="cms-input" aria-label={`Column ${i + 1} heading`} value={h} maxLength={120} onChange={e => setHead(i, e.target.value)} /></th>)}<th /></tr></thead>
              <tbody>
                {b.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, c) => <td key={c}><input className="cms-input" aria-label={`Row ${r + 1}, column ${c + 1}`} value={cell} maxLength={400} onChange={e => setCell(r, c, e.target.value)} /></td>)}
                    <td><button type="button" className="adm-btn adm-btn-ghost cms-danger-text" disabled={b.rows.length <= 1} onClick={() => set({ ...b, rows: b.rows.filter((_, i) => i !== r) })} aria-label={`Remove row ${r + 1}`}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="cms-qb-add">
            <button type="button" className="adm-btn adm-btn-ghost" disabled={b.rows.length >= 30} onClick={() => set({ ...b, rows: [...b.rows, Array.from({ length: cols }, () => '')] })}>Add row</button>
            <button type="button" className="adm-btn adm-btn-ghost" disabled={cols >= 8} onClick={() => set({ ...b, head: [...b.head, ''], rows: b.rows.map(r => [...r, '']) })}>Add column</button>
            <button type="button" className="adm-btn adm-btn-ghost" disabled={cols <= 1} onClick={() => set({ ...b, head: b.head.slice(0, -1), rows: b.rows.map(r => r.slice(0, -1)) })}>Remove last column</button>
            <small>{cols} columns, {b.rows.length} rows. Cells can use **bold**, *italic* and [links](/page).</small>
          </div>
        </div>
      );
    }
    case 'code':
      return (
        <label className="cms-field"><span>Code <small>{b.text.length}/8000</small></span>
          <textarea className="cms-input cms-mono" rows={8} maxLength={8000} value={b.text} spellCheck={false} onChange={e => set({ ...b, text: e.target.value })} />
        </label>
      );
    case 'steps':
      return (
        <>
          <TextInput label="Title" value={b.label} max={160} placeholder="Example trajectory — task name" onChange={label => set({ ...b, label })} />
          <ListEditor<TraceStep> items={b.steps} min={2} max={12} noun="Step" newItem={() => ({ tone: 'neutral', action: '', note: '', outcome: '', outcome_tone: 'info' })} onChange={steps => set({ ...b, steps })}>
            {(s, setS) => (
              <>
                <div className="cms-two">
                  <Select label="Step style" value={s.tone} onChange={tone => setS({ ...s, tone })} options={[['neutral', 'Neutral (blue)'], ['success', 'Success (gold)'], ['fail', 'Problem (red)']]} />
                  <Select label="Result style" value={s.outcome_tone} onChange={outcome_tone => setS({ ...s, outcome_tone })} options={[['info', 'Information (blue)'], ['ok', 'Good (gold)'], ['err', 'Problem (red)']]} />
                </div>
                <TextInput label="Action" value={s.action} max={200} onChange={action => setS({ ...s, action })} />
                <TextInput label="Note" value={s.note} max={300} onChange={note => setS({ ...s, note })} />
                <TextInput label="Result" value={s.outcome} max={120} onChange={outcome => setS({ ...s, outcome })} />
              </>
            )}
          </ListEditor>
        </>
      );
    case 'pillars':
      return (
        <ListEditor<{ title: string; text: string }> items={b.items} min={2} max={8} noun="Point" newItem={() => ({ title: '', text: '' })} onChange={items => set({ ...b, items })}>
          {(it, setIt) => (
            <>
              <TextInput label="Heading" value={it.title} max={120} onChange={title => setIt({ ...it, title })} />
              <InlineText label="Text" value={it.text} max={800} rows={3} onChange={text => setIt({ ...it, text })} />
            </>
          )}
        </ListEditor>
      );
    case 'image':
      return (
        <>
          <AssetInput label="Image" value={b.src} onChange={src => set({ ...b, src })} hint="Choose from the media library or paste an https:// address." />
          {b.src && /^(\/|https:\/\/)/.test(b.src) && <img src={b.src} alt="" className="cms-thumb" />}
          <TextInput label="Description for people who cannot see the image" value={b.alt} max={200} required onChange={alt => set({ ...b, alt })} />
          <InlineText label="Caption (optional)" value={b.caption} max={400} rows={2} multiline={false} onChange={caption => set({ ...b, caption })} />
        </>
      );
  }
}

/** Add, edit, reorder and remove the content blocks of a post. */
export default function BlockEditor({ blocks, onChange, showErrors }: { blocks: Block[]; onChange: (next: Block[]) => void; showErrors: boolean }) {
  const [adding, setAdding] = useState<BlockType>('p');
  const full = blocks.length >= MAX_BLOCKS;
  const insertAt = (i: number, t: BlockType) => onChange([...blocks.slice(0, i), newBlock(t), ...blocks.slice(i)]);
  const move = (i: number, by: -1 | 1) => { const j = i + by; if (j < 0 || j >= blocks.length) return; const n = blocks.slice(); [n[i], n[j]] = [n[j], n[i]]; onChange(n); };

  return (
    <div className="cms-blocks">
      {blocks.length === 0 && <p className="cms-qb-empty">This post has no content yet. Add a first block below.</p>}
      {blocks.map((b, i) => {
        const err = showErrors ? validateBlock(b, i + 1) : null;
        return (
          <fieldset className={'cms-q cms-block' + (err ? ' cms-block-bad' : '')} key={i}>
            <legend>{i + 1}. {BLOCK_LABEL[b.type]}</legend>
            <div className="cms-q-tools">
              <button type="button" className="adm-btn adm-btn-ghost" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move block ${i + 1} up`}>↑</button>
              <button type="button" className="adm-btn adm-btn-ghost" onClick={() => move(i, 1)} disabled={i === blocks.length - 1} aria-label={`Move block ${i + 1} down`}>↓</button>
              <button type="button" className="adm-btn adm-btn-ghost" onClick={() => onChange([...blocks.slice(0, i + 1), JSON.parse(JSON.stringify(b)) as Block, ...blocks.slice(i + 1)])} disabled={full} aria-label={`Duplicate block ${i + 1}`}>Duplicate</button>
              <button type="button" className="adm-btn adm-btn-ghost cms-danger-text" onClick={() => onChange(blocks.filter((_, j) => j !== i))} aria-label={`Remove block ${i + 1}`}>Remove</button>
            </div>
            <BlockFields b={b} set={nb => onChange(blocks.map((x, j) => (j === i ? nb : x)))} />
            {err && <p className="cms-notice cms-notice-err" role="alert">{err}</p>}
            <label className="cms-insert"><span>Insert below</span>
              <select className="cms-input cms-select" value="" disabled={full} onChange={e => { if (e.target.value) insertAt(i + 1, e.target.value as BlockType); }} aria-label={`Insert a block below block ${i + 1}`}>
                <option value="">Choose a block…</option>
                {BLOCK_TYPES.map(t => <option key={t} value={t}>{BLOCK_LABEL[t]}</option>)}
              </select>
            </label>
          </fieldset>
        );
      })}
      <div className="cms-qb-add">
        <select className="cms-input cms-select" value={adding} onChange={e => setAdding(e.target.value as BlockType)} aria-label="Type of block to add">
          {BLOCK_TYPES.map(t => <option key={t} value={t}>{BLOCK_LABEL[t]}</option>)}
        </select>
        <button type="button" className="adm-btn adm-btn-primary" disabled={full} onClick={() => insertAt(blocks.length, adding)}>Add block</button>
        <small>{blocks.length}/{MAX_BLOCKS} blocks</small>
      </div>
    </div>
  );
}
