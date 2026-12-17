import { CSS } from './legacy';
import IndustriesIndex from '@/components/industries/IndustriesIndex';
import { getIndustriesIndex } from '@/lib/cms/catalog';
import { routeMetadata } from '@/lib/cms/seo';

// Title, description and sharing details come from Admin → Website → SEO, with the built-in text as the fallback.
export const generateMetadata = () => routeMetadata('industries');

// Cards and text come from Admin → Website → Industries. Publishing refreshes this page immediately; this is the safety net.
export const revalidate = 300;

export default async function Page() {
  const { doc, cards } = await getIndustriesIndex();
  return (
    <>
      {CSS && <style dangerouslySetInnerHTML={{ __html: CSS }} />}
      <IndustriesIndex doc={doc} cards={cards} />
    </>
  );
}
