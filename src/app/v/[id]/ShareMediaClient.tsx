'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
  Download, Music, ShieldCheck, ArrowLeft, Info, 
  Share2, Check, Copy, ExternalLink, Sparkles, Film, 
  Smartphone, Monitor, FileText 
} from 'lucide-react';
import ZoomableImageViewer from '@/components/ZoomableImageViewer';

interface ShareMediaProps {
  item: {
    id: string;
    title: string;
    url: string;
    filename: string;
    thumbnail?: string;
    duration?: string;
    addedAt: number;
  };
}

export default function ShareMediaClient({ item }: ShareMediaProps) {
  const [copied, setCopied] = useState(false);

  const ext = item.filename.toLowerCase();
  const isImageFile = ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif'].some(e => ext.endsWith(e));
  const isAudioFile = ['.mp3', '.m4a', '.wav', '.flac', '.aac'].some(e => ext.endsWith(e));
  const isVideoFile = ['.mp4', '.webm', '.mkv', '.mov', '.ts'].some(e => ext.endsWith(e));
  const fileExtLabel = ext.split('.').pop()?.toUpperCase() || 'FILE';

  const shareUrl = typeof window !== 'undefined' ? window.location.href : `https://media.subhan.tech/v/${item.id}`;

  const handleCopyLink = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      }
    } catch (_) {}
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: item.title,
          text: `Check out "${item.title}" on MediaLoad`,
          url: shareUrl,
        });
      } catch (_) {}
    } else {
      handleCopyLink();
    }
  };

  return (
    <div className="share-page-wrapper">
      <style jsx global>{`
        .share-page-wrapper {
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          background: #ffffff;
          color: #0f172a;
          font-family: inherit;
        }

        /* ── Sticky Luxury Header ── */
        .share-header {
          position: sticky;
          top: 0;
          z-index: 50;
          height: 64px;
          display: flex;
          align-items: center;
          padding: 0 clamp(1rem, 4vw, 3rem);
          background: rgba(255, 255, 255, 0.88);
          border-bottom: 1px solid rgba(226, 232, 240, 0.8);
          backdrop-filter: blur(20px) saturate(180%);
          -webkit-backdrop-filter: blur(20px) saturate(180%);
          box-shadow: 0 4px 20px -2px rgba(15, 23, 42, 0.03);
        }
        .share-header-inner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          max-width: 1200px;
          margin: 0 auto;
          gap: 1rem;
        }

        .share-logo {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          text-decoration: none;
          flex-shrink: 0;
        }
        .share-logo-badge {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          background: #ffffff;
          border: 1px solid rgba(226, 232, 240, 0.9);
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
        }
        .share-logo-badge img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }
        .share-logo-text {
          font-size: 1.2rem;
          font-weight: 750;
          letter-spacing: -0.04em;
          color: #0f172a;
          line-height: 1;
        }
        .share-logo-text span {
          background: linear-gradient(135deg, #059669 0%, #10b981 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }

        .share-nav-actions {
          display: flex;
          align-items: center;
          gap: 0.65rem;
        }
        .share-nav-btn {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.45rem 0.95rem;
          border-radius: 9999px;
          border: 1px solid rgba(226, 232, 240, 0.9);
          background: #ffffff;
          color: #334155;
          font-size: 0.82rem;
          font-weight: 600;
          text-decoration: none;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03);
          transition: all 0.18s ease;
        }
        .share-nav-btn:hover {
          background: #f8fafc;
          border-color: #cbd5e1;
          color: #0f172a;
          transform: translateY(-1px);
        }

        /* ── Main Container ── */
        .share-main {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          width: 100%;
          max-width: 1060px;
          margin: 0 auto;
          padding: clamp(1.75rem, 4vw, 3rem) clamp(1rem, 3vw, 1.5rem) 4rem;
        }

        /* ── Heading ── */
        .share-hero {
          text-align: center;
          margin-bottom: 2rem;
          display: flex;
          flex-direction: column;
          align-items: center;
        }
        .share-badge {
          display: inline-flex;
          align-items: center;
          gap: 0.4rem;
          padding: 0.35rem 0.85rem;
          border-radius: 9999px;
          background: #ecfdf5;
          border: 1px solid #a7f3d0;
          color: #047857;
          font-size: 0.78rem;
          font-weight: 600;
          margin-bottom: 0.85rem;
        }
        .share-title {
          font-size: clamp(1.75rem, 5vw, 2.5rem);
          font-weight: 800;
          color: #0f172a;
          margin: 0 0 0.4rem 0;
          letter-spacing: -0.035em;
          line-height: 1.15;
        }
        .share-subtitle {
          font-size: clamp(0.92rem, 2vw, 1.05rem);
          color: #64748b;
          margin: 0;
          max-width: 520px;
          line-height: 1.55;
        }

        /* ── Showcase Card ── */
        .showcase-card {
          width: 100%;
          background: #ffffff;
          border-radius: 24px;
          overflow: hidden;
          border: 1px solid rgba(226, 232, 240, 0.9);
          box-shadow: 
            0 25px 60px -15px rgba(15, 23, 42, 0.08),
            0 0 1px 1px rgba(15, 23, 42, 0.03);
          display: flex;
          flex-direction: column;
        }

        /* ── Media Screen ── */
        .media-screen {
          width: 100%;
          background: #090d16;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
          min-height: 240px;
          max-height: min(74vh, 650px);
          overflow: hidden;
        }
        .media-screen video {
          display: block;
          max-width: 100%;
          max-height: min(74vh, 650px);
          object-fit: contain;
          outline: none;
        }

        /* Audio Player Styling */
        .audio-player-box {
          width: 100%;
          padding: clamp(2.5rem, 5vw, 4rem) 1.5rem;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 1.75rem;
          background: linear-gradient(180deg, #111827 0%, #030712 100%);
        }
        .audio-cover {
          width: min(240px, 60vw);
          height: min(240px, 60vw);
          border-radius: 20px;
          object-fit: cover;
          box-shadow: 0 16px 36px rgba(0, 0, 0, 0.45);
          border: 2px solid rgba(255, 255, 255, 0.1);
        }
        .audio-cover-placeholder {
          width: min(200px, 50vw);
          height: min(200px, 50vw);
          border-radius: 50%;
          background: rgba(255, 255, 255, 0.06);
          border: 2px solid rgba(255, 255, 255, 0.1);
          display: flex;
          align-items: center;
          justify-content: center;
          color: #94a3b8;
        }
        .audio-element {
          width: 100%;
          max-width: 580px;
          height: 48px;
          outline: none;
        }

        /* ── Details Panel ── */
        .media-details {
          padding: clamp(1.25rem, 3vw, 2rem);
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 1.25rem;
          border-top: 1px solid #e2e8f0;
          background: #ffffff;
        }
        .media-info {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
          flex: 1 1 300px;
          min-width: 0;
        }
        .media-title {
          margin: 0;
          font-size: clamp(1.05rem, 2.2vw, 1.35rem);
          font-weight: 700;
          line-height: 1.35;
          color: #0f172a;
          word-break: break-word;
        }
        .media-badges {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 0.5rem;
        }
        .media-tag {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          background: #f1f5f9;
          color: #475569;
          padding: 0.3rem 0.75rem;
          border-radius: 8px;
          font-size: 0.78rem;
          font-weight: 600;
        }
        .media-tag.success {
          background: #ecfdf5;
          color: #047857;
        }

        /* ── Action Buttons ── */
        .media-actions {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          flex: 1 1 auto;
          justify-content: flex-end;
          min-width: 280px;
        }
        .btn-save-main {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.55rem;
          background: linear-gradient(135deg, #059669 0%, #10b981 100%);
          color: #ffffff;
          padding: 0.85rem 1.6rem;
          border-radius: 14px;
          font-size: 0.96rem;
          font-weight: 700;
          text-decoration: none;
          box-shadow: 0 8px 24px rgba(16, 185, 129, 0.28);
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          border: none;
          cursor: pointer;
          flex: 1 1 auto;
          height: 50px;
        }
        .btn-save-main:hover {
          background: linear-gradient(135deg, #047857 0%, #059669 100%);
          box-shadow: 0 10px 28px rgba(16, 185, 129, 0.35);
          transform: translateY(-1px);
          color: #ffffff;
        }
        .btn-share-alt {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.45rem;
          padding: 0.85rem 1.25rem;
          border-radius: 14px;
          border: 1.5px solid #cbd5e1;
          background: #ffffff;
          color: #334155;
          font-size: 0.92rem;
          font-weight: 650;
          cursor: pointer;
          height: 50px;
          transition: all 0.18s ease;
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03);
          white-space: nowrap;
        }
        .btn-share-alt:hover {
          background: #f8fafc;
          border-color: #94a3b8;
          color: #0f172a;
          transform: translateY(-1px);
        }

        /* ── QR & Cross-device Section ── */
        .share-aux-row {
          width: 100%;
          max-width: 820px;
          margin-top: 2rem;
          display: flex;
          align-items: center;
          gap: 1.75rem;
          padding: 1.5rem 1.75rem;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 20px;
          box-shadow: 0 10px 30px -10px rgba(15, 23, 42, 0.04);
        }
        .qr-box {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 0.5rem;
          flex-shrink: 0;
        }
        .qr-image {
          border-radius: 12px;
          border: 1px solid #e2e8f0;
          padding: 6px;
          background: #ffffff;
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.04);
        }
        .qr-label {
          font-size: 0.72rem;
          color: #64748b;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .qr-info h4 {
          margin: 0 0 0.35rem 0;
          font-size: 1.08rem;
          font-weight: 700;
          color: #0f172a;
          display: flex;
          align-items: center;
          gap: 0.45rem;
        }
        .qr-info p {
          margin: 0;
          font-size: 0.88rem;
          line-height: 1.6;
          color: #64748b;
        }

        /* ── Disclaimer Box ── */
        .share-disclaimer {
          width: 100%;
          max-width: 820px;
          margin-top: 1.5rem;
          padding: 1.1rem 1.4rem;
          border-radius: 14px;
          background: #fef2f2;
          border: 1px solid #fecaca;
          display: flex;
          align-items: flex-start;
          gap: 1rem;
          color: #991b1b;
          font-size: 0.84rem;
          line-height: 1.55;
        }

        /* ── Responsive Mobile Optimizations ── */
        @media (max-width: 640px) {
          .share-header {
            height: 58px;
            padding: 0 1rem;
          }
          .share-logo-badge {
            width: 32px;
            height: 32px;
          }
          .share-logo-text {
            font-size: 1.05rem;
          }
          .share-nav-btn span {
            display: none;
          }
          .share-nav-btn {
            padding: 0.45rem 0.65rem;
          }
          .share-main {
            padding: 1.25rem 0.85rem 3rem;
          }
          .share-hero {
            margin-bottom: 1.25rem;
          }
          .share-title {
            font-size: 1.65rem;
          }
          .share-subtitle {
            font-size: 0.88rem;
          }
          .showcase-card {
            border-radius: 18px;
          }
          .media-screen {
            max-height: 60vh;
            min-height: 200px;
          }
          .media-details {
            padding: 1.15rem 1rem;
            flex-direction: column;
            align-items: stretch;
            gap: 1rem;
          }
          .media-info {
            flex: 1 1 100%;
          }
          .media-title {
            font-size: 1.05rem;
          }
          .media-actions {
            flex-direction: column;
            width: 100%;
            min-width: 100%;
            gap: 0.55rem;
          }
          .btn-save-main, .btn-share-alt {
            width: 100%;
            height: 48px;
          }
          .share-aux-row {
            flex-direction: column;
            text-align: center;
            padding: 1.25rem 1rem;
            margin-top: 1.25rem;
          }
          .qr-info h4 {
            justify-content: center;
          }
          .share-disclaimer {
            padding: 0.95rem 1.1rem;
            font-size: 0.8rem;
          }
        }
      `}</style>

      {/* Global Header for Shared Page */}
      <header className="share-header">
        <div className="share-header-inner">
          <Link href="/" className="share-logo">
            <div className="share-logo-badge">
              <img src="/logo.png" alt="MediaLoad Logo" onError={(e) => {
                (e.currentTarget as HTMLElement).style.display = 'none';
              }} />
            </div>
            <div className="share-logo-text">
              Media<span>Load</span>
            </div>
          </Link>

          <div className="share-nav-actions">
            <Link href="/" className="share-nav-btn" title="Download new media">
              <Download size={15} />
              <span>Downloader</span>
            </Link>
            <Link href="/library" className="share-nav-btn" title="Open media library">
              <ArrowLeft size={15} />
              <span>Library</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="share-main">
        {/* Hero title */}
        <div className="share-hero">
          <div className="share-badge">
            <ShieldCheck size={14} />
            <span>Secure Cloud Share</span>
          </div>
          <h1 className="share-title">Ready to Download</h1>
          <p className="share-subtitle">
            This media file was securely shared with you in original, high-fidelity quality.
          </p>
        </div>

        {/* Media Showcase Card */}
        <div className="showcase-card">
          {/* Media Player Screen */}
          <div className="media-screen">
            {isImageFile && (
              <ZoomableImageViewer 
                src={`/api/media/${item.id}`} 
                alt={item.title} 
                mediaId={item.id} 
                maxHeight="74vh" 
              />
            )}

            {isVideoFile && (
              <video 
                src={`/api/media/${item.id}`} 
                poster={item.thumbnail} 
                controls 
                autoPlay 
                preload="metadata"
                playsInline
              />
            )}

            {isAudioFile && (
              <div className="audio-player-box">
                {item.thumbnail ? (
                  <img src={item.thumbnail} alt="Cover" className="audio-cover" />
                ) : (
                  <div className="audio-cover-placeholder">
                    <Music size={54} />
                  </div>
                )}
                <audio src={`/api/media/${item.id}`} controls autoPlay className="audio-element" />
              </div>
            )}
          </div>

          {/* Details & Actions Footer */}
          <div className="media-details">
            <div className="media-info">
              <h2 className="media-title">{item.title}</h2>
              <div className="media-badges">
                <span className="media-tag success">
                  <ShieldCheck size={13} />
                  <span>Secure Share</span>
                </span>
                <span className="media-tag">
                  {isVideoFile ? <Film size={13} /> : isAudioFile ? <Music size={13} /> : <FileText size={13} />}
                  <span>{fileExtLabel}</span>
                </span>
                {item.duration ? (
                  <span className="media-tag">
                    Duration: {Math.floor(Number(item.duration) / 60)}:{String(Number(item.duration) % 60).padStart(2, '0')}
                  </span>
                ) : null}
              </div>
            </div>

            {/* Action buttons */}
            <div className="media-actions">
              <button 
                type="button" 
                onClick={handleNativeShare} 
                className="btn-share-alt"
                title="Share or copy link"
              >
                {copied ? <Check size={16} color="#059669" /> : <Share2 size={16} />}
                <span>{copied ? 'Copied Link!' : 'Share'}</span>
              </button>

              <a 
                href={`/api/media/${item.id}?download=true`} 
                download 
                className="btn-save-main"
              >
                <Download size={18} />
                <span>Save File</span>
              </a>
            </div>
          </div>
        </div>

        {/* QR Code cross-device section */}
        <div className="share-aux-row">
          <div className="qr-box">
            <img
              src={`https://api.qrserver.com/v1/create-qr-code/?size=130x130&margin=6&color=0f172a&bgcolor=ffffff&data=https://media.subhan.tech/v/${item.id}`}
              alt="Scan QR code"
              width={120}
              height={120}
              className="qr-image"
            />
            <span className="qr-label">Scan to open</span>
          </div>

          <div className="qr-info">
            <h4>
              <Smartphone size={18} color="#059669" />
              <span>Open instantly on your mobile device</span>
            </h4>
            <p>
              Scan this QR code with your smartphone camera to open and stream this file directly on mobile — no typing or login required.
            </p>
          </div>
        </div>

        {/* Disclaimer */}
        <div className="share-disclaimer">
          <Info size={20} style={{ flexShrink: 0, marginTop: '2px' }} />
          <p style={{ margin: 0 }}>
            <strong>Notice:</strong> This service is provided for educational and personal preview purposes. Users are responsible for respecting the copyright and intellectual property rights of the respective content creators.
          </p>
        </div>
      </main>

      {/* Minimal Footer */}
      <footer style={{ padding: '2rem 1rem', textAlign: 'center', color: '#94a3b8', fontSize: '0.82rem', borderTop: '1px solid #f1f5f9' }}>
        <div>&copy; {new Date().getFullYear()} MediaLoad. All rights reserved.</div>
      </footer>
    </div>
  );
}
