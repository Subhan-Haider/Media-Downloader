import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Link from 'next/link';
import { Download, ListMusic, Tv, Rss } from 'lucide-react';
import { cookies } from 'next/headers';
import Script from 'next/script';

const inter = Inter({ subsets: ["latin"] });

import { readDB } from '@/lib/db';
import { verifySession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const db = readDB();
  return {
    title: db.settings?.siteTitle || "Media Server",
    description: db.settings?.siteDescription || "Universal Media Downloader and Server",
    // Personal space URLs contain access keys. Keep paths out of document.referrer.
    referrer: 'strict-origin',
    icons: {
      icon: "/logo.png",
    }
  }
}

import type { Viewport } from 'next';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

import MainLayout from '@/components/MainLayout';
import Analytics from '@/components/Analytics';

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const session = cookieStore.get('session')?.value;
  let isAdmin = false;
  if (session) {
    try {
      const auth = await verifySession(session);
      isAdmin = !!auth.isAdmin;
    } catch (e) {
      isAdmin = false;
    }
  }
  
  const db = readDB();
  const themeColor = db.settings?.themeColor || '#0070f3';
  const announcement = db.settings?.announcementText;

  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className} suppressHydrationWarning>
        <Script
          id="browser-extension-attribute-cleanup"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var origSetAttr = Element.prototype.setAttribute;
                  Element.prototype.setAttribute = function(name, val) {
                    if (
                      name === 'bis_skin_checked' ||
                      name === 'bis_register' ||
                      (typeof name === 'string' && (name.indexOf('__processed_') === 0 || name.indexOf('bis_') === 0))
                    ) {
                      return;
                    }
                    return origSetAttr.apply(this, arguments);
                  };

                  function cleanAttrs() {
                    try {
                      if (document.body) {
                        var bAttrs = document.body.getAttributeNames ? document.body.getAttributeNames() : [];
                        for (var i = 0; i < bAttrs.length; i++) {
                          if (bAttrs[i].indexOf('bis_') === 0 || bAttrs[i].indexOf('__processed_') === 0) {
                            document.body.removeAttribute(bAttrs[i]);
                          }
                        }
                      }
                      var nodes = document.querySelectorAll('[bis_skin_checked], [bis_register]');
                      for (var j = 0; j < nodes.length; j++) {
                        nodes[j].removeAttribute('bis_skin_checked');
                        nodes[j].removeAttribute('bis_register');
                      }
                    } catch (err) {}
                  }

                  if (typeof document !== 'undefined') {
                    if (document.readyState === 'loading') {
                      document.addEventListener('DOMContentLoaded', cleanAttrs, { once: true });
                    } else {
                      cleanAttrs();
                    }
                  }

                  // Auto-recover from stale chunks on new deployments
                  if (typeof window !== 'undefined') {
                    function handleChunkError(err) {
                      var msg = (err && (err.message || err.toString())) ? (err.message || err.toString()).toLowerCase() : '';
                      if (msg.indexOf('chunk') !== -1 && (msg.indexOf('failed') !== -1 || msg.indexOf('error') !== -1)) {
                        var lastReload = sessionStorage.getItem('chunk_reload');
                        var now = Date.now();
                        if (!lastReload || now - parseInt(lastReload, 10) > 10000) {
                          sessionStorage.setItem('chunk_reload', now.toString());
                          window.location.reload();
                        }
                      }
                    }
                    window.addEventListener('error', function(e) { handleChunkError(e.error || e); });
                    window.addEventListener('unhandledrejection', function(e) { handleChunkError(e.reason); });
                  }
                } catch(e) {}
              })();
            `,
          }}
        />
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
        <MainLayout isAdmin={isAdmin}>
          {children}
        </MainLayout>
        <Analytics />
      </body>
    </html>
  );
}
