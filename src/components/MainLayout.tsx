"use client";

import { usePathname } from 'next/navigation';
import Navigation from './Navigation';
import Link from 'next/link';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // If this is a public share page, render without the global app shell (no nav, no padding, no footer)
  if (pathname?.startsWith('/v/')) {
    return <main>{children}</main>;
  }

  // Otherwise, render the standard app shell
  return (
    <>
      <Navigation />
      
      <main className={pathname === '/' ? 'landing' : 'app-main'}>
        {children}
      </main>
      <footer className="site-footer">
        <span>© {new Date().getFullYear()} MediaLoad</span>
        <nav aria-label="Footer">
          <Link href="/about">About</Link>
          <Link href="/blog">Guides</Link>
          <Link href="/api-reference">API</Link>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
        <span>Only save media you have permission to use.</span>
      </footer>
    </>
  );
}
