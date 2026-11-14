'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Music, Loader2, ShieldCheck, CloudOff, Image as ImageIcon, Link2, X, Sparkles, Clipboard } from 'lucide-react';
import Link from 'next/link';
import styles from './page.module.css';

function PlatformIcon({ url }: { url: string }) {
  const u = url.toLowerCase().trim();
  if (u.includes('instagram.com') || u.includes('instagr.am')) {
    return (
      <span title="Instagram link detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ borderRadius: '6px' }}>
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
      <span title="YouTube link detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <rect x="2" y="4" width="20" height="16" rx="4.5" fill="#FF0000" />
          <polygon points="10,8 16,12 10,16" fill="white" />
        </svg>
      </span>
    );
  }

  if (u.includes('tiktok.com')) {
    return (
      <span title="TikTok link detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#000000" />
          <path d="M15.5 8c-.6-.4-1-.9-1.2-1.7h-1.8v7.5c0 1-.8 1.8-1.8 1.8s-1.8-.8-1.8-1.8.8-1.8 1.8-1.8c.2 0 .4 0 .6.1V9.9c-.2 0-.4-.1-.6-.1-2 0-3.6 1.6-3.6 3.6s1.6 3.6 3.6 3.6 3.6-1.6 3.6-3.6V9.4c.8.6 1.8.9 2.8.9V8.4c-.6 0-1.1-.1-1.5-.4z" fill="#00f2fe" />
          <path d="M15.3 7.8c-.6-.4-1-.9-1.2-1.7h-1.8v7.5c0 1-.8 1.8-1.8 1.8s-1.8-.8-1.8-1.8.8-1.8 1.8-1.8c.2 0 .4 0 .6.1V9.9c-.2 0-.4-.1-.6-.1-2 0-3.6 1.6-3.6 3.6s1.6 3.6 3.6 3.6 3.6-1.6 3.6-3.6V9.4c.8.6 1.8.9 2.8.9V8.4c-.6 0-1.1-.1-1.5-.4z" fill="#fe2c55" style={{ mixBlendMode: 'screen' }} />
          <path d="M15.4 7.9c-.6-.4-1-.9-1.2-1.7h-1.8v7.5c0 1-.8 1.8-1.8 1.8s-1.8-.8-1.8-1.8.8-1.8 1.8-1.8c.2 0 .4 0 .6.1V9.9c-.2 0-.4-.1-.6-.1-2 0-3.6 1.6-3.6 3.6s1.6 3.6 3.6 3.6 3.6-1.6 3.6-3.6V9.4c.8.6 1.8.9 2.8.9V8.4c-.6 0-1.1-.1-1.5-.4z" fill="#ffffff" />
        </svg>
      </span>
    );
  }

  if (u.includes('twitter.com') || u.includes('x.com')) {
    return (
      <span title="X / Twitter link detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#0f1419" />
          <path d="M14.5 6.5h2l-4.4 5.1 5.2 6.9h-4l-3.2-4.1-3.6 4.1H4.5l4.7-5.4L4.2 6.5h4.1l2.9 3.8 3.3-3.8zm-.7 10.7h1.1L8.1 7.6H6.9l6.9 9.6z" fill="white" />
        </svg>
      </span>
    );
  }

  if (u.includes('facebook.com') || u.includes('fb.watch')) {
    return (
      <span title="Facebook link detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <rect x="2" y="2" width="20" height="20" rx="5" fill="#1877F2" />
          <path d="M13.5 20v-7h2.3l.4-2.7h-2.7V8.6c0-.8.2-1.3 1.4-1.3h1.4V4.9c-.2 0-1.1-.1-2.1-.1-2.1 0-3.5 1.3-3.5 3.6v1.9H8.4v2.7h2.3v7h2.8z" fill="white" />
        </svg>
      </span>
    );
  }

  if (u.includes('pinterest.com') || u.includes('pin.it')) {
    return (
      <span title="Pinterest link detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" fill="#E60023" />
          <path d="M12 4.5c-4.1 0-7.5 3.4-7.5 7.5 0 3.2 2 5.9 4.8 6.9-.1-.6-.1-1.5 0-2.1.1-.6.9-3.7.9-3.7s-.2-.5-.2-1.2c0-1.1.7-2 1.5-2 .7 0 1 .5 1 1.2 0 .7-.5 1.8-.7 2.8-.2.9.5 1.6 1.4 1.6 1.7 0 3-1.8 3-4.4 0-2.3-1.6-3.9-4-3.9-2.7 0-4.3 2-4.3 4.1 0 .8.3 1.7.7 2.2.1.1.1.2 0 .4l-.3 1.1c0 .2-.2.2-.4.1-1.3-.6-2.1-2.5-2.1-4 0-3.3 2.4-6.3 6.9-6.3 3.6 0 6.5 2.6 6.5 6.1 0 3.6-2.3 6.5-5.4 6.5-1.1 0-2.1-.6-2.4-1.2l-.7 2.5c-.2.9-.9 2-1.3 2.7.9.3 1.9.4 3 .4 4.1 0 7.5-3.4 7.5-7.5s-3.4-7.5-7.5-7.5z" fill="white" />
        </svg>
      </span>
    );
  }

  if (u.includes('reddit.com')) {
    return (
      <span title="Reddit link detected" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
        <svg width="24" height="24" viewBox="0 0 24 24">
          <circle cx="12" cy="12" r="10" fill="#FF4500" />
          <path d="M17.5 12c0-.7-.6-1.3-1.3-1.3-.4 0-.7.2-.9.4-1-.7-2.3-1.1-3.8-1.2l.6-3 2.1.4c0 .6.5 1.1 1.1 1.1.6 0 1.1-.5 1.1-1.1s-.5-1.1-1.1-1.1c-.5 0-.9.3-1 .8l-2.4-.5c-.1 0-.3.1-.3.2l-.8 3.5c-1.5.1-2.9.5-3.9 1.2-.2-.2-.5-.4-.9-.4-.7 0-1.3.6-1.3 1.3 0 .5.3 1 .8 1.2 0 .2 0 .4 0 .7 0 2.3 2.5 4.1 5.6 4.1s5.6-1.8 5.6-4.1c0-.2 0-.4 0-.7.4-.2.8-.7.8-1.2zm-7.7.8c0-.4.3-.8.8-.8s.8.3.8.8-.3.8-.8.8-.8-.4-.8-.8zm4.4 2.8c-.8.8-2.3.8-2.4.8s-1.6 0-2.4-.8c-.1-.1-.1-.3 0-.4.1-.1.3-.1.4 0 .6.6 1.8.6 2 .6s1.4 0 2-.6c.1-.1.3-.1.4 0 .1.1.1.3 0 .4zm-.2-2c-.4 0-.8-.3-.8-.8s.3-.8.8-.8.8.3.8.8-.4.8-.8.8z" fill="white" />
        </svg>
      </span>
    );
  }

  return (
    <span title={url ? "Link ready" : "Paste link here"} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#458652' }}>
      <Link2 size={19} />
    </span>
  );
}

export default function Home() {
  const [urls, setUrls] = useState<string[]>(['']);
  const [quality, setQuality] = useState('best');
  const [availableQualities, setAvailableQualities] = useState<number[]>([]);
  const [metadata, setMetadata] = useState<Record<number, { title?: string, thumbnail?: string, duration?: string, error?: string, isPhoto?: boolean, photoCount?: number }>>({});
  const [fetchingQualities, setFetchingQualities] = useState(false);
  const [loading, setLoading] = useState<'video' | 'audio' | 'image' | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isPrivate, setIsPrivate] = useState(false);
  const [accessKeysRequired, setAccessKeysRequired] = useState(false);
  const [accessKey, setAccessKey] = useState('');
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [sponsorHtml, setSponsorHtml] = useState<string | null>(null);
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
        setAccessKeysRequired(!!settingsData?.accessKeysRequired);
        if (settingsData?.settings?.sponsorHtml && !authData?.isAdmin) {
          setSponsorHtml(settingsData.settings.sponsorHtml);
        }

        // If we have an access key saved in local storage, use it
        const savedKey = localStorage.getItem('accessKey');
        if (savedKey && settingsData?.accessKeysRequired && !authData?.isAdmin) {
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
        // Only update qualities from the first URL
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
            body: JSON.stringify({ url }),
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
        const res = await fetch('/api/queue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, type, quality, embedSubs: true, isPrivate, accessKey }),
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
      <div className={styles.heroGlow} aria-hidden="true" />
      <div className={styles.hero}>
        <h1 className={styles.title}>
          Your media, <span>beautifully saved.</span>
        </h1>
        <p className={styles.subtitle}>
          Bring videos, music, and moments together in one thoughtful library. Paste a link and you’re on your way.
        </p>
      </div>

      {sponsorHtml && !isAdmin && (
        <div style={{ width: '100%', maxWidth: '800px', marginBottom: '2rem', display: 'flex', justifyContent: 'center' }} dangerouslySetInnerHTML={{ __html: sponsorHtml }} />
      )}

      {accessKeysRequired && !isAdmin && !isUnlocked ? (
        <div className="glass-panel" style={{ width: '100%', maxWidth: '500px', padding: '3rem', display: 'flex', flexDirection: 'column', gap: '1.5rem', textAlign: 'center' }}>
          <ShieldCheck size={48} color="var(--primary)" style={{ margin: '0 auto' }} />
          <h2 style={{ margin: 0, fontSize: '1.5rem' }}>Private Server</h2>
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>This downloader is currently locked. Enter an access key to continue.</p>
          <div style={{ display: 'flex', gap: '1rem', marginTop: '1rem' }}>
            <input
              type="password"
              placeholder="Enter Access Key"
              value={accessKey}
              onChange={e => setAccessKey(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleUnlock()}
              style={{ flex: 1, padding: '1rem', borderRadius: '12px', border: '1px solid var(--border)', background: 'rgba(0,0,0,0.05)', fontSize: '1.1rem' }}
            />
            <button
              onClick={handleUnlock}
              style={{ padding: '0 1.5rem', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 600, cursor: 'pointer' }}
            >
              Unlock
            </button>
          </div>
          <div style={{ marginTop: '1rem', paddingTop: '1.5rem', borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.95rem', margin: 0 }}>Already claimed a space?</p>
            <Link href="/private" style={{ color: 'var(--primary)', fontWeight: 600, textDecoration: 'none' }}>Log In to Private Portal</Link>
          </div>
        </div>
      ) : (
        <div className={`glass-panel ${styles.downloader}`}>
          <div className={styles.formHeading}><div><h2>Start with a URL</h2><p>Paste a public link to get started</p></div><span className={styles.privacy}><ShieldCheck size={15} /> Private by design</span></div>


          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {urls.map((url, i) => (
              <div key={i} style={{ position: 'relative', display: 'flex', alignItems: 'center', width: '100%' }}>
                <div
                  style={{
                    position: 'absolute',
                    left: '1.25rem',
                    zIndex: 10,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    pointerEvents: !url ? 'auto' : 'none',
                    cursor: !url ? 'pointer' : 'default',
                    transition: 'transform 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                  }}
                  onClick={async () => {
                    if (!url && typeof navigator !== 'undefined' && navigator.clipboard) {
                      try {
                        const text = await navigator.clipboard.readText();
                        if (text) updateUrl(i, text);
                      } catch (_) {}
                    }
                  }}
                >
                  <PlatformIcon url={url} />
                </div>

                <input
                  type="text"
                  placeholder="Paste link from Instagram, YouTube, TikTok, X, etc..."
                  value={url}
                  onChange={(e) => updateUrl(i, e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleDownload('video')}
                  autoFocus={i === urls.length - 1}
                  className={`input-premium ${styles.urlInput}`}
                  style={{
                    paddingLeft: '3.6rem',
                    paddingRight: url ? '5.5rem' : '4.8rem',
                    width: '100%',
                  }}
                />

                {url ? (
                  <div style={{ position: 'absolute', right: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.35rem', zIndex: 10 }}>
                    <button
                      type="button"
                      onClick={() => updateUrl(i, '')}
                      title="Clear input"
                      style={{
                        display: 'flex', alignItems: 'center', justifyContent: 'center',
                        width: '28px', height: '28px', borderRadius: '50%',
                        border: '1px solid var(--border)', background: 'var(--card-bg)',
                        color: 'var(--text-muted)', cursor: 'pointer', transition: 'all 0.15s',
                      }}
                      onMouseEnter={e => { e.currentTarget.style.color = 'var(--foreground)'; e.currentTarget.style.background = 'var(--hover)'; }}
                      onMouseLeave={e => { e.currentTarget.style.color = 'var(--text-muted)'; e.currentTarget.style.background = 'var(--card-bg)'; }}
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
                        className={styles.removeUrl}
                        aria-label={`Remove link ${i + 1}`}
                        title="Remove link"
                      >
                        <X size={17} />
                      </button>
                    )}
                  </div>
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
                    style={{
                      position: 'absolute', right: '0.85rem', zIndex: 10,
                      display: 'flex', alignItems: 'center', gap: '5px',
                      padding: '0.35rem 0.75rem', borderRadius: '8px',
                      border: '1px solid var(--border)', background: 'rgba(255, 255, 255, 0.7)',
                      color: 'var(--foreground)', fontSize: '0.82rem', fontWeight: 600,
                      cursor: 'pointer', transition: 'all 0.15s',
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'var(--hover)'; }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'rgba(255, 255, 255, 0.7)'; }}
                  >
                    <Clipboard size={13} />
                    <span>Paste</span>
                  </button>
                )}
              </div>
            ))}
          </div>

          <button className={styles.addUrl} onClick={() => setUrls([...urls, ''])}>
            <span style={{ fontSize: '1.4rem', lineHeight: 1 }}>+</span> Add another URL
          </button>

          {Object.keys(metadata).length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '0.5rem' }}>
              {Object.entries(metadata).map(([idx, meta]) => (
                <div key={idx} style={{
                  display: 'flex', gap: '1.5rem', background: 'rgba(255, 255, 255, 0.8)', padding: '1.25rem',
                  borderRadius: '20px', border: '1px solid rgba(0,0,0,0.04)', textAlign: 'left',
                  boxShadow: 'var(--shadow-sm)', backdropFilter: 'blur(10px)'
                }}>
                  {meta.error ? (
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', color: '#ef4444', gap: '1rem', minWidth: 0 }}>
                      <CloudOff size={32} />
                      <div>
                        <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1.05rem', fontWeight: 600 }}>Failed to load video info</h3>
                        <p style={{ margin: 0, fontSize: '0.9rem', opacity: 0.9 }}>{meta.error}</p>
                      </div>
                    </div>
                  ) : (
                    <>
                      {meta.thumbnail ? (
                        <img src={meta.thumbnail} alt="thumb" style={{ width: '140px', height: '79px', objectFit: 'cover', borderRadius: '12px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)', flexShrink: 0 }} />
                      ) : (
                        <div style={{ width: '140px', height: '79px', background: 'rgba(0,0,0,0.05)', borderRadius: '12px', flexShrink: 0 }} />
                      )}
                      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', minWidth: 0 }}>
                        <h3 style={{ margin: '0 0 0.4rem 0', fontSize: '1.05rem', lineHeight: 1.3, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{meta.title || 'Unknown Video'}</h3>
                        {meta.isPhoto ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: '#10b981', fontWeight: 600 }}>
                            <span>📸 Photo Slideshow</span>
                            {meta.photoCount ? <span style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '2px 8px', borderRadius: '10px', fontSize: '0.75rem' }}>{meta.photoCount} Photos</span> : null}
                          </div>
                        ) : meta.duration ? (
                          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem', fontWeight: 500 }}>
                            Duration: {Math.floor(Number(meta.duration) / 60)}:{String(Number(meta.duration) % 60).padStart(2, '0')}
                          </p>
                        ) : null}
                      </div>
                    </>
                  )}
                </div>
              ))}
              {availableQualities.length > 0 && (
                <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.9rem', textAlign: 'center' }}>
                  Highest available quality is <strong>{availableQualities[0] >= 2160 ? '4K' : availableQualities[0] >= 1440 ? '2K' : availableQualities[0] + 'p'}</strong>.
                </p>
              )}
            </div>
          )}

          {isAdmin && (
            <div
              onClick={() => setIsPrivate(!isPrivate)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: isPrivate ? 'rgba(99, 102, 241, 0.12)' : 'rgba(99, 102, 241, 0.05)',
                padding: '0.9rem 1.25rem',
                borderRadius: '16px',
                border: isPrivate ? '1.5px solid #6366f1' : '1px solid rgba(99, 102, 241, 0.2)',
                color: 'var(--foreground)',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                userSelect: 'none'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '10px',
                  background: isPrivate ? '#6366f1' : 'rgba(99, 102, 241, 0.15)',
                  color: isPrivate ? '#ffffff' : '#6366f1',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  transition: 'all 0.2s'
                }}>
                  <ShieldCheck size={18} />
                </div>
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--foreground)' }}>
                    Download Privately <span style={{ fontSize: '0.75rem', background: '#6366f1', color: 'white', padding: '2px 6px', borderRadius: '6px', marginLeft: '4px', verticalAlign: 'middle' }}>ADMIN ONLY</span>
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                    Hide this media from the public library (only administrators can view and stream it)
                  </div>
                </div>
              </div>

              <input
                type="checkbox"
                id="privateToggle"
                checked={isPrivate}
                onChange={e => setIsPrivate(e.target.checked)}
                onClick={e => e.stopPropagation()}
                style={{ cursor: 'pointer', width: '20px', height: '20px', accentColor: '#6366f1' }}
              />
            </div>
          )}

          <div className="download-buttons">
            {/* Quality selector */}
            <select
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
              disabled={fetchingQualities || availableQualities.length === 0}
              className="select-premium"
            >
              {fetchingQualities ? (
                <option value="best">Loading...</option>
              ) : availableQualities.length > 0 ? (
                <>
                  <option value="best" style={{ background: '#ffffff' }}>Best Quality</option>
                  {availableQualities.map(h => (
                    <option key={h} value={h} style={{ background: '#ffffff' }}>
                      {h >= 2160 ? `4K (${h}p)` : h >= 1440 ? `2K (${h}p)` : `${h}p`}
                    </option>
                  ))}
                </>
              ) : (
                <option value="best" style={{ background: '#ffffff' }}>Best Quality</option>
              )}
            </select>

            {/* Download Video */}
            <button
              onClick={() => handleDownload('video')}
              disabled={loading !== null || urls.every(u => !u.trim())}
              className="btn btn-primary"
              style={{ flex: 2 }}
            >
              {loading === 'video' ? <Loader2 size={18} className="spinner" /> : <Download size={18} />}
              {urls.filter(u => u.trim()).length > 1 ? `Download (${urls.filter(u => u.trim()).length})` : 'Download Video'}
            </button>

            {/* Audio */}
            <button
              onClick={() => handleDownload('audio')}
              disabled={loading !== null || urls.every(u => !u.trim())}
              className="btn btn-accent"
              style={{ flex: 1 }}
            >
              {loading === 'audio' ? <Loader2 size={18} className="spinner" /> : <Music size={18} />}
              Audio
            </button>

            {/* Image */}
            <button
              onClick={() => handleDownload('image')}
              disabled={loading !== null || urls.every(u => !u.trim())}
              className="btn btn-success"
              style={{ flex: 1 }}
            >
              {loading === 'image' ? <Loader2 size={18} className="spinner" /> : <ImageIcon size={18} />}
              Image
            </button>
          </div>

        </div>
      )}

      <section className={styles.featureStrip} aria-labelledby="features-title">
        <div className={styles.featureIntro}>
          <h2 id="features-title">From link to library, without the clutter.</h2>
        </div>
        <div className={styles.featureItems}>
          <article className={styles.featureItem}>
            <span className={styles.featureNumber}>01</span>
            <div><h3>Choose your format</h3><p>Save video, audio, or images in one place.</p></div>
          </article>
          <article className={styles.featureItem}>
            <span className={styles.featureNumber}>02</span>
            <div><h3>Set your quality</h3><p>Pick the option that works for you.</p></div>
          </article>
          <article className={styles.featureItem}>
            <span className={styles.featureNumber}>03</span>
            <div><h3>Find it in your library</h3><p>Come back to your saved media anytime.</p></div>
          </article>
        </div>
      </section>

    </div>
  );
}
