import Link from 'next/link';
import { blogs } from '@/data/blogs';

export default function Guides() {
  return (
    <section className="workspace">
      <h1 className="page-title">MediaLoad guides</h1>
      <div className="guide-grid">
        {blogs.map(post => (
          <Link key={post.id} href={`/blog/${post.slug}`} className="surface">
            <small>{post.readTime}</small>
            <h2>{post.title}</h2>
            <p>{post.description}</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
