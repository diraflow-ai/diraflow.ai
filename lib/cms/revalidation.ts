import { SLUG_RE, pagePath, type CmsRefreshTable } from './types';
import { isRootPage } from './page-spec';

export type RevalidationTargets = { paths: string[]; tags: string[]; /** invalidate everything under these layouts (e.g. '/' = the whole site) */ layouts?: string[] };

/**
 * What to refresh on the public site when a piece of content changes.
 * Add one case per content module as it is built (jobs → /careers, articles → /blog, ...).
 * Returns null for unknown input so the API route can refuse it.
 */
export function revalidationTargets(table: string, slug?: string | null): RevalidationTargets | null {
  const cleanSlug = slug && SLUG_RE.test(slug) && slug.length <= 80 ? slug : null;
  switch (table as CmsRefreshTable) {
    case 'cms_pages':
      return {
        paths: [...(cleanSlug ? [pagePath(cleanSlug), ...(isRootPage(cleanSlug) ? [`/${cleanSlug}`] : [])] : []), '/sitemap-pages.xml'],
        tags: ['cms:pages', ...(cleanSlug ? [`cms:page:${cleanSlug}`] : [])],
      };
    case 'cms_solutions':
      return { paths: ['/solutions', '/sitemap-pages.xml', ...(cleanSlug ? [`/${cleanSlug}`] : [])], tags: ['cms:solutions'] };
    case 'cms_industries':
      return { paths: ['/industries', '/industry-detail', '/sitemap-pages.xml'], tags: ['cms:industries'] };
    case 'cms_homepage':
      return { paths: ['/'], tags: ['cms:homepage'] };
    case 'cms_settings':
      return { paths: [], tags: ['cms:settings'], layouts: ['/'] };
    case 'cms_posts':
      return {
        paths: ['/blog', '/sitemap-pages.xml', ...(cleanSlug ? [`/blog-posts/${cleanSlug}`] : [])],
        tags: ['cms:posts', ...(cleanSlug ? [`cms:post:${cleanSlug}`] : [])],
      };
    case 'cms_seo':   // search and sharing details sit in every page's head, so refresh the whole site and the page list
      return { paths: ['/sitemap-pages.xml'], tags: ['cms:seo'], layouts: ['/'] };
    case 'cms_team':
      return { paths: ['/team'], tags: ['cms:team'] };
    case 'cms_testimonials':
      return { paths: ['/'], tags: ['cms:testimonials'] };
    case 'cms_jobs':
      return { paths: ['/careers'], tags: ['cms:jobs'] };
    default:
      return null;
  }
}
