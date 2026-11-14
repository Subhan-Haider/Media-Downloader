import { readDB } from '@/lib/db';
import { notFound } from 'next/navigation';
import { Metadata } from 'next';
import { notifyDiscord } from '@/lib/discord';
import { headers } from 'next/headers';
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
