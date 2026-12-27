import { readDB } from '@/lib/db';
import { notFound } from 'next/navigation';
import { Download, Music, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import styles from './share.module.css';
import { Metadata } from 'next';
import { notifyDiscord } from '@/lib/discord';
import { headers } from 'next/headers';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const resolvedParams = await params;
  const db = readDB();
  const item = db.library.find(i => i.id === resolvedParams.id);
  
  if (!item) return { title: 'Media Not Found' };
  
  return {
    title: item.title + ' | Media Downloader',
    description: 'Shared via Media Downloader',
    openGraph: {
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
  
  const ext = item.filename.toLowerCase();
  const isImageFile = ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif'].some(e => ext.endsWith(e));
  const isAudioFile = ['.mp3', '.m4a'].some(e => ext.endsWith(e));
  const isVideoFile = ['.mp4', '.webm', '.mkv', '.mov'].some(e => ext.endsWith(e));

  const mediaUrl = `/api/media/${item.id}`;
  const shareUrl = `https://m.subhanh.com/v/${encodeURIComponent(item.id)}`;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/lootops.png" width={30} height={30} alt="" />
          <span>Media<strong>Load</strong></span>
        </Link>
        <Link href="/library" className={styles.back}><ArrowLeft size={16} /> Library</Link>
      </header>

      <section className={styles.content} aria-labelledby="media-title">
        <div className={styles.card}>
          <div className={styles.details}>
            <div className={styles.info}>
              <p>Shared file · {ext.split('.').pop()?.toUpperCase()}</p>
              <h1 id="media-title">{item.title || 'Shared media'}</h1>
            </div>
            <a className={styles.save} href={`${mediaUrl}?download=true`} download>
              <Download size={19} /> Save file
            </a>
          </div>
          {(isImageFile || isVideoFile || isAudioFile) && (
            <div className={styles.preview}>
              {isImageFile && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={mediaUrl} alt={item.title || 'Shared image'} />
              )}
              {isVideoFile && <video src={mediaUrl} poster={item.thumbnail} controls playsInline preload="metadata" />}
              {isAudioFile && (
                <div className={styles.audio}>
                  {item.thumbnail ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.thumbnail} alt="" />
                  ) : <Music size={36} aria-hidden="true" />}
                  <audio src={mediaUrl} controls preload="none" />
                </div>
              )}
            </div>
          )}
        </div>
        <details className={styles.phone}>
          <summary>Open on your phone</summary>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=8&data=${encodeURIComponent(shareUrl)}`}
            width={140} height={140} loading="lazy" alt="QR code for this shared file" />
        </details>
        <footer className={styles.footer}>
          <span>Only save files you have permission to use.</span>
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </footer>
      </section>
    </div>
  );
}
