import { loadSitemapEntries, toXml } from '@/lib/cms/sitemap';

// The page list for search engines. /sitemap.xml (a small static file) points here. It updates itself when content is published or
// unpublished, and refreshes by itself every 5 minutes.
export const revalidate = 300;

export async function GET() {
  return new Response(toXml(await loadSitemapEntries()), { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
}
