import type { TestimonialDoc, TestimonialsDoc } from '@/lib/cms/catalog-spec';
import Rich from '../Rich';
import { altStyle } from './parts';

/** Client quotes (Admin → Website → Testimonials). Only drawn when at least one testimonial is published. */
export default function Testimonials({ doc, items, alt }: { doc: TestimonialsDoc; items: (TestimonialDoc & { id: string })[]; alt: boolean }) {
  if (items.length === 0) return null;
  return (
    <section className="block" id="testimonials" style={altStyle(alt)}><div className="container">
      {doc.label && <div className="section-label">{doc.label}</div>}
      <h2 className="section-title" style={{ marginBottom: doc.intro ? '1rem' : '3rem' }}><Rich text={doc.title} /></h2>
      {doc.intro && <p style={{ color: 'var(--muted)', maxWidth: 620, lineHeight: 1.7, marginBottom: '3rem' }}>{doc.intro}</p>}
      <div className="grid-3">
        {items.map(t => (
          <div className="testimonial" key={t.id}>
            <blockquote>{t.quote}</blockquote>
            <div className="testimonial-author">
              {t.photo && <div className="avatar"><img src={t.photo} alt="" loading="lazy" /></div>}
              <div><div className="name">{t.name}</div>{t.role && <div className="role">{t.role}</div>}</div>
            </div>
          </div>
        ))}
      </div>
    </div></section>
  );
}
