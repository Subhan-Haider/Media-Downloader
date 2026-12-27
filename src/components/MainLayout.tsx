"use client";

import { usePathname } from 'next/navigation';
import Navigation from './Navigation';

export default function MainLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  // If this is a public share page, render without the global app shell (no nav, no padding)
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
    </>
  );
}
