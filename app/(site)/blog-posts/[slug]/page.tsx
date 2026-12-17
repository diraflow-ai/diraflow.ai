import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import BlogPost from '@/components/BlogPost';
import JsonLd from '@/components/JsonLd';
import { blogPostingLd } from '@/lib/cms/jsonld';
import { getSiteConfig } from '@/lib/cms/site';
import { getBlogIndex, getPost, listPostSlugs, pickRelated } from '@/lib/cms/blog';
import { postSeo, postPath } from '@/lib/cms/blog-spec';
import { metadataFor } from '@/lib/cms/seo';
import { SLUG_RE } from '@/lib/cms/types';

// Articles are rendered from the CMS (Admin → Website → Blog). Posts that exist at build time are pre-built; a post
// published later renders on demand and is then cached. Publishing refreshes the page straight away.
export const revalidate = 300;
export const dynamicParams = true;

const SITE = 'https://diraflowai.com';

export async function generateStaticParams() {
  return (await listPostSlugs()).map(slug => ({ slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const slug = (await params).slug;
  if (!SLUG_RE.test(slug)) return {};
  const post = await getPost(slug);
  if (!post) return {};
  const s = postSeo(post.doc);
  return metadataFor({
    title: s.title,
    description: s.description,
    openGraph: { title: s.ogTitle, description: s.ogDescription, type: 'article', url: `${SITE}${postPath(slug)}`, images: s.ogImage ? [s.ogImage] : undefined },
    robots: post.preview ? { index: false, follow: false } : undefined,
  }, { path: postPath(slug), image: s.ogImage, type: 'article' });
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  if (!SLUG_RE.test(slug)) notFound();
  const post = await getPost(slug);
  if (!post) notFound();
  const { posts } = await getBlogIndex();
  const { site } = await getSiteConfig();
  return (
    <>
      {!post.preview && <JsonLd data={blogPostingLd({ slug, title: post.doc.title, excerpt: post.doc.excerpt, image: post.doc.image, published_on: post.doc.published_on, author: post.doc.author.name }, site)} />}
      <BlogPost post={post} related={pickRelated(slug, post.doc, posts)} />
    </>
  );
}
