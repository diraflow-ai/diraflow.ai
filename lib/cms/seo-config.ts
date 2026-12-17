// Constants shared by the website, the sitemap, structured data and the admin screens. Pure (no server-only imports), so admin
// components can use it too.

/** The one public address of the site. Everything (canonical links, sitemap, structured data) uses this domain. */
export const SITE_URL = 'https://diraflowai.com';
export const SITE_NAME = 'Diraflow';
/** Used when neither the page nor Admin → Website → SEO names a share image. */
export const DEFAULT_SHARE_IMAGE = '/assets/og-default.png';

export const absoluteUrl = (pathOrUrl: string): string => (/^https?:\/\//i.test(pathOrUrl) ? pathOrUrl : `${SITE_URL}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`);
