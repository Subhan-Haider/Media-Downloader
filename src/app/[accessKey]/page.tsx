'use client';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import { Download, ShieldAlert, CheckCircle2, Loader2, Database, ShieldCheck, Copy, Check, ArrowLeft, KeyRound, Mail, Smartphone, Users } from 'lucide-react';
import { logout as handleLogout } from '@/lib/account';
import Link from 'next/link';

export default function PersonalSpacePage() {
  const params = useParams();

  const accessKey = params.accessKey as string;

  const [authStatus, setAuthStatus] = useState<'loading' | 'unclaimed' | 'unauthorized' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stats, setStats] = useState<{ name: string; usedGb: number; maxGb: number; ownerEmail?: string; allowedEmails?: string[]; currentUserEmail?: string } | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [url, setUrl] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [queue, setQueue] = useState<any[]>([]);
  const [library, setLibrary] = useState<any[]>([]);
  const [authLoading, setAuthLoading] = useState(false);
  const checkAccess = async () => {
    try {
      const res = await fetch('/api/access-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: accessKey })
      });
      const data = await res.json();
      
      if (res.ok && data.valid) {
        if (data.claimed) {
          setStats(data);
          setAuthStatus('ready');
          fetchData();
        } else {
          setStats(data);
          setAuthStatus('unclaimed');
        }
      } else if (res.status === 403 && data.claimed) {
        setAuthStatus('unauthorized');
      } else {
        setErrorMsg(data.error || 'Invalid Access Key');
        setAuthStatus('error');
      }
    } catch (e) {
      setErrorMsg('Server Error');
      setAuthStatus('error');
    }
  };

  const handleInvite = async (action: 'add' | 'remove', email: string) => {
    setInviteLoading(true);
    try {
      const res = await fetch('/api/access-key/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: accessKey, email, action })
      });
      const data = await res.json();
      if (res.ok) {
        setStats(prev => prev ? { ...prev, allowedEmails: data.allowedEmails } : null);
        if (action === 'add') setInviteEmail('');
      } else {
        alert(data.error || 'Failed to update access');
      }
    } catch (e: any) {
      alert(`Error: ${e.message}`);
    } finally {
      setInviteLoading(false);
    }
  };


  useEffect(() => {
    if (accessKey) checkAccess();
  }, [accessKey]);

  const fetchData = async () => {
    try {
      const qRes = await fetch(`/api/queue?accessKey=${accessKey}`);
      if (qRes.status === 401 || qRes.status === 403) {
        setQueue([]); setLibrary([]); setStats(null); setAuthStatus('unauthorized');
        return;
      }
      const qData = await qRes.json();
      setQueue(qData.queue || []);

      const lRes = await fetch(`/api/library?accessKey=${accessKey}`);
      const lData = await lRes.json();
      setLibrary(lData.library || []);
    } catch (e) {}
  };

  useEffect(() => {
    if (authStatus === 'ready') {
      const interval = setInterval(fetchData, 3000);
      return () => clearInterval(interval);
    }
  }, [authStatus]);

  const claim = async () => {
    setAuthLoading(true);
    try {
      const response = await fetch('/api/access-key/claim', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({accessKey})
      });
      if (response.status === 401) {
        location.assign('/login?space=' + encodeURIComponent(accessKey));
        return;
      }
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      await checkAccess();
    } catch (error) { setErrorMsg(error instanceof Error ? error.message : 'Could not claim this space.'); }
    finally { setAuthLoading(false); }
  };

  const handleDownload = async () => {
    if (!url.trim().startsWith('http')) return;
    setDownloading(true);
    try {
      const res = await fetch('/api/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, type: 'video', quality: 'best', isPrivate: true, accessKey })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to queue');
      setUrl('');
      fetchData();
    } catch (e: any) {
      alert(`Error: ${e.message}`);
    } finally {
      setDownloading(false);
    }
  };

  if (authStatus === 'loading') {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', color: 'var(--text-muted)' }}>
        <Loader2 className="animate-spin" size={48} />
      </div>
    );
  }

  if (authStatus === 'error') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', gap: '1.5rem' }}>
        <ShieldAlert size={64} color="var(--primary)" />
        <h1 style={{ margin: 0 }}>Access Denied</h1>
        <p style={{ color: 'var(--text-muted)' }}>{errorMsg}</p>
        <button onClick={checkAccess} style={{ padding: '0.8rem 2rem', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 600, cursor: 'pointer' }}>
          Try Again
        </button>
      </div>
    );
  }

  if (authStatus === 'unclaimed' || authStatus === 'unauthorized') {
    return <section className="workspace">
      <div className="surface empty">
        <ShieldCheck />
        <h2>{authStatus === 'unclaimed' ? 'Claim private space' : 'Private space'}</h2>
        {errorMsg && <p role="alert">{errorMsg}</p>}
        {authStatus === 'unclaimed' && stats?.currentUserEmail ?
          <button disabled={authLoading} onClick={claim}>Claim as {stats.currentUserEmail}</button> :
          <Link href={'/login?space=' + encodeURIComponent(accessKey)}>Sign in with an authorized account</Link>}
      </div>
    </section>;
  }

  const usagePercent = Math.min((stats!.usedGb / stats!.maxGb) * 100, 100);

  return (
    <div className="workspace">
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3rem' }}>
        <div>
          <h1 style={{ fontSize: '2rem', margin: '0 0 0.5rem 0' }}>Welcome, {stats!.name}</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>Your Personal Media Dashboard</p>
        </div>
        <button onClick={handleLogout} style={{ padding: '0.6rem 1.2rem', background: 'rgba(255,0,0,0.1)', color: 'red', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>
          Logout
        </button>
      </div>

      {/* Usage Meter */}
      <div className="glass-panel" style={{ padding: '2rem', borderRadius: '16px', marginBottom: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
          <Database size={24} color="var(--primary)" />
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Data Limit</h2>
          <div style={{ marginLeft: 'auto', fontWeight: 600 }}>
            {stats!.usedGb.toFixed(2)} GB <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>/ {stats!.maxGb.toFixed(2)} GB</span>
          </div>
        </div>
        <div style={{ width: '100%', height: '12px', background: 'rgba(0,0,0,0.05)', borderRadius: '6px', overflow: 'hidden' }}>
          <div style={{ height: '100%', background: 'var(--primary)', width: `${usagePercent}%`, transition: 'width 0.5s ease' }} />
        </div>
        {usagePercent >= 100 && (
          <p style={{ color: 'red', fontSize: '0.9rem', marginTop: '1rem' }}>You have reached your data limit. You can no longer download new media.</p>
        )}
      </div>

      {/* Downloader */}
      <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '16px', marginBottom: '3rem', display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
        <input 
          type="text" 
          placeholder="Paste URL to download (e.g., https://youtube.com/...)"
          value={url}
          onChange={e => setUrl(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleDownload()}
          disabled={usagePercent >= 100 || downloading}
          style={{ flex: '1 1 200px', minWidth: 0, padding: '1rem 1.5rem', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.1)', background: 'rgba(255,255,255,0.8)', fontSize: '1rem' }}
        />
        <button 
          onClick={handleDownload}
          disabled={usagePercent >= 100 || downloading}
          style={{ flex: '1 1 auto', justifyContent: 'center', minHeight: '54px', padding: '0 2rem', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 600, cursor: (usagePercent >= 100 || downloading) ? 'not-allowed' : 'pointer', opacity: (usagePercent >= 100 || downloading) ? 0.7 : 1, display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap' }}
        >
          {downloading ? <Loader2 className="animate-spin" size={20} /> : <Download size={20} />}
          Download
        </button>
      </div>

      {/* Media Lists */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '2rem' }}>
        
        {/* Active Queue */}
        <div>
          <h3 style={{ margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>Active Downloads <span style={{ background: 'var(--primary)', color: 'white', padding: '0.1rem 0.6rem', borderRadius: '100px', fontSize: '0.8rem' }}>{queue.length}</span></h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {queue.length === 0 ? (
              <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', borderRadius: '12px' }}>No active downloads.</div>
            ) : queue.map(item => (
              <div key={item.id} className="glass-panel" style={{ padding: '1rem', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                <div style={{ width: '48px', height: '48px', background: 'rgba(0,0,0,0.05)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Loader2 className="animate-spin" size={24} color="var(--primary)" />
                </div>
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <div style={{ fontWeight: 600, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{item.title}</div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--primary)', marginTop: '0.2rem' }}>{item.progress || 'Starting...'}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Library */}
        <div>
          <h3 style={{ margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>Your Files <span style={{ background: 'rgba(0,0,0,0.1)', padding: '0.1rem 0.6rem', borderRadius: '100px', fontSize: '0.8rem' }}>{library.length}</span></h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {library.length === 0 ? (
              <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', borderRadius: '12px' }}>Your library is empty.</div>
            ) : library.map(item => (
              <div key={item.id} className="glass-panel" style={{ padding: '1rem', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                {item.thumbnail ? (
                  <img src={item.thumbnail} alt="" style={{ width: '80px', height: '45px', objectFit: 'cover', borderRadius: '6px' }} />
                ) : (
                  <div style={{ width: '80px', height: '45px', background: 'rgba(0,0,0,0.05)', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CheckCircle2 size={20} color="#10b981" />
                  </div>
                )}
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <div style={{ fontWeight: 600, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{item.title}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{item.filename}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Access Management (Owner Only) */}
        {stats?.ownerEmail && stats?.currentUserEmail && stats.ownerEmail === stats.currentUserEmail && (
          <div style={{ gridColumn: '1 / -1', marginTop: '1rem' }}>
            <h3 style={{ margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Users size={20} color="var(--primary)" /> Access Management</h3>
            <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>You are the owner of this space. You can invite other LootOps accounts to access it.</p>
              
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input 
                  type="email" 
                  placeholder="Enter LootOps email to invite..." 
                  value={inviteEmail}
                  onChange={e => setInviteEmail(e.target.value)}
                  style={{ flex: '1 1 200px', padding: '0.8rem 1rem', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.1)', background: 'rgba(255,255,255,0.8)' }}
                />
                <button 
                  onClick={() => handleInvite('add', inviteEmail)}
                  disabled={inviteLoading || !inviteEmail}
                  style={{ padding: '0.8rem 1.5rem', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: (inviteLoading || !inviteEmail) ? 'not-allowed' : 'pointer', opacity: (inviteLoading || !inviteEmail) ? 0.7 : 1, whiteSpace: 'nowrap' }}
                >
                  {inviteLoading ? <Loader2 size={16} className="animate-spin" /> : 'Invite User'}
                </button>
              </div>

              {stats.allowedEmails && stats.allowedEmails.length > 0 && (
                <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-muted)' }}>Invited Users</div>
                  {stats.allowedEmails.map(email => (
                    <div key={email} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.8rem 1rem', background: 'rgba(0,0,0,0.03)', borderRadius: '8px' }}>
                      <span>{email}</span>
                      <button 
                        onClick={() => handleInvite('remove', email)}
                        disabled={inviteLoading}
                        style={{ background: 'none', border: 'none', color: 'red', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
