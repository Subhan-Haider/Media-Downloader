import Link from 'next/link';
import { ArrowUpRight, BookOpen } from 'lucide-react';
import { blogs } from '@/data/blogs';
import styles from './page.module.css';

export default function BlogIndexPage() {
  return (
    <main className={styles.page}>
      <header className={styles.intro}>
        <h1>Guides for the curious.</h1>
        <p>Clear, practical reads on media, formats, and getting more from what you save.</p>
      </header>

      <section className={styles.grid} aria-label="Blog articles">
        {blogs.map((blog) => (
          <Link key={blog.id} href={`/blog/${blog.slug}`} className={styles.card}>
            <div className={styles.imageWrap}>
              <img src={blog.imageUrl} alt="" />
              <span className={styles.readTime}>{blog.readTime}</span>
            </div>
            <div className={styles.cardBody}>
              <h2>{blog.title}</h2>
              <p>{blog.description}</p>
              <span className={styles.readLink}>Read article <ArrowUpRight size={16} /></span>
            </div>
          </Link>
        ))}
      </section>
    </main>
  );
}
