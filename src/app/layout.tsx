import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

import { readDB } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const db = readDB();
  return {
    title: db.settings?.siteTitle || "Media Server",
    description: db.settings?.siteDescription || "Universal Media Downloader and Server",
  }
}

import type { Viewport } from 'next';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

import MainLayout from '@/components/MainLayout';

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const db = readDB();
  const themeColor = db.settings?.themeColor || '#4945dc';
  const announcement = db.settings?.announcementText;

  return (
    <html lang="en">
      <body className={inter.className}>
        <style dangerouslySetInnerHTML={{__html: `
          :root {
            --primary: ${themeColor};
            --primary-hover: ${themeColor}dd;
            --primary-rgb: ${parseInt(themeColor.slice(1,3), 16)}, ${parseInt(themeColor.slice(3,5), 16)}, ${parseInt(themeColor.slice(5,7), 16)};
          }
        `}} />
        {announcement && (
          <div style={{ background: 'var(--primary)', color: 'white', textAlign: 'center', padding: '0.75rem', fontWeight: 600, zIndex: 1000, position: 'relative' }}>
            {announcement}
          </div>
        )}
        <MainLayout>
          {children}
        </MainLayout>
      </body>
    </html>
  );
}
