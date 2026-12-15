import type { HomeSection } from '@/lib/cms/homepage';
import type { TestimonialDoc, TestimonialsDoc } from '@/lib/cms/catalog-spec';
import CaseStudies from './CaseStudies';
import Contact from './Contact';
import Faq from './Faq';
import Hero from './Hero';
import Philosophy from './Philosophy';
import Process from './Process';
import Stats from './Stats';
import Testimonials from './Testimonials';
import VisionMission from './VisionMission';
import WhatWeDo from './WhatWeDo';

/** Sections that use the plain / tinted "block" look. They alternate in the order they appear, so reordering keeps the rhythm. */
const BLOCK = new Set(['case_studies', 'testimonials', 'process', 'stats', 'philosophy', 'faq', 'contact']);

type TestimonialsData = { doc: TestimonialsDoc; items: (TestimonialDoc & { id: string })[] };
type Entry = HomeSection | { key: 'testimonials' };

/** Where the testimonials block goes: right after the case studies, or before "how we work" if the case studies are hidden. */
function withTestimonials(sections: HomeSection[], t?: TestimonialsData): Entry[] {
  if (!t || t.items.length === 0) return sections;
  let at = sections.findIndex(s => s.key === 'case_studies') + 1;
  if (at === 0) at = sections.findIndex(s => s.key === 'process');
  if (at === -1) return sections;
  return [...sections.slice(0, at), { key: 'testimonials' }, ...sections.slice(at)];
}

export default function HomeSections({ sections, testimonials }: { sections: HomeSection[]; testimonials?: TestimonialsData }) {
  let blocks = 0;
  return (
    <>
      {withTestimonials(sections, testimonials).map(s => {
        const alt = BLOCK.has(s.key) ? blocks++ % 2 === 0 : false;
        if (s.key === 'testimonials') return testimonials ? <Testimonials key="testimonials" doc={testimonials.doc} items={testimonials.items} alt={alt} /> : null;
        switch (s.key) {
          case 'hero': return <Hero key={s.key} c={s.content} />;
          case 'what_we_do': return <WhatWeDo key={s.key} c={s.content} />;
          case 'case_studies': return <CaseStudies key={s.key} c={s.content} alt={alt} />;
          case 'process': return <Process key={s.key} c={s.content} alt={alt} />;
          case 'stats': return <Stats key={s.key} c={s.content} alt={alt} />;
          case 'philosophy': return <Philosophy key={s.key} c={s.content} alt={alt} />;
          case 'faq': return <Faq key={s.key} c={s.content} alt={alt} />;
          case 'contact': return <Contact key={s.key} c={s.content} alt={alt} />;
          case 'vision_mission': return <VisionMission key={s.key} c={s.content} />;
        }
      })}
    </>
  );
}
