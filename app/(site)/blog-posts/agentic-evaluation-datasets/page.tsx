import type { Metadata } from 'next';
import SlugPage, { generateMetadata as slugMetadata } from '../[slug]/page';

// Left over from before the blog moved into the CMS. This post is now managed in Admin → Website → Blog and served like every
// other post; this file only forwards to the shared page, so an old copy of this folder can never show outdated content.
// You can delete this whole folder (including page.css) once Phase 7 is confirmed working.
export const revalidate = 300;

const params = Promise.resolve({ slug: 'agentic-evaluation-datasets' });
export const generateMetadata = (): Promise<Metadata> => slugMetadata({ params });
export default async function Page() { return SlugPage({ params }); }
