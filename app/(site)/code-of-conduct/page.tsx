import type { Metadata } from 'next';
import PageRoute from '@/components/PageRoute';
import { docPageMetadata } from '@/lib/cms/pages';

// Managed in Admin → Website → Website pages (with a built-in fallback). Publishing refreshes this page immediately; the 5-minute
// refresh is only the safety net, and how scheduled pages go live.
export const revalidate = 300;

export const generateMetadata = (): Promise<Metadata> => docPageMetadata('code-of-conduct');
export default function Page() { return <PageRoute slug="code-of-conduct" />; }
