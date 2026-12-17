import type { Metadata } from 'next';
import './page.css';
import IndustryDetailView from '@/components/industries/IndustryDetailView';
import { getIndustry } from '@/lib/cms/catalog';
import { metadataFor } from '@/lib/cms/seo';

// /industry-detail?industry=<id>. An unknown or missing id shows the first industry (automotive), as it always has.
type Props = { searchParams: Promise<{ industry?: string | string[] }> };
const first = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const { slug, detail, preview } = await getIndustry(first((await searchParams).industry));
  // The canonical address keeps the ?industry= part (an unknown or missing id shows the first industry, so it is canonical for itself).
  return metadataFor({ title: `${detail.title} — Diraflow`, description: detail.intro.slice(0, 160), robots: preview ? { index: false, follow: false } : undefined }, { path: `/industry-detail?industry=${encodeURIComponent(slug)}` });
}

export default async function Page({ searchParams }: Props) {
  const { detail, doc } = await getIndustry(first((await searchParams).industry));
  return <IndustryDetailView s={detail} texts={doc.detail} />;
}
