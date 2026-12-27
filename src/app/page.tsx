'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Check, ChevronDown, SlidersHorizontal, Download, Music, Loader2, Link2, Plus, Clipboard, Film, LockKeyhole, ShieldCheck, CloudOff, Image as ImageIcon } from 'lucide-react';
import Link from 'next/link';
import styles from './page.module.css';

type Format = 'video' | 'audio' | 'image';

function linkFormat(value: string): Format | undefined {
  if (!URL.canParse(value)) return;
  const { hostname, pathname } = new URL(value);
  if (/\.(jpe?g|png|webp|gif|avif)$/i.test(pathname) || ['preview.redd.it', 'i.redd.it'].includes(hostname)) return 'image';
  if (/\.(mp3|m4a|aac|wav|flac|oga|ogg|opus)$/i.test(pathname) || /(^|\.)soundcloud\.com$/.test(hostname)) return 'audio';
  if (/\.(mp4|mkv|mov|m3u8|avi|webm)$/i.test(pathname)) return 'video';
  if (/(^|\.)instagram\.com$/.test(hostname) && /^\/reels?\//.test(pathname)) return 'video';
  if (/(^|\.)tiktok\.com$/.test(hostname) && pathname.includes('/photo/')) return 'image';
}

function qualityLabel(value: string) {
  if (value === 'best') return 'Best quality';
  return value === '2160' ? '4K (2160p)' : value === '1440' ? '2K (1440p)' : value + 'p';
}

export default function Home() {
  const [manualFormat, setFormat] = useState<Format>();
  const [formError, setFormError] = useState('');
  const [urls, setUrls] = useState<string[]>(['']);
  const [quality, setQuality] = useState('best');
  const [availableQualities, setAvailableQualities] = useState<number[]>([]);
  const [metadata, setMetadata] = useState<Record<number, { mediaType?: Format, title?: string, thumbnail?: string, duration?: string, error?: string, isPhoto?: boolean, photoCount?: number }>>({});
  const links = urls.map((value, index) => {
    const url = value.trim();
    const detected = metadata[index]?.mediaType ?? linkFormat(url);
    const type: Format = manualFormat ?? detected ?? 'video';
    return { url, type,
      pending: !manualFormat && !detected && !metadata[index] && /^https?:\/\//i.test(url) && URL.canParse(url) };
  }).filter(link => link.url);
  const format = links[0]?.type ?? manualFormat ?? 'video';
  const detecting = links.some(link => link.pending);
  const [fetchingQualities, setFetchingQualities] = useState(false);
  const [queued, setQueued] = useState(false);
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
        const authRes = await fetch('/api/auth/me', { cache: 'no-store' });
        const authData = await authRes.json();
        const settingsData = authData;
        
        setIsAdmin(!!authData.isAdmin);
        setAccessKeysRequired(!!settingsData.accessKeysRequired);
        if (settingsData.settings?.sponsorHtml && !authData.isAdmin) {
          setSponsorHtml(settingsData.settings.sponsorHtml);
        }
        
        // If we have an access key saved in local storage, use it
        const savedKey = localStorage.getItem('accessKey');
        if (savedKey && settingsData.accessKeysRequired && !authData.isAdmin) {
          router.push('/' + encodeURIComponent(savedKey));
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
    let cancelled = false;
    setFetchingQualities(false);
    const timers: NodeJS.Timeout[] = [];
    const controller = new AbortController();
    urls.forEach((value, i) => {
      const url = value.trim();
      if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) {
        setMetadata(prev => { const next = { ...prev }; delete next[i]; return next; });
        // Only update qualities from the first URL
        if (i === 0) { setAvailableQualities([]); setQuality('best'); }
        return;
      }
      if (linkFormat(url) === 'image' && !url.includes('tiktok.com')) return;
      const timer = setTimeout(async () => {
        if (i === 0) {
          setFetchingQualities(true);

        }
        try {
          const res = await fetch('/api/metadata', {
            signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]),
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url }),
          });
          
          let data;
          const text = await res.text();
          if (cancelled) return;
          try {
            data = JSON.parse(text);
          } catch (err) {
            console.error("Failed to parse metadata JSON:", text.substring(0, 200));
            throw new Error("Invalid response from server");
          }

          if (!res.ok) {
            throw new Error(data.error || 'Failed to fetch metadata');
          }

          if (!data.title && !data.thumbnail && !data.isPhoto && !data.mediaType) {
            throw new Error('No metadata found for this URL');
          }

          const mediaType: Format = data.isPhoto ? 'image' : linkFormat(url) ??
            (data.mediaType === 'audio' ? 'audio' : 'video');
          setMetadata(prev => ({ ...prev, [i]: { mediaType, title: data.title, thumbnail: data.thumbnail,
            duration: data.duration, isPhoto: data.isPhoto, photoCount: data.photoCount } }));

          if (i === 0 && data.qualities && data.qualities.length > 0) {
            setAvailableQualities(data.qualities);
            setQuality('best');
          }
        } catch (e: any) {
          if (cancelled) return;
          console.error("Metadata fetch error:", e);
          setMetadata(prev => ({ ...prev, [i]: { error: e.message || 'Error loading metadata' } }));
          if (i === 0) setAvailableQualities([]);
        } finally {
          if (!cancelled && i === 0) setFetchingQualities(false);
        }
      }, 350);
      timers.push(timer);
    });
    return () => { cancelled = true; controller.abort(); timers.forEach(t => clearTimeout(t)); };
  }, [urls]);

  const handleDownload = async () => {
    if (loading || queued || detecting) return;
    const validUrls = urls.map(url => url.trim()).filter(Boolean);
    if (!validUrls.length || validUrls.some(url => !URL.canParse(url) || !/^https?:\/\//i.test(url))) {
      setFormError('Enter a complete link beginning with https:// or http:// in each filled field.');
      return;
    }
    setFormError('');
    
    setLoading(format);
    try {
      for (const { url, type } of links) {
        const res = await fetch('/api/queue', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, type, quality, embedSubs: true, isPrivate, accessKey }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (data.error === 'Invalid access key' || data.error === 'Access key limit reached') {
            setIsUnlocked(false);
            localStorage.removeItem('accessKey');
          }
          throw new Error(data.error || 'Failed to queue');
        }
      }
      setQueued(true);
      router.push('/queue');
    } catch (e: any) {
      setFormError(e.message || 'Could not queue your download. Try again.');
    } finally {
      setLoading(null);
    }
  };

  const updateUrl = (index: number, value: string) => {
    setFormError('');
    if (index === 0 && (!value.trim() || (URL.canParse(urls[0]) && !value.startsWith(urls[0])))) {
      setFormat(undefined);
    }
    setMetadata(prev => { const next = { ...prev }; delete next[index]; return next; });
    if (index === 0) { setAvailableQualities([]); setQuality('best'); }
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
      const data = await res.json();
      if ((res.ok && data.valid) || (res.status === 403 && data.claimed)) {
        localStorage.setItem('accessKey', accessKey);
        router.push('/' + encodeURIComponent(accessKey));
      } else {
        alert(data.error || 'Invalid key');
      }
    } catch (e) {
      alert('Failed to validate key');
    }
  };

  return (
    <div className={styles.home}>
      <section className={styles.hero}>
        <header>
          <h1>Media <span>downloader</span></h1>
          <p>Paste a link to save a video, audio track or image.</p>
        </header>

      {sponsorHtml && !isAdmin && (
        <div style={{ width: '100%', maxWidth: '800px', marginBottom: '2rem', display: 'flex', justifyContent: 'center' }} dangerouslySetInnerHTML={{ __html: sponsorHtml }} />
      )}

      {accessKeysRequired && !isAdmin && !isUnlocked ? (
        <div className={styles.lock}>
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
        <div className={styles.panel}>
          <div className={styles.row}>
            <div role="group" aria-label="Download format" className={styles.formats}>
              {([['video', Film], ['audio', Music], ['image', ImageIcon]] as const).map(([type, Icon]) => (
                <button key={type} aria-pressed={format === type} disabled={!!loading} onClick={() => setFormat(type)}>
                  <Icon size={17} />{type[0].toUpperCase() + type.slice(1)}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => setUrls([...urls, ''])}>
              <Plus size={16} /> Add link
            </button>
          </div>
          <div className={styles.links}>
          {urls.map((url, i) => (
            <div key={i} style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Link2 size={20} aria-hidden="true" />
              <input
                id={`url-${i}`}
                aria-label={`Media URL ${i + 1}`}
                inputMode="url"
                type="text"
                placeholder="Paste a link here"
                value={url}
                onChange={(e) => updateUrl(i, e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleDownload()}
                autoFocus={i > 0 && i === urls.length - 1}
                className={styles.input}
              />
              {urls.length === 1 && !url && (
                <button className={styles.paste} onClick={async () => {
                  try {
                    const text = await navigator.clipboard.readText();
                    if (text.trim()) updateUrl(i, text.trim());
                    else setFormError('Copy a link first, then choose Paste.');
                  } catch {
                    document.getElementById('url-0')?.focus();
                    setFormError('Clipboard unavailable. Paste the link directly into the field.');
                  }
                }}><Clipboard size={16} />Paste</button>
              )}
              {urls.length > 1 && (
                <button 
                  onClick={() => {
                    const newUrls = [...urls];
                    newUrls.splice(i, 1);
                    setMetadata({});
                    setFormError('');
                    if (i === 0) { setFormat(undefined); setAvailableQualities([]); setQuality('best'); }
                    setUrls(newUrls);
                  }}
                  style={{ position: 'absolute', right: '1.2rem', background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.2)', width: '36px', height: '36px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', transition: 'all 0.2s', backdropFilter: 'blur(5px)' }}
                  onMouseEnter={e => { e.currentTarget.style.background = '#ef4444'; e.currentTarget.style.color = 'white'; e.currentTarget.style.transform = 'scale(1.1)'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'rgba(239, 68, 68, 0.15)'; e.currentTarget.style.color = '#ef4444'; e.currentTarget.style.transform = 'scale(1)'; }}
                  title="Remove URL"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
                </button>
              )}
            </div>
          ))}
        </div>

        {formError && <p role="alert" className={styles.error}>{formError}</p>}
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
                      <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1.05rem', fontWeight: 600 }}>Couldn’t load media details</h3>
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
                      <h3 style={{ margin: '0 0 0.4rem 0', fontSize: '1.05rem', lineHeight: 1.3, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{meta.title || 'Media preview'}</h3>
                      {meta.isPhoto ? (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.85rem', color: '#10b981', fontWeight: 600 }}>
                          <span>{meta.photoCount && meta.photoCount > 1 ? 'Photo slideshow' : 'Image'}</span>
                          {meta.photoCount && meta.photoCount > 1 ? <span style={{ background: 'rgba(16, 185, 129, 0.1)', padding: '2px 8px', borderRadius: '10px', fontSize: '0.75rem' }}>{meta.photoCount} Photos</span> : null}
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
          <button
            id="privateToggle"
            className={styles.privacy}
            type="button"
            role="switch"
            aria-checked={isPrivate}
            aria-labelledby="privacy-title"
            aria-describedby="privacy-description"
            disabled={!!loading || queued}
            onClick={() => setIsPrivate(current => !current)}
          >
            <span className={styles.lockIcon} aria-hidden="true"><LockKeyhole size={18} /></span>
            <span className={styles.privacyText}>
              <strong id="privacy-title">Private download</strong>
              <span id="privacy-description">Only admins can view this media.</span>
            </span>
            <span className={styles.switchTrack} aria-hidden="true" />
          </button>
        )}

        <div className={styles.actions}>
          {format === 'video' && (
            <div className={styles.quality}>
              <button type="button" popoverTarget="quality-menu" aria-label={`Video quality: ${qualityLabel(quality)}`} disabled={fetchingQualities || !!loading}>
                {fetchingQualities ? <Loader2 size={18} className="spinner" /> : <SlidersHorizontal size={18} />}
                {fetchingQualities ? 'Checking…' : qualityLabel(quality)}
                <ChevronDown size={17} />
              </button>
              <div id="quality-menu" popover="auto" className={styles.menu}>
                {['best', ...availableQualities.map(String)].map(value => (
                  <button key={value} aria-pressed={quality === value} onClick={event => {
                    setQuality(value);
                    event.currentTarget.parentElement?.hidePopover();
                  }}>
                    {qualityLabel(value)} {quality === value && <Check size={16} />}
                  </button>
                ))}
                {!availableQualities.length && <p>Paste a video link to see available resolutions.</p>}
              </div>
            </div>
          )}
          <button className={styles.download} onClick={() => handleDownload()} disabled={!!loading || queued || detecting} aria-live="polite" data-queued={queued}>
            {queued ? <Check size={20} /> : loading || detecting ? <Loader2 size={19} className="spinner" /> : <Download size={19} />}
            {queued ? 'Added to queue' : loading ? 'Adding to queue…' : detecting ? 'Detecting media…' : 'Download'}
            {!loading && urls.filter(u => u.trim()).length > 1 && ` (${urls.filter(u => u.trim()).length})`}
          </button>
        </div>
      </div>
      )}
      </section>
    </div>
  );
}
