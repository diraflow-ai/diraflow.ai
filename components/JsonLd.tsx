import { ldJson } from '@/lib/cms/jsonld';

/** Structured data for search engines. Not visible on the page. */
export default function JsonLd({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(data) }} />;
}
