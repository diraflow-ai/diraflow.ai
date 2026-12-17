import { CSS } from './legacy';
import HomeSections from '@/components/home/HomeSections';
import { getHomepage } from '@/lib/cms/homepage';
import JsonLd from '@/components/JsonLd';
import { organizationLd, websiteLd } from '@/lib/cms/jsonld';
import { getSiteConfig } from '@/lib/cms/site';
import { getTestimonials } from '@/lib/cms/team';
import { routeMetadata } from '@/lib/cms/seo';

// Title, description and sharing details come from Admin → Website → SEO, with the built-in text as the fallback.
export const generateMetadata = () => routeMetadata('home');

// The sections below come from Admin → Website → Homepage (with built-in fallbacks). Publishing refreshes this page
// immediately; this is the safety net, and how nothing stays stale for long.
export const revalidate = 300;

export default async function Page() {
  const [{ sections, preview }, testimonials, { site }] = await Promise.all([getHomepage(), getTestimonials(), getSiteConfig()]);
  return (
    <>
      {CSS && <style dangerouslySetInnerHTML={{ __html: CSS }} />}
      {preview && <p role="status" style={{ margin: 0, padding: '.5rem 1rem', textAlign: 'center', fontSize: '.85rem', background: '#fff4d6', color: '#5c4400' }}>Preview mode: you are seeing unpublished homepage drafts that visitors cannot see.</p>}
      {!preview && <><JsonLd data={organizationLd(site)} /><JsonLd data={websiteLd(site)} /></>}
      <HomeSections sections={sections} testimonials={testimonials} />
    </>
  );
}
