import './page.css';
import Link from 'next/link';
import Rich from '@/components/Rich';
import { getTeamPage } from '@/lib/cms/team';
import { routeMetadata } from '@/lib/cms/seo';

// Title, description and sharing details come from Admin → Website → SEO, with the built-in text as the fallback.
export const generateMetadata = () => routeMetadata('team');

// The text and the leadership cards come from Admin → Website → Team (with built-in fallbacks). Publishing refreshes this
// page immediately; this is the safety net, and how scheduled profiles go live.
export const revalidate = 300;

export default async function Page() {
  const { doc, members, preview } = await getTeamPage();
  const { head, mission, leadership, values, cta } = doc;
  return (
    <>
      {preview && <p role="status" style={{ margin: 0, padding: '.5rem 1rem', textAlign: 'center', fontSize: '.85rem', background: '#fff4d6', color: '#5c4400' }}>Preview mode: you are seeing unpublished changes. Visitors cannot see them yet.</p>}
      <div className="pg-team">
        <section className="page-hero"><div className="team-container-wide"><div className="page-hero-inner">
          {head.label && <div className="team-hero-eyebrow">{head.label}</div>}
          <h1><Rich text={head.title} /></h1>
          {head.intro && <p>{head.intro}</p>}
        </div></div></section>

        <section className="mission-strip"><div className="team-container-wide"><div className="mission-inner">
          <div>
            {mission.label && <div className="team-section-label">{mission.label}</div>}
            <h2 className="mission-title"><Rich text={mission.title} /></h2>
            <div className="mission-body">{mission.paragraphs.map((p, i) => <p key={i}>{p}</p>)}</div>
          </div>
          {mission.stats.length > 0 && (
            <div className="mission-stats">
              {mission.stats.map((s, i) => <div className="mstat" key={i}><div className="mstat-num">{s.value}</div><div className="mstat-lbl">{s.label}</div></div>)}
            </div>
          )}
        </div></div></section>

        {members.length > 0 && (
          <section className="leadership"><div className="arch-overlay"></div><div className="team-container-wide leadership-inner">
            {leadership.label && <div className="leadership-header"><div className="leadership-eyebrow">{leadership.label}</div></div>}
            <div className="leaders-grid">
              {members.map(m => (
                <div className="leader-card" key={m.id}>
                  <div className="leader-photo-wrap"><img src={m.photo} alt={m.name} /></div>
                  <div className="leader-name">{m.name}</div>
                  <div className="leader-role">{m.role}</div>
                  {m.linkedin && <a href={m.linkedin} target="_blank" rel="noopener" className="linkedin-btn">LinkedIn →</a>}
                </div>
              ))}
            </div>
          </div></section>
        )}

        <section className="values-section"><div className="team-container-wide">
          {values.label && <div className="team-section-label">{values.label}</div>}
          <h2 className="values-title"><Rich text={values.title} /></h2>
          <div className="values-grid">
            {values.items.map((v, i) => (
              <div className="value-card" key={i}>
                {v.icon && <div className="value-icon">{v.icon}</div>}
                <h3>{v.title}</h3>
                <p>{v.text}</p>
              </div>
            ))}
          </div>
        </div></section>

        <section className="team-cta-band"><div className="team-container-wide">
          <h2><Rich text={cta.title} /></h2>
          {cta.text && <p>{cta.text}</p>}
          <div className="cta-buttons">
            <Link href={cta.primary.href} className="team-btn team-btn-gold">{cta.primary.label}</Link>
            {cta.secondary.label && cta.secondary.href && <>{' '}<Link href={cta.secondary.href} className="team-btn team-btn-ghost">{cta.secondary.label}</Link></>}
          </div>
        </div></section>
      </div>
    </>
  );
}
