import { getSupabase } from '@/lib/supabase';
import { CATALOG_SPEC, type SeoSiteDoc } from '@/lib/cms/catalog-spec';
import { SEO_SITE_DEFAULT } from '@/lib/cms/catalog-defaults';
import { fillSpec } from '@/lib/cms/homepage-spec';
import { industryRows, pageRows, postRows, routeRows, solutionRows, type AuditRow } from '@/lib/cms/seo-audit';

/** Loads every indexable page, as the administrator sees them, in the shape the audit checks. */
export async function loadAuditRows(): Promise<AuditRow[]> {
  const sb = getSupabase();
  const [doc, solutions, industries, posts, pages, seo] = await Promise.all([
    sb.from('cms_settings').select('value').eq('key', 'seo_site').maybeSingle(),
    sb.from('cms_solutions').select('slug,page,status,scheduled_at'),
    sb.from('cms_industries').select('slug,detail,status,scheduled_at'),
    sb.from('cms_posts').select('slug,title,excerpt,seo,status,scheduled_at'),
    sb.from('cms_pages').select('slug,title,status,scheduled_at'),
    sb.from('cms_seo').select('page_key,title,description,noindex'),
  ]);
  const failed = [solutions, industries, posts, pages].find(r => r.error);
  if (failed?.error) throw failed.error;
  const seoDoc = fillSpec<SeoSiteDoc>(CATALOG_SPEC.seo_site, doc.data?.value ?? SEO_SITE_DEFAULT);
  return [
    ...routeRows(seoDoc),
    ...solutionRows((solutions.data ?? []) as Parameters<typeof solutionRows>[0]),
    ...industryRows((industries.data ?? []) as Parameters<typeof industryRows>[0]),
    ...postRows((posts.data ?? []) as Parameters<typeof postRows>[0]),
    ...pageRows((pages.data ?? []) as Parameters<typeof pageRows>[0], (seo.data ?? []) as Parameters<typeof pageRows>[1]),
  ];
}
