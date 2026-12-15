import type { Metadata } from 'next';
import BlogIndex from '@/components/BlogIndex';
import { getBlogIndex } from '@/lib/cms/blog';
import { CSS } from './legacy';

// The blog is managed in Admin → Website → Blog. New and changed posts appear straight after Publish (the 5-minute
// refresh is only the safety net, and how scheduled posts go live).
export const revalidate = 300;

export const metadata: Metadata = {
  "title": "Blog — AI Training Data Insights | Diraflow",
  "description": "Thinking on AI training data, agentic evaluation, RLHF, red-teaming, and the evolving landscape of human-AI collaboration from the Diraflow team.",
  "openGraph": {
    "title": "Blog — Diraflow AI",
    "description": "Insights on AI training data, agentic evaluation, and the future of human-AI collaboration.",
    "type": "website",
    "url": "https://diraflowai.com/blog"
  },
  "alternates": {
    "canonical": "https://diraflowai.com/blog"
  }
};

export default async function Page() {
  const { posts } = await getBlogIndex();
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <section className="blog-head">
        <div className="container">
          <div className="section-label">Insights &amp; perspectives</div>
          <h1>The <em>Diraflow</em> Blog</h1>
          <p>Thinking on AI training data, agentic evaluation, and the evolving landscape of human-AI collaboration.</p>
        </div>
      </section>
      <BlogIndex posts={posts} />
    </>
  );
}
