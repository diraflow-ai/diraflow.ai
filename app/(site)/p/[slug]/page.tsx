import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import PageRoute from '@/components/PageRoute';
import { docPageMetadata } from '@/lib/cms/pages';
import { isRootPage } from '@/lib/cms/page-spec';
import { SLUG_RE, pagePath } from '@/lib/cms/types';

// Renders pages created in Admin → Website → Website pages. Only live pages are served (the database enforces it); an administrator
// who clicked Preview also sees drafts, with a banner. The Code of Conduct and the Policy Handbook keep their own addresses.
// Next.js only accepts a literal number here (keep it equal to PUBLIC_REVALIDATE_SECONDS in lib/cms/public.ts).
export const revalidate = 300;

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!SLUG_RE.test(slug) || isRootPage(slug)) return {};
  return docPageMetadata(slug, pagePath(slug));
}

export default async function CmsPage({ params }: Props) {
  const { slug } = await params;
  if (!SLUG_RE.test(slug)) notFound();
  if (isRootPage(slug)) redirect(`/${slug}`);
  return <PageRoute slug={slug} />;
}
