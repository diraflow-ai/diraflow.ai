import { Fragment, type ReactNode } from 'react';
import { Inl } from './BlogBody';
import Rich from './Rich';
import AckBox from './AckBox';
import PolicyScrollSpy from './PolicyScrollSpy';
import { COC_CSS, POLICY_CSS } from './pagedoc-css';
import type { PageBlock, PageDoc } from '@/lib/cms/page-spec';

// Renders a website page (Admin → Website → Website pages). Everything becomes real React elements, never raw HTML. The markup and
// class names match the original Code of Conduct and Policy Handbook pages, so their existing styles apply unchanged.

const BADGE_STYLE = { display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: 'rgba(200,146,42,0.1)', border: '1px solid rgba(200,146,42,0.25)', color: '#c8922a', fontSize: '0.72rem', fontWeight: '700', letterSpacing: '0.08em', textTransform: 'uppercase', padding: '0.35rem 0.875rem', borderRadius: '2rem', marginBottom: '1.25rem' } as const;

function Block({ b, kind }: { b: PageBlock; kind: PageDoc['kind'] }): ReactNode {
  switch (b.type) {
    case 'p': return <p><Inl s={b.text} /></p>;
    case 'lead': return <p className="policy-intro"><Inl s={b.text} /></p>;
    case 'note': return <p className="policy-note"><Inl s={b.text} /></p>;
    case 'h2': return <h2>{b.text}</h2>;
    case 'h3': return <h3>{b.text}</h3>;
    case 'divider': return <hr className="coc-divider" />;
    case 'list': {
      const items = b.items.map((it, i) => <li key={i}><Inl s={it} /></li>);
      return b.ordered ? <ol>{items}</ol> : <ul>{items}</ul>;
    }
    case 'table':
      return (
        <table className={kind === 'handbook' ? 'policy-table' : undefined}>
          <thead><tr>{b.head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>
          <tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}><Inl s={c} /></td>)}</tr>)}</tbody>
        </table>
      );
    case 'alert': {
      const inner = <>{b.label ? <><strong>{b.label}</strong>{' '}</> : null}<Inl s={b.text} /></>;
      return b.tone === 'highlight' ? <div className="coc-highlight">{inner}</div> : <div className={`callout callout-${b.tone}`}>{inner}</div>;
    }
    case 'contact':
      return (
        <div className="coc-contact-box">
          <p style={{ fontFamily: "'DM Serif Display',serif", fontSize: '1.2rem', fontWeight: '400', color: 'var(--fg)' }}>{b.title}</p>
          <p>{b.text.split('\n').map((line, i) => <Fragment key={i}>{i > 0 ? <br /> : null}<Inl s={line} /></Fragment>)}</p>
          {b.note ? <p style={{ fontSize: '0.8rem', color: 'var(--subtle,#999)', margin: '0' }}>{b.note}</p> : null}
        </div>
      );
    case 'ack': return <AckBox text={b.text} />;
    case 'section': return null; // drawn by the handbook layout, which groups the blocks that follow it
  }
}

const Blocks = ({ blocks, kind }: { blocks: PageBlock[]; kind: PageDoc['kind'] }) => <>{blocks.map((b, i) => <Block key={i} b={b} kind={kind} />)}</>;

type Group = { head: Extract<PageBlock, { type: 'section' }> | null; blocks: PageBlock[] };
function group(body: PageBlock[]): Group[] {
  const out: Group[] = [{ head: null, blocks: [] }];
  for (const b of body) { if (b.type === 'section') out.push({ head: b, blocks: [] }); else out[out.length - 1].blocks.push(b); }
  return out.filter((g, i) => g.head || g.blocks.length > 0 || i > 0);
}

export default function PageDocView({ doc }: { doc: PageDoc }) {
  const { head } = doc;
  const hero = (
    <section className="page-head"><div className="page-head-bg"></div><div className="container">
      {head.label && <div className="section-label fade-up fade-up-1">{head.label}</div>}
      <h1 className="fade-up fade-up-2"><Rich text={head.title} /></h1>
      {head.intro && <p className="fade-up fade-up-3">{head.intro}</p>}
    </div></section>
  );

  if (doc.kind === 'document') {
    return (
      <>
        <style dangerouslySetInnerHTML={{ __html: COC_CSS }} />
        {hero}
        <section className="block"><div className="coc-wrap">
          {doc.badge && <span className="coc-badge">{doc.badge}</span>}
          {doc.updated && <p className="coc-last-updated">{doc.updated}</p>}
          <Blocks blocks={doc.body} kind="document" />
        </div></section>
      </>
    );
  }

  const groups = group(doc.body);
  const sections = groups.filter(g => g.head).map(g => g.head!);
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: POLICY_CSS }} />
      {hero}
      <section className="block"><div className="policy-layout">
        {sections.length > 0 && (
          <aside className="policy-sidebar"><h4>Contents</h4>
            <nav className="sidebar-nav">{sections.map((s, i) => <Fragment key={s.id}>{i > 0 ? ' ' : null}<a href={`#${s.id}`}>{s.nav_label}</a></Fragment>)}</nav>
          </aside>
        )}
        <div className="policy-content">
          {doc.meta.length > 0 && <div className="policy-meta-box">{doc.meta.map((m, i) => <div key={i}><span>{m.label}</span><strong>{m.value}</strong></div>)}</div>}
          {groups.map((g, i) => {
            if (!g.head) return <Blocks key={i} blocks={g.blocks} kind="handbook" />;
            const s = g.head;
            return s.style === 'intro' ? (
              <div id={s.id} key={i}><span className="coc-badge" style={BADGE_STYLE}>✦ {s.title}</span><Blocks blocks={g.blocks} kind="handbook" /></div>
            ) : (
              <div id={s.id} className="policy-block" key={i}>
                <div className="policy-header">
                  {s.number && <span className="policy-number">{s.number}</span>}<h2>{s.title}</h2>{s.date && <span className="policy-date">{s.date}</span>}
                </div>
                <Blocks blocks={g.blocks} kind="handbook" />
              </div>
            );
          })}
        </div>
      </div></section>
      {sections.length > 0 && <PolicyScrollSpy />}
    </>
  );
}
