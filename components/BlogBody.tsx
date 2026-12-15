import type { ReactNode } from 'react';
import { parseInline, type Block, type Inline } from '../lib/cms/blog-spec';

// Renders a post's content blocks. Everything becomes real React elements (never raw HTML), so a post cannot add scripts,
// styles or event handlers. The markup matches the original post HTML, so the existing blog styles apply unchanged.

const renderNodes = (nodes: Inline[]): ReactNode[] =>
  nodes.map((n, i) => {
    if (typeof n === 'string') return n;
    if ('b' in n) return <strong key={i}>{renderNodes(n.b)}</strong>;
    if ('i' in n) return <em key={i}>{renderNodes(n.i)}</em>;
    const external = /^https?:\/\//i.test(n.a);
    return <a key={i} href={n.a} {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{n.t}</a>;
  });

/** Text with **bold**, *italic* and [links](/address) shown as formatting. */
export const Inl = ({ s }: { s: string }) => <>{renderNodes(parseInline(s))}</>;

function BlockView({ b }: { b: Block }) {
  switch (b.type) {
    case 'p': return <p><Inl s={b.text} /></p>;
    case 'h2': return <h2>{b.text}</h2>;
    case 'h3': return <h3>{b.text}</h3>;
    case 'list': {
      const items = b.items.map((it, i) => <li key={i}><Inl s={it} /></li>);
      return b.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
    }
    case 'quote': return <blockquote><Inl s={b.text} />{b.cite ? <cite>{b.cite}</cite> : null}</blockquote>;
    case 'callout':
      return (
        <div className={b.tone === 'info' ? 'callout-info' : 'callout'}>
          <div className="callout-label">{b.label}</div>
          <p><Inl s={b.text} /></p>
        </div>
      );
    case 'stats':
      return (
        <div className={`stat-strip${b.items.length === 3 ? '' : ` n${b.items.length}`}`}>
          {b.items.map((it, i) => <div className="stat-box" key={i}><div className="stat-num">{it.num}</div><div className="stat-lbl">{it.label}</div></div>)}
        </div>
      );
    case 'compare':
      return (
        <div className="compare-cols">
          {b.columns.map((c, i) => (
            <div className="compare-col" key={i}>
              <div className={`compare-col-head col-${c.tone}`}>
                <div className="col-label">{c.label}</div>
                {c.title ? <h4>{c.title}</h4> : null}
              </div>
              <div className="compare-col-body"><ul>{c.items.map((it, j) => <li key={j}><Inl s={it} /></li>)}</ul></div>
            </div>
          ))}
        </div>
      );
    case 'table':
      return (
        <table>
          <thead><tr>{b.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
          <tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}><Inl s={c} /></td>)}</tr>)}</tbody>
        </table>
      );
    case 'code': return <pre><code>{b.text}</code></pre>;
    case 'steps':
      return (
        <div className="trajectory-viz">
          <div className="traj-label">{b.label}</div>
          <div className="traj-steps">
            {b.steps.map((s, i) => (
              <div className={`traj-step ${s.tone}`} key={i}>
                <div className="traj-dot">{i + 1}</div>
                <div className="traj-body">
                  <div className="traj-action">{s.action}</div>
                  {s.note ? <div className="traj-note">{s.note}</div> : null}
                  {s.outcome ? <div className={`traj-outcome ${s.outcome_tone}`}>{s.outcome}</div> : null}
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    case 'pillars':
      return (
        <div className="pillars">
          {b.items.map((it, i) => (
            <div className="pillar" key={i}>
              <div className="pillar-num">{String(i + 1).padStart(2, '0')}</div>
              <div className="pillar-content"><h3>{it.title}</h3><p><Inl s={it.text} /></p></div>
            </div>
          ))}
        </div>
      );
    case 'image':
      return <figure><img src={b.src} alt={b.alt} loading="lazy" />{b.caption ? <figcaption><Inl s={b.caption} /></figcaption> : null}</figure>;
  }
}

export default function BlogBody({ blocks }: { blocks: Block[] }) {
  return <>{blocks.map((b, i) => <BlockView key={i} b={b} />)}</>;
}
