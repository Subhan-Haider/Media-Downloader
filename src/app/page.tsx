'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Download, Music, Loader2, ShieldCheck, CloudOff, Image as ImageIcon, Link2, X, Sparkles } from 'lucide-react';
import Link from 'next/link';
import styles from './page.module.css';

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
              <div key={i} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <Link2 className={styles.linkIcon} size={19} aria-hidden="true" />
                <input
                  type="text"
                  placeholder="https://youtube.com/..."
                  value={url}
                  onChange={(e) => updateUrl(i, e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleDownload('video')}
                  autoFocus={i === urls.length - 1}
                  className={`input-premium ${styles.urlInput}`}
                />
                {urls.length > 1 && (
                  <button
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
