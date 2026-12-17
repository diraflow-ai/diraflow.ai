import './page.css';
import SolutionsIndex from '@/components/solutions/SolutionsIndex';
import { getSolutionsIndex } from '@/lib/cms/catalog';
import { routeMetadata } from '@/lib/cms/seo';

// Title, description and sharing details come from Admin → Website → SEO, with the built-in text as the fallback.
export const generateMetadata = () => routeMetadata('solutions');

// Cards and text come from Admin → Website → Solutions. Publishing refreshes this page immediately; this is the safety net.
export const revalidate = 300;

export default async function Page() {
  const { doc, cards } = await getSolutionsIndex();
  return <SolutionsIndex doc={doc} cards={cards} />;
}
