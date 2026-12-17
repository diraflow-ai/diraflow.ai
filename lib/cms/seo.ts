import type { Metadata } from 'next';
import { anonReader, getCmsReader } from './public';
import { fillSpec } from './homepage-spec';
import { CATALOG_SPEC, draftDocKey, validateCatalog, type SeoSiteDoc } from './catalog-spec';
import { SEO_SITE_DEFAULT } from './catalog-defaults';
import { routeByKey, type RouteKey } from './seo-routes';
import { DEFAULT_SHARE_IMAGE, SITE_NAME, absoluteUrl } from './seo-config';

// Search and sharing details. Every page's metadata goes through here so that all pages get the same things: a canonical address on
// the main domain, sharing cards (Open Graph and Twitter) with an image, and "do not index" when a page is only a preview.

export { SITE_URL, SITE_NAME, DEFAULT_SHARE_IMAGE, absoluteUrl } from './seo-config';
const TAG = 'cms:seo';


/** The overrides saved in Admin → Website → SEO (the draft in preview), or the all-blank defaults if they cannot be read. */
export async function getSeoSite(): Promise<{ doc: SeoSiteDoc; preview: boolean }> {
  try {
    const reader = await getCmsReader([TAG]);
    const run = (sb: typeof reader.sb, p: boolean) => sb.from('cms_settings').select('key,value').in('key', p ? ['seo_site', draftDocKey('seo_site')] : ['seo_site']);
    let preview = reader.preview;
    let res = await run(reader.sb, preview);
    if (res.error && preview) { preview = false; res = await run(anonReader([TAG]), false); }
    if (res.error) throw res.error;
    const byKey = new Map((res.data ?? []).map((r: { key: string; value: unknown }) => [r.key, r.value]));
    const stored = preview && byKey.has(draftDocKey('seo_site')) ? byKey.get(draftDocKey('seo_site')) : byKey.get('seo_site');
    return { doc: fillSpec<SeoSiteDoc>(CATALOG_SPEC.seo_site, stored !== undefined && validateCatalog('seo_site', stored) === null ? stored : SEO_SITE_DEFAULT), preview };
  } catch (e) {
    console.error('[cms] search settings unavailable, using built-in text:', e);
    return { doc: SEO_SITE_DEFAULT, preview: false };
  }
}

type FinishOptions = {
  /** The page's own address, for example /careers or /blog-posts/my-post (may include a query string). */
  path: string;
  /** This page's share image, if it has one. */
  image?: string | null;
  /** The site-wide default image from Admin → Website → SEO. */
  defaultImage?: string | null;
  type?: 'website' | 'article';
};

/**
 * Completes a page's metadata: a canonical address (unless the page chose one), the Open Graph and Twitter cards with a share
 * image, and the site name. Anything the page already set is kept.
 */
export function finishMetadata(meta: Metadata, o: FinishOptions): Metadata {
  const canonical = absoluteUrl(typeof meta.alternates?.canonical === 'string' ? meta.alternates.canonical : o.path);
  const image = absoluteUrl(o.image || o.defaultImage || DEFAULT_SHARE_IMAGE);
  const title = typeof meta.title === 'string' ? meta.title : undefined;
  const og = meta.openGraph;
  const ogTitle = (og?.title as string | undefined) ?? title;
  const ogDescription = (og?.description as string | undefined) ?? meta.description ?? undefined;
  return {
    ...meta,
    alternates: { ...meta.alternates, canonical },
    openGraph: {
      siteName: SITE_NAME, locale: 'en_US', ...og,
      type: (og as { type?: string } | null | undefined)?.type as 'website' | undefined ?? o.type ?? 'website',
      url: canonical, title: ogTitle, description: ogDescription,
      images: og?.images ?? [{ url: image }],
    },
    twitter: { card: 'summary_large_image', title: ogTitle, description: ogDescription, images: [image], ...meta.twitter },
  };
}

/** For pages whose title and description come from their own content: adds the canonical address and sharing cards. */
export async function metadataFor(meta: Metadata, o: Omit<FinishOptions, 'defaultImage'>): Promise<Metadata> {
  const { doc } = await getSeoSite();
  return finishMetadata(meta, { ...o, defaultImage: doc.defaults.og_image });
}

/** The metadata of one fixed page given the saved settings: the built-in text, overridden by whatever Admin → Website → SEO says. */
export function routeMeta(key: RouteKey, doc: SeoSiteDoc, preview: boolean): Metadata {
  const r = routeByKey(key);
  const o = doc.routes[key];
  const title = o.title || r.title;
  const description = o.description || r.description;
  const meta: Metadata = {
    title, description,
    openGraph: { title: o.title || r.og?.title || title, description: o.description || r.og?.description || description, type: r.og?.type ?? 'website' },
    robots: preview ? { index: false, follow: false } : o.noindex ? { index: false, follow: true } : undefined,
  };
  return finishMetadata(meta, { path: r.path, image: o.og_image, defaultImage: doc.defaults.og_image });
}

/** Metadata of one of the fixed pages, read from the saved settings. */
export async function routeMetadata(key: RouteKey): Promise<Metadata> {
  const { doc, preview } = await getSeoSite();
  return routeMeta(key, doc, preview);
}
