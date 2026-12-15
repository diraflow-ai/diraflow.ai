import { notFound } from 'next/navigation';
import { getDocPage } from '@/lib/cms/pages';
import { pageUrlPath } from '@/lib/cms/page-spec';
import PageDocView from './PageDocView';

/** One website page, from the CMS (with the built-in fallback for the Code of Conduct and the Policy Handbook). */
export default async function PageRoute({ slug }: { slug: string }) {
  const v = await getDocPage(slug);
  if (!v) notFound();
  return (
    <>
      {v.preview && (
        <div role="status" style={{ background: '#fff4d6', color: '#5c4400', padding: '.65rem 1rem', textAlign: 'center', fontSize: '.9rem' }}>
          Preview: {v.pending ? 'this includes changes that are not published yet. ' : v.status === 'published' ? 'this is the live page. ' : `this is a ${v.status} page. `}
          Visitors cannot see unpublished changes.{' '}
          <a href={`/api/cms/preview?redirect=${encodeURIComponent(pageUrlPath(slug))}`}>Exit preview</a>
        </div>
      )}
      <PageDocView doc={v.doc} />
    </>
  );
}
