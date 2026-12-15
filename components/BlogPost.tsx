import Link from 'next/link';
import type { PostView, PostSummary } from '@/lib/cms/blog';
import { formatPostDate, postPath, readingMinutes } from '@/lib/cms/blog-spec';
import BlogBody from './BlogBody';
import ReadingProgress from './ReadingProgress';
import CopyLinkButton from './CopyLinkButton';
import './blog-post.css';

const SITE = 'https://diraflowai.com';

export default function BlogPost({ post, related }: { post: PostView; related: PostSummary[] }) {
  const { doc, slug } = post;
  const url = `${SITE}${postPath(slug)}`;
  return (
    <div className="pg-bp">
      <ReadingProgress />
      {post.preview && post.pending && (
        <div style={{ background: '#fff7e0', color: '#6b4a00', padding: '0.6rem 1rem', fontSize: '0.85rem', textAlign: 'center' }}>
          You are previewing changes that have not been published yet.
        </div>
      )}

      <div className="post-hero">
        {doc.image ? <img src={doc.image} alt={doc.image_alt} loading="eager" /> : null}
        <div className="post-hero-content">
          <div className="post-hero-cat-row">
            {doc.category ? <><span className="post-hero-cat" style={doc.accent ? { background: doc.accent } : undefined}>{doc.category}</span>{' '}</> : null}
            <span className="post-hero-date">{formatPostDate(doc.published_on)}</span>{' '}
            <span className="post-hero-read">{readingMinutes(doc)} min read</span>
          </div>
          <h1>{doc.title}</h1>
        </div>
      </div>

      <div className="container-article">
        <div className="post-subheader">
          <Link href="/blog" className="back-link">← Back to blog</Link>
          <div className="post-author-row">
            <div className="bp-post-author">
              {doc.author.avatar ? <img src={doc.author.avatar} alt={doc.author.name} /> : null}
              <div>
                <div className="author-name">{doc.author.name}</div>
                <div className="author-title">{doc.author.role}</div>
              </div>
            </div>
            <div className="share-row">
              <span className="share-label">Share</span>{' '}
              <a className="share-btn" target="_blank" rel="noopener" title="Share on X"
                href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(doc.title)}&url=${url}`}>𝕏</a>{' '}
              <a className="share-btn" target="_blank" rel="noopener" title="Share on LinkedIn"
                href={`https://www.linkedin.com/sharing/share-offsite/?url=${url}`}>in</a>{' '}
              <CopyLinkButton />
            </div>
          </div>
        </div>
      </div>

      <main className="container-article">
        <article className="bp-post-body"><BlogBody blocks={doc.body} /></article>
        {related.length > 0 && (
          <section className="related-section">
            <h3>More from the blog</h3>
            <div className="related-grid">
              {related.map(r => (
                <Link key={r.slug} href={postPath(r.slug)} className="related-card">
                  <div className="related-cat">{r.category}</div>
                  <h4>{r.title}</h4>
                  <p>{r.blurb || r.excerpt}</p>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
