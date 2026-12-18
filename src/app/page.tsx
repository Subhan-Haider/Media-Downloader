'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { 
  Download, Music, Loader2, ShieldCheck, CloudOff, 
  Image as ImageIcon, Link2, X, Sparkles, Clipboard, 
  Zap, Lock, Play, ChevronDown, CheckCircle2, ShieldAlert
} from 'lucide-react';
import Link from 'next/link';
import styles from './page.module.css';

function isStoryLink(url: string) {
  return /^https?:\/\/(?:[\w-]+\.)*instagram\.com\/stories\/(?!highlights\/)[\w.]{1,30}\/\d{1,24}\/?(?:[?#].*)?$/i.test(url.trim());
}

function PlatformIcon({ url }: { url: string }) {
  const u = url.toLowerCase().trim();
  if (u.includes('instagram.com') || u.includes('instagr.am')) {
    return (
      <span title="Instagram detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
          <defs>
            <radialGradient id="igIconGrad" r="150%" cx="30%" cy="107%">
              <stop offset="0%" stopColor="#fdf497" />
              <stop offset="5%" stopColor="#fdf497" />
              <stop offset="45%" stopColor="#fd5949" />
              <stop offset="60%" stopColor="#d6249f" />
              <stop offset="90%" stopColor="#285AEB" />
            </radialGradient>
          </defs>
          <rect x="2" y="2" width="20" height="20" rx="5.5" fill="url(#igIconGrad)" />
          <rect x="5.5" y="5.5" width="13" height="13" rx="3.5" fill="none" stroke="white" strokeWidth="1.6" />
          <circle cx="12" cy="12" r="3.2" fill="none" stroke="white" strokeWidth="1.6" />
          <circle cx="15.8" cy="8.2" r="0.9" fill="white" />
        </svg>
      </span>
    );
  }

  if (u.includes('youtube.com') || u.includes('youtu.be')) {
    return (
      <span title="YouTube detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <rect x="2" y="4" width="20" height="16" rx="4.5" fill="#FF0000" />
          <polygon points="10,8 16,12 10,16" fill="white" />
        </svg>
      </span>
    );
  }

  if (u.includes('tiktok.com')) {
    return (
      <span title="TikTok detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#000000" />
          <path d="M15.5 8c-.6-.4-1-.9-1.2-1.7h-1.8v7.5c0 1-.8 1.8-1.8 1.8s-1.8-.8-1.8-1.8.8-1.8 1.8-1.8c.2 0 .4 0 .6.1V9.9c-.2 0-.4-.1-.6-.1-2 0-3.6 1.6-3.6 3.6s1.6 3.6 3.6 3.6 3.6-1.6 3.6-3.6V9.4c.8.6 1.8.9 2.8.9V8.4c-.6 0-1.1-.1-1.5-.4z" fill="#00f2fe" />
          <path d="M15.3 7.8c-.6-.4-1-.9-1.2-1.7h-1.8v7.5c0 1-.8 1.8-1.8 1.8s-1.8-.8-1.8-1.8.8-1.8 1.8-1.8c.2 0 .4 0 .6.1V9.9c-.2 0-.4-.1-.6-.1-2 0-3.6 1.6-3.6 3.6s1.6 3.6 3.6 3.6-1.6 3.6-3.6V9.4c.8.6 1.8.9 2.8.9V8.4c-.6 0-1.1-.1-1.5-.4z" fill="#fe2c55" style={{ mixBlendMode: 'screen' }} />
          <path d="M15.4 7.9c-.6-.4-1-.9-1.2-1.7h-1.8v7.5c0 1-.8 1.8-1.8 1.8s-1.8-.8-1.8-1.8.8-1.8 1.8-1.8c.2 0 .4 0 .6.1V9.9c-.2 0-.4-.1-.6-.1-2 0-3.6 1.6-3.6 3.6s1.6 3.6 3.6 3.6-1.6 3.6-3.6V9.4c.8.6 1.8.9 2.8.9V8.4c-.6 0-1.1-.1-1.5-.4z" fill="#ffffff" />
        </svg>
      </span>
    );
  }

  if (u.includes('twitter.com') || u.includes('x.com')) {
    return (
      <span title="X / Twitter detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#0f1419" />
          <path d="M14.5 6.5h2l-4.4 5.1 5.2 6.9h-4l-3.2-4.1-3.6 4.1H4.5l4.7-5.4L4.2 6.5h4.1l2.9 3.8 3.3-3.8zm-.7 10.7h1.1L8.1 7.6H6.9l6.9 9.6z" fill="white" />
        </svg>
      </span>
    );
  }

  if (u.includes('facebook.com') || u.includes('fb.watch')) {
    return (
      <span title="Facebook detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#1877F2" />
          <path d="M13.5 20v-7h2.3l.4-2.7h-2.7V8.6c0-.8.2-1.3 1.4-1.3h1.4V4.9c-.2 0-1.1-.1-2.1-.1-2.1 0-3.5 1.3-3.5 3.6v1.9H8.4v2.7h2.3v7h2.8z" fill="white" />
        </svg>
      </span>
    );
  }

  if (u.includes('pinterest.com') || u.includes('pin.it')) {
    return (
      <span title="Pinterest detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" fill="#E60023" />
          <path d="M12 4.5c-4.1 0-7.5 3.4-7.5 7.5 0 3.2 2 5.9 4.8 6.9-.1-.6-.1-1.5 0-2.1.1-.6.9-3.7.9-3.7s-.2-.5-.2-1.2c0-1.1.7-2 1.5-2 .7 0 1 .5 1 1.2 0 .7-.5 1.8-.7 2.8-.2.9.5 1.6 1.4 1.6 1.7 0 3-1.8 3-4.4 0-2.3-1.6-3.9-4-3.9-2.7 0-4.3 2-4.3 4.1 0 .8.3 1.7.7 2.2.1.1.1.2 0 .4l-.3 1.1c0 .2-.2.2-.4.1-1.3-.6-2.1-2.5-2.1-4 0-3.3 2.4-6.3 6.9-6.3 3.6 0 6.5 2.6 6.5 6.1 0 3.6-2.3 6.5-5.4 6.5-1.1 0-2.1-.6-2.4-1.2l-.7 2.5c-.2.9-.9 2-1.3 2.7.9.3 1.9.4 3 .4 4.1 0 7.5-3.4 7.5-7.5s-3.4-7.5-7.5-7.5z" fill="white" />
        </svg>
      </span>
    );
  }

  if (u.includes('reddit.com')) {
    return (
      <span title="Reddit detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" fill="#FF4500" />
          <path d="M17.5 12c0-.7-.6-1.3-1.3-1.3-.4 0-.7.2-.9.4-1-.7-2.3-1.1-3.8-1.2l.6-3 2.1.4c0 .6.5 1.1 1.1 1.1.6 0 1.1-.5 1.1-1.1s-.5-1.1-1.1-1.1c-.5 0-.9.3-1 .8l-2.4-.5c-.1 0-.3.1-.3.2l-.8 3.5c-1.5.1-2.9.5-3.9 1.2-.2-.2-.5-.4-.9-.4-.7 0-1.3.6-1.3 1.3 0 .5.3 1 .8 1.2 0 .2 0 .4 0 .7 0 2.3 2.5 4.1 5.6 4.1s5.6-1.8 5.6-4.1c0-.2 0-.4 0-.7.4-.2.8-.7.8-1.2zm-7.7.8c0-.4.3-.8.8-.8s.8.3.8.8-.3.8-.8.8-.8-.4-.8-.8zm4.4 2.8c-.8.8-2.3.8-2.4.8s-1.6 0-2.4-.8c-.1-.1-.1-.3 0-.4.1-.1.3-.1.4 0 .6.6 1.8.6 2 .6s1.4 0 2-.6c.1-.1.3-.1.4 0 .1.1.1.3 0 .4zm-.2-2c-.4 0-.8-.3-.8-.8s.3-.8.8-.8.8.3.8.8-.4.8-.8.8z" fill="white" />
        </svg>
      </span>
    );
  }

  return (
    <span title={url ? "Direct media link" : "Paste link here"} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
      <Link2 size={20} strokeWidth={2.2} />
    </span>
  );
}

const PLATFORMS = [
  { name: 'YouTube', color: '#FF0000', label: '4K / HDR / Shorts' },
  { name: 'Instagram', color: '#E1306C', label: 'Reels / Photos / Audio' },
  { name: 'TikTok', color: '#000000', label: 'No Watermark HD' },
  { name: 'X / Twitter', color: '#0f1419', label: 'High Bitrate MP4' },
  { name: 'Reddit', color: '#FF4500', label: 'Video with Sound' },
  { name: 'Facebook', color: '#1877F2', label: 'Reels & Videos' },
  { name: 'Pinterest', color: '#E60023', label: 'Pins & High-Res' },
  { name: 'SoundCloud', color: '#FF5500', label: 'Lossless MP3' },
  { name: 'Vimeo', color: '#1AB7EA', label: 'Ultra HD 1080p/4K' },
  { name: 'Twitch', color: '#9146FF', label: 'Clips & VODs' },
];

const FAQS = [
  {
    q: 'What resolutions and video qualities are supported?',
    a: 'MediaLoad automatically detects and extracts the highest possible quality provided by the source, ranging from standard 720p and 1080p full HD up to crystal clear 2K and 4K (2160p) with audio tracks preserved and muxed in original fidelity.'
  },
  {
    q: 'Can I extract only the audio (MP3) from a video?',
    a: 'Yes! Simply paste any video link and click the "Audio" button. MediaLoad extracts the cleanest audio stream without recompressing, delivering crisp 320kbps MP3 or AAC tracks instantly.'
  },
  {
    q: 'Does MediaLoad remove watermarks from TikTok or Instagram?',
    a: 'Yes, when supported by the source platform, MediaLoad retrieves the raw, un-watermarked high-definition master file directly from the content delivery network.'
  },
  {
    q: 'How does the Private Vault protect my downloads?',
    a: 'By enabling the "Download Privately" toggle (available for administrators), your downloads bypass public feeds and are stored in an encrypted private space accessible only with your authenticated credentials.'
  },
  {
    q: 'Can I download multiple links at the same time?',
    a: 'Yes, click "+ Add another URL" to queue multiple media links simultaneously. The high-speed background queue will download and process them sequentially without slowing down your browser.'
  }
];

export default function Home() {
  const [urls, setUrls] = useState<string[]>(['']);
  const [quality, setQuality] = useState('best');
  const [availableQualities, setAvailableQualities] = useState<number[]>([]);
  const [metadata, setMetadata] = useState<Record<number, { title?: string, thumbnail?: string, duration?: string, error?: string, isPhoto?: boolean, photoCount?: number }>>({});
  const [fetchingQualities, setFetchingQualities] = useState(false);
  const [loading, setLoading] = useState<'video' | 'audio' | 'image' | null>(null);
  const [useStorySession, setUseStorySession] = useState(false);
  const hasStory = urls.some(isStoryLink);
  const singleStory = urls.length === 1 && hasStory;
  const [isAdmin, setIsAdmin] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [accessKeysRequired, setAccessKeysRequired] = useState(false);
  const [accessKey, setAccessKey] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [sponsorHtml, setSponsorHtml] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const router = useRouter();

  useEffect(() => {
    const fetchAuthAndSettings = async () => {
      try {
        const [authRes, settingsRes] = await Promise.all([
          fetch('/api/auth/me', { cache: 'no-store' }),
          fetch('/api/settings', { cache: 'no-store' })
        ]);
        const authData = authRes.ok ? await authRes.json().catch(() => ({})) : {};
        const settingsData = settingsRes.ok ? await settingsRes.json().catch(() => ({})) : {};

        setIsAdmin(!!authData?.isAdmin);
        const loggedIn = !!authData?.authenticated || !!authData?.email;
        setIsLoggedIn(loggedIn);
        setAccessKeysRequired(!!settingsData?.accessKeysRequired);
        if (settingsData?.settings?.sponsorHtml && !authData?.isAdmin) {
          setSponsorHtml(settingsData.settings.sponsorHtml);
        }

        const savedKey = localStorage.getItem('accessKey');
        if (savedKey && settingsData?.accessKeysRequired && !authData?.isAdmin && !loggedIn) {
          router.push('/' + savedKey);
        }
      } catch (e) {
        console.error('Failed to fetch auth/settings:', e);
      }
    };

    fetchAuthAndSettings();

    const handleFocus = () => fetchAuthAndSettings();
    window.addEventListener('focus', handleFocus);
    window.addEventListener('visibilitychange', handleFocus);

    return () => {
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('visibilitychange', handleFocus);
    };
  }, [router]);

  // Fetch metadata for each valid URL
  useEffect(() => {
    const timers: NodeJS.Timeout[] = [];
    urls.forEach((url, i) => {
      if (!url || !url.startsWith('http')) {
        setMetadata(prev => { const next = { ...prev }; delete next[i]; return next; });
        if (i === 0) { setAvailableQualities([]); setQuality('best'); }
        return;
      }
      const timer = setTimeout(async () => {
        if (i === 0) {
          setFetchingQualities(true);
          setMetadata(prev => { const next = { ...prev }; if (next[i]) next[i].error = undefined; return next; });
        }
        try {
          const res = await fetch('/api/metadata', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, publicStoryPreview: true }),
          });

          let data;
          const text = await res.text();
          try {
            data = JSON.parse(text);
          } catch (err) {
            console.error("Failed to parse metadata JSON:", text.substring(0, 200));
            throw new Error("Invalid response from server");
          }

          if (!res.ok) {
            throw new Error(data.error || 'Failed to fetch metadata');
          }

          if (!data.title && !data.thumbnail) {
            throw new Error('No metadata found for this URL');
          }

          setMetadata(prev => ({ ...prev, [i]: { title: data.title, thumbnail: data.thumbnail, duration: data.duration, error: undefined } }));

          if (i === 0 && data.qualities && data.qualities.length > 0) {
            setAvailableQualities(data.qualities);
            setQuality('best');
          }
        } catch (e: any) {
          console.error("Metadata fetch error:", e);
          setMetadata(prev => ({ ...prev, [i]: { error: e.message || 'Error loading metadata' } }));
          if (i === 0) setAvailableQualities([]);
        } finally {
          if (i === 0) setFetchingQualities(false);
        }
      }, 1000);
      timers.push(timer);
    });
    return () => timers.forEach(t => clearTimeout(t));
  }, [JSON.stringify(urls)]);

  const handleDownload = async (type: 'video' | 'audio' | 'image') => {
    const validUrls = urls.filter(u => u.trim().startsWith('http'));
    if (validUrls.length === 0) return;

    setLoading(type);
    try {
      for (const url of validUrls) {
        const jobType = type === 'image' && isStoryLink(url)
          ? (useStorySession ? 'story-photo-session' : 'story-photo')
          : type;
        const res = await fetch('/api/queue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, type: jobType, quality, embedSubs: true, isPrivate, accessKey }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (data.error === 'Invalid access key' || data.error === 'Access key limit reached') {
            setIsUnlocked(false);
            localStorage.removeItem('accessKey');
          }
          throw new Error(data.error || 'Failed to queue');
        }
      }
      router.push('/queue');
    } catch (e: any) {
      alert(`Request failed: ${e.message}`);
    } finally {
      setLoading(null);
    }
  };

  const updateUrl = (index: number, value: string) => {
    setUseStorySession(false);
    const newUrls = [...urls];
    newUrls[index] = value;
    setUrls(newUrls);
  };

  const handleUnlock = async () => {
    try {
      const res = await fetch('/api/access-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: accessKey })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.valid) {
        localStorage.setItem('accessKey', accessKey);
        router.push('/' + accessKey);
      } else {
        alert(data.error || 'Invalid key');
      }
    } catch (e) {
      alert('Failed to validate key');
    }
  };

  return (
    <div className={styles.home}>
      {/* Subtle organic light backdrop glow */}
      <div className={styles.heroGlow} aria-hidden="true" />

      {/* Hero section */}
      <div className={styles.hero}>
        <h1 className={styles.title}>
          Your media, <span className={styles.gradientText}>beautifully saved.</span>
        </h1>

        <p className={styles.subtitle}>
          Fast, private, and high-fidelity downloads from Instagram, YouTube, TikTok, X, and 100+ sites. No watermarks, no ads, always crystal clear.
        </p>

        <div className={styles.heroMetrics}>
          <div className={styles.heroMetricItem}>
            <span className={styles.heroMetricDot} />
            <span>4K 60FPS Support</span>
          </div>
          <div className={styles.heroMetricItem}>
            <span className={styles.heroMetricDot} style={{ background: '#06b6d4' }} />
            <span>Lossless 320kbps Audio</span>
          </div>
          <div className={styles.heroMetricItem}>
            <span className={styles.heroMetricDot} style={{ background: '#6366f1' }} />
            <span>Private Cloud Vault</span>
          </div>
          <div className={styles.heroMetricItem}>
            <span className={styles.heroMetricDot} style={{ background: '#10b981' }} />
            <span>100% Ad-Free</span>
          </div>
        </div>
      </div>

      {sponsorHtml && !isAdmin && (
        <div style={{ width: '100%', maxWidth: '800px', marginBottom: '2rem', display: 'flex', justifyContent: 'center' }} dangerouslySetInnerHTML={{ __html: sponsorHtml }} />
      )}

      {/* Access Keys Gate (if locked) */}
      {accessKeysRequired && !isAdmin && !isLoggedIn && !isUnlocked ? (
        <div className="glass-panel" style={{ width: '100%', maxWidth: '500px', padding: '3rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', textAlign: 'center', background: '#fff', borderRadius: '24px', border: '1px solid #e2e8f0', boxShadow: '0 20px 40px rgba(15,23,42,0.06)' }}>
          <ShieldAlert size={48} color="#10b981" style={{ margin: '0 auto' }} />
          <h2 style={{ margin: 0, fontSize: '1.5rem', color: '#0f172a' }}>Private Space</h2>
          <p style={{ color: '#64748b', margin: 0 }}>This downloader is currently locked. Enter an access key to continue.</p>
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
            <input
              type="password"
              placeholder="Enter Access Key"
              value={accessKey}
              onChange={e => setAccessKey(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleUnlock()}
              style={{ flex: 1, padding: '0.9rem 1.2rem', borderRadius: '14px', border: '1.5px solid #e2e8f0', background: '#f8fafc', fontSize: '1rem' }}
            />
            <button
              onClick={handleUnlock}
              style={{ padding: '0 1.5rem', background: '#10b981', color: 'white', border: 'none', borderRadius: '14px', fontWeight: 600, cursor: 'pointer' }}
            >
              Unlock
            </button>
          </div>
          <div style={{ marginTop: '0.5rem', paddingTop: '1.25rem', borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>Already claimed a space?</p>
            <Link href="/private" style={{ color: '#059669', fontWeight: 600, textDecoration: 'none' }}>Log In to Private Portal</Link>
          </div>
        </div>
      ) : (
        /* The Downloader Card */
        <div className={`glass-panel ${styles.downloader}`}>
          <div className={styles.downloaderTopBorder} />

          <div className={styles.formHeading}>
            <div>
              <h2>Start with a URL</h2>
              <p>Paste a link from your favorite platform to begin</p>
            </div>
          </div>

          {/* URL Input List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            {urls.map((url, i) => (
              <div key={i} className={styles.urlInputRow}>
                {/* Dynamic Platform Icon / Paste Trigger */}
                <div
                  className={styles.urlPlatformWrapper}
                  onClick={async () => {
                    if (!url && typeof navigator !== 'undefined' && navigator.clipboard) {
                      try {
                        const text = await navigator.clipboard.readText();
                        if (text) updateUrl(i, text);
                      } catch (_) {}
                    }
                  }}
                  style={{
                    cursor: !url ? 'pointer' : 'default',
                    transform: url ? 'scale(1.05)' : 'scale(1)',
                  }}
                  title={!url ? 'Click to paste link' : 'Platform detected'}
                >
                  <PlatformIcon url={url} />
                </div>

                <input
                  type="text"
                  placeholder="Paste link from Instagram, YouTube, TikTok, X, etc..."
                  value={url}
                  onChange={(e) => updateUrl(i, e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleDownload('video')}
                  autoFocus={i === urls.length - 1 && urls.length > 1}
                  className={styles.urlInput}
                />

                {/* Right Actions: Paste button or Clear button */}
                <div className={styles.urlActions}>
                  {url ? (
                    <>
                      <button
                        type="button"
                        onClick={() => updateUrl(i, '')}
                        title="Clear input"
                        className={styles.clearBtn}
                      >
                        <X size={15} />
                      </button>

                      {urls.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            const newUrls = [...urls];
                            newUrls.splice(i, 1);
                            setUrls(newUrls);
                          }}
                          className={styles.removeRowBtn}
                          title="Remove link"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        if (typeof navigator !== 'undefined' && navigator.clipboard) {
                          try {
                            const text = await navigator.clipboard.readText();
                            if (text) updateUrl(i, text);
                          } catch (_) {}
                        }
                      }}
                      title="Paste from clipboard"
                      className={styles.pasteBtn}
                    >
                      <Clipboard size={13} />
                      <span>Paste</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* Add another URL button */}
          <button className={styles.addUrlBtn} onClick={() => setUrls([...urls, ''])}>
            <span style={{ fontSize: '1.25rem', lineHeight: 1 }}>+</span>
            <span>Add another URL</span>
          </button>

          {hasStory && (
            <div style={{ display: 'grid', gap: '0.5rem' }}>
              {singleStory && (
                <button type="button" className="btn btn-success" disabled={loading !== null}
                  onClick={() => handleDownload('image')}>
                  {loading === 'image' ? <Loader2 size={18} className="spinner" /> : <ImageIcon size={18} />}
                  {useStorySession ? 'Download Story photo with saved session' : 'Download public Story photo'}
                </button>
              )}
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem' }}>
                <input type="checkbox" checked={useStorySession} disabled={loading !== null}
                  onChange={e => setUseStorySession(e.target.checked)} />
                Use the saved Instagram session for Story images
              </label>
              <small style={{ color: 'var(--text-muted)' }}>
                {useStorySession
                  ? 'If Instagram requires sign-in, the server will use the session in Cookie Manager.'
                  : 'Story photos use no Instagram cookies. If needed, the server checks the username on StoryNavigation for the matching photo.'}
              </small>
            </div>
          )}

          {/* Metadata Preview Box */}
          {Object.keys(metadata).length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {Object.entries(metadata).map(([idx, meta]) => (
                <div key={idx} className={styles.metadataCard}>
                  {meta.error ? (
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', color: '#ef4444', gap: '1rem', minWidth: 0 }}>
                      <CloudOff size={28} />
                      <div>
                        <h4 style={{ margin: '0 0 0.2rem 0', fontSize: '0.98rem', fontWeight: 600 }}>Could not load video details</h4>
                        <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>{meta.error}</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      {meta.thumbnail ? (
                        <img src={meta.thumbnail} alt="Preview" className={styles.metadataThumb} />
                      ) : (
                        <div className={styles.metadataThumbPlaceholder} />
                      )}
                      <div className={styles.metadataInfo}>
                        <h4 className={styles.metadataTitle}>{meta.title || 'Unknown Media'}</h4>
                        {meta.isPhoto ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: '#059669', fontWeight: 600 }}>
                            <span>📸 Photo Carousel</span>
                            {meta.photoCount ? <span style={{ background: 'rgba(16, 185, 129, 0.12)', padding: '2px 8px', borderRadius: '10px', fontSize: '0.75rem' }}>{meta.photoCount} Photos</span> : null}
                          </div>
                        ) : meta.duration ? (
                          <p className={styles.metadataMeta}>
                            Duration: {Math.floor(Number(meta.duration) / 60)}:{String(Number(meta.duration) % 60).padStart(2, '0')}
                          </p>
                        ) : null}
                      </div>
                    </>
                  )}
                </div>
              ))}
              {availableQualities.length > 0 && (
                <p style={{ margin: '0.2rem 0 0', color: '#64748b', fontSize: '0.86rem', textAlign: 'center' }}>
                  Maximum available resolution: <strong style={{ color: '#0f172a' }}>{availableQualities[0] >= 2160 ? '4K Ultra HD' : availableQualities[0] >= 1440 ? '2K Quad HD' : availableQualities[0] + 'p Full HD'}</strong>
                </p>
              )}
            </div>
          )}

          {/* Private Download Toggle for Logged-In Users and Admins */}
          {(isAdmin || isLoggedIn) && (
            <div
              onClick={() => setIsPrivate(!isPrivate)}
              className={styles.adminPrivateToggle}
              style={{
                background: isPrivate ? 'rgba(16, 185, 129, 0.08)' : '#f8fafc',
                border: isPrivate ? '1.5px solid #10b981' : '1px solid #e2e8f0',
                cursor: 'pointer',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  background: isPrivate ? '#10b981' : 'rgba(16, 185, 129, 0.12)',
                  color: isPrivate ? '#ffffff' : '#10b981',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}>
                  <Lock size={17} />
                </div>
                <div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 600, color: '#0f172a' }}>
                    Download Privately <span style={{ fontSize: '0.7rem', background: '#10b981', color: 'white', padding: '2px 6px', borderRadius: '6px', marginLeft: '4px', verticalAlign: 'middle' }}>VAULT</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                    {isPrivate ? 'Only you and administrators can open this download' : 'Anyone with the link can stream or download'}
                  </div>
                </div>
              </div>

              <input
                type="checkbox"
                checked={isPrivate}
                onChange={e => setIsPrivate(e.target.checked)}
                onClick={e => e.stopPropagation()}
                style={{ cursor: 'pointer', width: '20px', height: '20px', accentColor: '#10b981' }}
              />
            </div>
          )}

          {/* Action buttons (Quality, Video, Audio, Image) */}
          <div className="download-buttons">
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
              disabled={fetchingQualities || availableQualities.length === 0}
              className="select-premium"
            >
              {fetchingQualities ? (
                <option value="best">Detecting...</option>
              ) : availableQualities.length > 0 ? (
                <>
                  <option value="best">Best Quality</option>
                  {availableQualities.map(h => (
                    <option key={h} value={h}>
                      {h >= 2160 ? `4K (${h}p)` : h >= 1440 ? `2K (${h}p)` : `${h}p`}
                    </option>
                  ))}
                </>
              ) : (
                <option value="best">Best Quality</option>
              )}
            </select>

            <button
              onClick={() => handleDownload('video')}
              disabled={loading !== null || urls.every(u => !u.trim())}
              className="btn btn-primary"
              style={{ flex: 2 }}
            >
              {loading === 'video' ? <Loader2 size={18} className="spinner" /> : <Download size={18} />}
              <span>{urls.filter(u => u.trim()).length > 1 ? `Download Video (${urls.filter(u => u.trim()).length})` : 'Download Video'}</span>
            </button>

            <button
              onClick={() => handleDownload('audio')}
              disabled={loading !== null || urls.every(u => !u.trim())}
              className="btn btn-accent"
              style={{ flex: 1 }}
            >
              {loading === 'audio' ? <Loader2 size={18} className="spinner" /> : <Music size={18} />}
              <span>Audio</span>
            </button>

            {!singleStory && (
              <button
                onClick={() => handleDownload('image')}
                disabled={loading !== null || urls.every(u => !u.trim())}
                className="btn btn-success"
                style={{ flex: 1 }}
              >
                {loading === 'image' ? <Loader2 size={18} className="spinner" /> : <ImageIcon size={18} />}
                <span>Image</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Supported Platforms Strip */}
      <section className={styles.platformsSection}>
        <div className={styles.platformsTitle}>Supported Platforms & Formats</div>
        <div className={styles.platformsGrid}>
          {PLATFORMS.map(p => (
            <div key={p.name} className={styles.platformPill}>
              <span style={{ width: 8, height: 8, borderRadius: '50%', background: p.color, flexShrink: 0 }} />
              <span>{p.name}</span>
              <span style={{ color: '#94a3b8', fontSize: '0.78rem', fontWeight: 500 }}>• {p.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* 3-Step Walkthrough */}
      <section className={styles.stepsSection}>
        <div className={styles.sectionHeading}>
          <h2>How It Works</h2>
          <p>Preserve your favorite digital media in three seamless steps</p>
        </div>

        <div className={styles.stepsGrid}>
          <div className={styles.stepCard}>
            <div className={styles.stepNumber}>01</div>
            <h3>Paste Any Media URL</h3>
            <p>Copy any video, music, or photo link from Instagram, YouTube, TikTok, or X and drop it into the bar above.</p>
          </div>

          <div className={styles.stepCard}>
            <div className={styles.stepNumber}>02</div>
            <h3>Choose Quality & Format</h3>
            <p>Select crystal clear 4K or 1080p video, extract high-bitrate 320kbps MP3 audio, or save original image stills.</p>
          </div>

          <div className={styles.stepCard}>
            <div className={styles.stepNumber}>03</div>
            <h3>Stream or Archive</h3>
            <p>Download directly to your device or manage everything in your private library with instant web streaming.</p>
          </div>
        </div>
      </section>

      {/* Feature Highlights Grid */}
      <section className={styles.featuresSection}>
        <div className={styles.sectionHeading} style={{ textAlign: 'center' }}>
          <h2>Built for Quality & Speed</h2>
          <p>Engineered without compromises for creators, archivers, and audiophiles</p>
        </div>

        <div className={styles.featuresGrid}>
          <div className={styles.featureCard}>
            <div className={styles.featureIconWrapper} style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
              <Zap size={24} />
            </div>
            <h3>Multi-Threaded Lightning Engine</h3>
            <p>Streamlined concurrent downloading with direct extraction guarantees rapid delivery without artificial speed throttles.</p>
          </div>

          <div className={styles.featureCard}>
            <div className={styles.featureIconWrapper} style={{ background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1' }}>
              <Lock size={24} />
            </div>
            <h3>Zero Ads & Private by Design</h3>
            <p>Clean interface without deceptive popups, malware, or analytics tracking. Your activity stays entirely private.</p>
          </div>

          <div className={styles.featureCard}>
            <div className={styles.featureIconWrapper} style={{ background: 'rgba(6, 182, 212, 0.1)', color: '#0891b2' }}>
              <Music size={24} />
            </div>
            <h3>Pristine Audio & ID3 Tags</h3>
            <p>Extract soundtracks, podcasts, and music clips directly into lossless audio containers with embedded metadata.</p>
          </div>

          <div className={styles.featureCard}>
            <div className={styles.featureIconWrapper} style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
              <Play size={24} />
            </div>
            <h3>Built-In Cloud Streaming</h3>
            <p>Browse your library with seamless HTTP 206 video seeking, responsive mobile layouts, and instant previews.</p>
          </div>
        </div>
      </section>

      {/* FAQ Accordion */}
      <section className={styles.faqSection}>
        <div className={styles.sectionHeading} style={{ textAlign: 'center' }}>
          <h2>Frequently Asked Questions</h2>
          <p>Everything you need to know about using MediaLoad</p>
        </div>

        <div className={styles.faqList}>
          {FAQS.map((faq, index) => {
            const isOpen = openFaq === index;
            return (
              <div key={index} className={styles.faqItem}>
                <button
                  className={styles.faqQuestion}
                  onClick={() => setOpenFaq(isOpen ? null : index)}
                  aria-expanded={isOpen}
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    size={18}
                    style={{
                      transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.25s ease',
                      color: isOpen ? '#10b981' : '#64748b',
                      flexShrink: 0
                    }}
                  />
                </button>
                {isOpen && (
                  <div className={styles.faqAnswer}>
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
