import type { SiteSettings } from './site-config';
import { SITE_NAME, SITE_URL, absoluteUrl } from './seo-config';

// Structured data (schema.org) that helps search engines understand who the site belongs to and what a blog post is. Only facts the
// site already shows are included, and empty fields are left out entirely.

type Json = Record<string, unknown>;
const clean = (o: Json): Json => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v !== undefined && v !== null && !(Array.isArray(v) && v.length === 0)));

export function organizationLd(site: Pick<SiteSettings, 'name' | 'tagline' | 'logo_url' | 'contact_email' | 'contact_phone' | 'socials'>): Json {
  return clean({
    '@context': 'https://schema.org', '@type': 'Organization', name: site.name || SITE_NAME, url: SITE_URL,
    logo: site.logo_url ? absoluteUrl(site.logo_url) : undefined, description: site.tagline,
    email: site.contact_email, telephone: site.contact_phone,
    sameAs: site.socials.map(s => s.url).filter(u => /^https:\/\//.test(u)),
  });
}

export const websiteLd = (site: Pick<SiteSettings, 'name'>): Json => ({ '@context': 'https://schema.org', '@type': 'WebSite', name: site.name || SITE_NAME, url: SITE_URL });

export function blogPostingLd(p: { slug: string; title: string; excerpt: string; image: string; published_on: string; author: string }, site: Pick<SiteSettings, 'name' | 'logo_url'>): Json {
  const url = absoluteUrl(`/blog-posts/${p.slug}`);
  return clean({
    '@context': 'https://schema.org', '@type': 'BlogPosting', headline: [...p.title].slice(0, 110).join(''), description: p.excerpt,
    image: p.image ? [absoluteUrl(p.image)] : undefined, datePublished: p.published_on,
    author: p.author ? { '@type': 'Person', name: p.author } : undefined,
    publisher: clean({ '@type': 'Organization', name: site.name || SITE_NAME, logo: site.logo_url ? { '@type': 'ImageObject', url: absoluteUrl(site.logo_url) } : undefined }),
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
  });
}

/** JSON for a <script type="application/ld+json"> tag. "<" is escaped so nothing in the data can close the tag early. */
export const ldJson = (data: Json): string => JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
