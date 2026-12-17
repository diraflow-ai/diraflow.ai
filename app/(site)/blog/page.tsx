import BlogIndex from '@/components/BlogIndex';
import { getBlogIndex } from '@/lib/cms/blog';
import { CSS } from './legacy';
import { routeMetadata } from '@/lib/cms/seo';

// The blog is managed in Admin → Website → Blog. New and changed posts appear straight after Publish (the 5-minute
// refresh is only the safety net, and how scheduled posts go live).
export const revalidate = 300;

// Title, description and sharing details come from Admin → Website → SEO, with the built-in text as the fallback.
export const generateMetadata = () => routeMetadata('blog');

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
