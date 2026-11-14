import { readDB } from '@/lib/db';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { notifyDiscord } from '@/lib/discord';
import { headers, cookies } from 'next/headers';
import Link from 'next/link';
import { ShieldAlert, Lock, ArrowLeft, LogIn } from 'lucide-react';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';
import ShareMediaClient from './ShareMediaClient';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const resolvedParams = await params;
  const db = readDB();
  const item = db.library.find(i => i.id === resolvedParams.id);
  
  if (!item) return { title: 'Media Not Found | MediaLoad' };
  
  return {
    title: `${item.title} | MediaLoad`,
    description: `Download "${item.title}" in original quality via MediaLoad.`,
    openGraph: {
      title: item.title,
      description: 'Shared via MediaLoad Secure Cloud',
      images: item.thumbnail ? [item.thumbnail] : [],
    }
  };
}

export default async function SharedMediaPage({ params }: { params: Promise<{ id: string }> }) {
  const resolvedParams = await params;
  const db = readDB();
  const item = db.library.find(i => i.id === resolvedParams.id);
  
  if (!item || !item.filename) {
    notFound();
  }

  // Only allow the user who downloaded it or an administrator to view or play it
  const hasOwner = !!item.userEmail || !!item.ownerKey || !!item.isPrivate;
  if (hasOwner) {
    let isAuthorized = false;
    try {
      const cookieStore = await cookies();
      const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      if (session) {
        const auth = await verifySession(session);
        if (auth.authenticated) {
          if (auth.isAdmin) isAuthorized = true;
          else if (auth.email && item.userEmail && auth.email.toLowerCase() === item.userEmail.toLowerCase()) {
            isAuthorized = true;
          }
        }
      }
    } catch (_) {}

    if (!isAuthorized) {
      return (
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', padding: '1.5rem', fontFamily: 'system-ui, -apple-system, sans-serif' }}>
          <div style={{ maxWidth: '480px', width: '100%', background: '#ffffff', borderRadius: '24px', border: '1px solid #e2e8f0', padding: '2.5rem 2rem', textAlign: 'center', boxShadow: '0 20px 40px rgba(15,23,42,0.06)' }}>
            <div style={{ width: '64px', height: '64px', borderRadius: '20px', background: '#fef2f2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.5rem auto' }}>
              <Lock size={32} />
            </div>
            <h1 style={{ fontSize: '1.65rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.5rem 0', letterSpacing: '-0.025em' }}>
              Private User Media
            </h1>
            <p style={{ color: '#64748b', fontSize: '0.92rem', lineHeight: 1.6, margin: '0 0 2rem 0' }}>
              This video is strictly private to the user who downloaded it. Only the owner account or an administrator can view or play it.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <Link href="/login" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', padding: '0.85rem 1.25rem', borderRadius: '12px', background: '#10b981', color: 'white', fontWeight: 650, fontSize: '0.92rem', textDecoration: 'none', transition: 'background 0.2s' }}>
                <LogIn size={16} />
                <span>Sign In to Your Account</span>
              </Link>
              <Link href="/" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', padding: '0.85rem 1.25rem', borderRadius: '12px', background: '#f1f5f9', color: '#475569', fontWeight: 600, fontSize: '0.92rem', textDecoration: 'none' }}>
                <ArrowLeft size={16} />
                <span>Return to Home</span>
              </Link>
            </div>
          </div>
        </div>
      );
    }
  }

  // 🔔 Discord: share page visit notification
  try {
    const hdrs = await headers();
    const ip = hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() || hdrs.get('x-real-ip') || 'Unknown';
    const country = hdrs.get('cf-ipcountry') || hdrs.get('x-vercel-ip-country') || '🌍';
    const ua = hdrs.get('user-agent') || '';
    const device = ua.includes('iPhone') ? '📱 iPhone' : ua.includes('Android') ? '📱 Android' : ua.includes('iPad') ? '📱 iPad' : ua.includes('Windows') ? '💻 Windows' : ua.includes('Macintosh') ? '🍎 Mac' : '🖥️ Browser';
    const referer = hdrs.get('referer') || undefined;
    notifyDiscord({
      event: 'share_visit',
      title: item.title || 'Untitled',
      url: `https://media.subhan.tech/v/${item.id}`,
      id: item.id,
      type: item.filename.endsWith('.mp3') ? 'audio' : item.filename.match(/\.(jpg|png|webp|jpeg|avif|gif)$/) ? 'image' : 'video',
      thumbnail: item.thumbnail,
      visitorIp: ip,
      visitorCountry: country,
      visitorDevice: device,
      referer,
    }).catch(() => {});
  } catch (_) {}

  return (
    <ShareMediaClient
      item={{
        id: item.id,
        title: item.title,
        url: item.url,
        filename: item.filename,
        thumbnail: item.thumbnail,
        duration: item.duration,
        addedAt: item.addedAt,
      }}
    />
  );
}
