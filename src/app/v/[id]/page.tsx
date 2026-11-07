import { readDB } from '@/lib/db';
import { notFound } from 'next/navigation';
import { Download, Music, ShieldCheck, ArrowLeft, Info } from 'lucide-react';
import Link from 'next/link';
import { Metadata } from 'next';
import { notifyDiscord } from '@/lib/discord';
import { headers } from 'next/headers';
import ZoomableImageViewer from '@/components/ZoomableImageViewer';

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

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', background: 'transparent', color: 'var(--foreground)', fontFamily: 'inherit' }}>
      
      {/* Clean Transparent Header */}
      <header style={{ padding: '1.5rem 2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', zIndex: 50 }}>
        <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', textDecoration: 'none', cursor: 'pointer' }}>
          <img src="/logo.png" alt="Logo" style={{ width: '80px', height: 'auto', filter: 'drop-shadow(0 4px 6px rgba(0,0,0,0.1))' }} />
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <div style={{ fontWeight: 900, fontSize: '1.75rem', letterSpacing: '0.02em', lineHeight: 1, textTransform: 'uppercase' }}>
              <span style={{ color: 'var(--foreground)' }}>MEDIA</span>
              <span style={{ color: '#2563eb', marginLeft: '0.4rem' }}>DOWNLOADER</span>
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.65rem', letterSpacing: '0.4em', color: 'var(--foreground)', opacity: 0.7, textTransform: 'uppercase', marginTop: '0.3rem' }}>
              SECURE FILE SHARE
            </div>
          </div>
        </Link>
        <Link 
          href="/library" 
          style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 1.5rem', background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: '12px', color: 'var(--foreground)', textDecoration: 'none', fontWeight: 600, fontSize: '1.1rem', transition: 'all 0.2s', boxShadow: '0 4px 10px rgba(0,0,0,0.05)' }}
        >
          <ArrowLeft size={20} />
          Back to Library
        </Link>
      </header>

      {/* Main Content (Clean Theme-Matched Layout) */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '1rem 2rem 1rem 2rem' }}>
        
        {/* Page Title / Context */}
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 900, color: 'var(--foreground)', margin: '0 0 0.5rem 0', letterSpacing: '-0.02em' }}>
            Ready to Download
          </h1>
          <p style={{ fontSize: '1.1rem', color: 'var(--text-muted)', margin: 0 }}>
            Someone securely shared this media file with you.
          </p>
        </div>

        <div style={{ 
          width: '100%', 
          maxWidth: '1200px', 
          background: 'var(--card-bg)', 
          borderRadius: '24px', 
          overflow: 'hidden', 
          border: '1px solid var(--border)', 
          boxShadow: '0 20px 40px -15px rgba(0, 0, 0, 0.05)',
          display: 'flex',
          flexDirection: 'column',
          backdropFilter: 'blur(10px)'
        }}>
          
          {/* Media Player Area */}
          <div style={{ width: '100%', background: 'rgba(0,0,0,0.03)', display: 'flex', justifyContent: 'center', position: 'relative' }}>
            {isImageFile && (
              <ZoomableImageViewer 
                src={`/api/media/${item.id}`} 
                alt={item.title} 
                mediaId={item.id} 
                maxHeight="75vh" 
              />
            )}
            
            {isVideoFile && (
              <video 
                src={`/api/media/${item.id}`} 
                poster={item.thumbnail} 
                controls 
                autoPlay 
                preload="auto"
                playsInline
                style={{ display: 'block', width: '100%', maxHeight: '70vh' }} 
              />
            )}
            
            {isAudioFile && (
              <div style={{ padding: '5rem 2rem', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '3rem' }}>
                {item.thumbnail ? (
                  <img src={item.thumbnail} alt="Cover" style={{ width: '350px', height: '350px', objectFit: 'cover', borderRadius: '24px', boxShadow: '0 15px 30px -5px rgba(0, 0, 0, 0.15)' }} />
                ) : (
                  <div style={{ width: '200px', height: '200px', background: 'var(--border)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Music size={64} color="var(--text-muted)" />
                  </div>
                )}
                <audio src={`/api/media/${item.id}`} controls autoPlay style={{ width: '100%', maxWidth: '800px', height: '54px', transform: 'scale(1.25)', transformOrigin: 'center', marginTop: '1.5rem' }} />
              </div>
            )}
          </div>
          
          {/* Media Info Footer Panel */}
          <div style={{ padding: '2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1.5rem', borderTop: '1px solid var(--border)' }}>
            
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', flex: '1 1 300px', minWidth: 0 }}>
              <h1 style={{ margin: 0, fontSize: '1.4rem', fontWeight: 600, lineHeight: 1.3, color: 'var(--foreground)' }}>
                {item.title}
              </h1>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 500 }}>
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', background: 'var(--hover)', padding: '0.3rem 0.8rem', borderRadius: '8px' }}><ShieldCheck size={16} /> Securely Shared</span>
                <span style={{ background: 'var(--hover)', padding: '0.3rem 0.8rem', borderRadius: '8px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>{ext.split('.').pop()} FILE</span>
              </div>
            </div>

            <a 
              href={`/api/media/${item.id}?download=true`} 
              download 
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', background: 'var(--primary)', color: 'white', padding: '0.75rem 1.5rem', borderRadius: '12px', textDecoration: 'none', fontWeight: 600, fontSize: '1rem', transition: 'background 0.2s', boxShadow: '0 4px 12px -2px rgba(79, 70, 229, 0.3)', flexShrink: 0, flexGrow: 1, textAlign: 'center', maxWidth: '300px' }}
            >
              <Download size={18} />
              Save File
            </a>
            
          </div>
        </div>

        {/* QR Code Section */}
        <div style={{ marginTop: '2rem', maxWidth: '850px', width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '2rem', padding: '1.5rem 2rem', background: 'var(--card-bg)', border: '1px solid var(--border)', borderRadius: '16px', flexWrap: 'wrap' }}>
          <div style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=140x140&margin=8&color=4f46e5&bgcolor=ffffff&data=https://media.subhan.tech/v/${item.id}`}
              alt="QR Code"
              width={140}
              height={140}
              style={{ borderRadius: '12px', border: '1px solid var(--border)' }}
            />
            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>Scan to open</span>
          </div>
          <div style={{ flex: 1, minWidth: '200px' }}>
            <div style={{ fontWeight: 700, fontSize: '1.1rem', color: 'var(--foreground)', marginBottom: '0.4rem' }}>
              📱 Open on your phone
            </div>
            <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)', lineHeight: 1.6 }}>
              Scan this QR code with your phone camera to instantly open and download this media file on any device - no typing required.
            </p>
          </div>
        </div>

        {/* Disclaimer Box */}
        <div style={{ marginTop: '2.5rem', maxWidth: '850px', padding: '1.25rem 2rem', background: 'rgba(239, 68, 68, 0.05)', border: '1px solid rgba(239, 68, 68, 0.2)', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '1.25rem', color: 'var(--text-muted)' }}>
          <Info size={28} color="#ef4444" style={{ flexShrink: 0 }} />
          <p style={{ margin: 0, fontSize: '0.95rem', lineHeight: 1.6 }}>
            <strong style={{ color: '#ef4444' }}>Disclaimer:</strong> This application is created strictly for educational purposes only. The developers do not endorse, encourage, or support the downloading of copyrighted material. You are solely responsible for ensuring you have the legal right or permission to download and store any media using this tool.
          </p>
        </div>
      </main>

      {/* Minimal Footer for Public Share Page */}
      <footer style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem', fontWeight: 500 }}>
        <div>&copy; {new Date().getFullYear()} Media Downloader. All rights reserved.</div>
        <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: '1.5rem' }}>
          <Link href="/privacy" style={{ color: 'var(--text-muted)', textDecoration: 'none', transition: 'color 0.2s' }}>Privacy Policy</Link>
          <Link href="/terms" style={{ color: 'var(--text-muted)', textDecoration: 'none', transition: 'color 0.2s' }}>Terms of Service</Link>
        </div>
      </footer>
    </div>
  );
}
