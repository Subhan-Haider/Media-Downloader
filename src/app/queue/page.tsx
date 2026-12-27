'use client';

import { CollectionState } from '@/components/CollectionState';
import { useEffect, useState } from 'react';
import { Loader2, AlertCircle, CheckCircle, Video, Image as ImageIcon, Lock } from 'lucide-react';
import type { MediaItem } from '@/lib/db';

export default function QueuePage() {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [queue, setQueue] = useState<MediaItem[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const fetchQueue = async () => {
      try {
        const res = await fetch('/api/queue');
        if (!res.ok) throw new Error();
        const data = await res.json();
        setState('ready');
        setQueue(data.queue || []);
      } catch { setState('error'); }
    };
    const fetchAuth = async () => {
      try {
        const res = await fetch('/api/auth/me');
        const data = await res.json();
        setIsAdmin(data.isAdmin && data.role !== 'limited');
      } catch (e) {}
    };

    fetchQueue();
    fetchAuth();
    const interval = setInterval(fetchQueue, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleClear = async () => {
    await fetch('/api/queue', { method: 'DELETE' });
    setQueue(prev => prev.filter(i => i.status !== 'error' && i.status !== 'completed'));
  };

  const filteredQueue = queue;

  return (
    <div className="workspace">
      <div className="page-header">
        <h1 className="page-title">Download queue</h1>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          {isAdmin && queue.length > 0 && (
            <button 
              onClick={async () => {
                if (confirm('Are you sure you want to cancel ALL active downloads and clear the queue?')) {
                  await fetch('/api/queue?action=kill_all', { method: 'DELETE' });
                  setQueue([]);
                }
              }}
              style={{
                padding: '0.6rem 1.2rem', borderRadius: '8px', border: '1px solid rgba(239, 68, 68, 0.3)',
                background: 'transparent', color: '#ef4444', cursor: 'pointer',
                fontWeight: 500, fontSize: '0.9rem', transition: 'background 0.2s'
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'rgba(239, 68, 68, 0.1)'}
              onMouseLeave={e => e.currentTarget.style.background = 'transparent'}
            >
              Cancel all
            </button>
          )}

          {isAdmin && queue.some(i => i.status === 'error' || i.status === 'completed') && (
            <button 
              onClick={handleClear}
              style={{
                padding: '0.6rem 1.2rem', borderRadius: '8px', border: '1px solid var(--border)',
                background: 'var(--card-bg)', color: 'var(--foreground)', cursor: 'pointer',
                fontWeight: 500, fontSize: '0.9rem', transition: 'background 0.2s'
              }}
              onMouseEnter={e => e.currentTarget.style.background = 'var(--hover)'}
              onMouseLeave={e => e.currentTarget.style.background = 'var(--card-bg)'}
            >
              Clear history
            </button>
          )}
        </div>
      </div>

      {state !== 'ready' || !filteredQueue.length ? (
        <CollectionState state={state} kind="queue" />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {filteredQueue.map(item => (
            <div key={item.id} className="queue-item">
              <div className="queue-thumb" style={{ position: 'relative', width: '80px', height: '45px', flexShrink: 0 }}>
                {(() => {
                  const isImageFile = item.filename && ['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif'].some(ext => item.filename.toLowerCase().endsWith(ext));
                  const isLocalImage = item.status === 'completed' && isImageFile;
                  const thumbSrc = isLocalImage ? `/api/media/${item.id}` : item.thumbnail;
                  
                  return (
                    <>
                      {thumbSrc && (
                        <img 
                          src={thumbSrc} 
                          alt="thumb" 
                          style={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'cover', borderRadius: '4px', zIndex: 2 }}
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        />
                      )}
                      <div style={{ position: 'absolute', width: '100%', height: '100%', background: 'var(--background)', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1 }}>
                        {isImageFile ? <ImageIcon size={24} color="var(--text-muted)" /> : <Video size={24} color="var(--text-muted)" />}
                      </div>
                    </>
                  );
                })()}
              </div>
              
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{item.title}</h3>
                  {item.isPrivate && (
                    <div style={{ background: 'rgba(239, 68, 68, 0.9)', color: 'white', padding: '0.1rem 0.4rem', borderRadius: '4px', display: 'flex', alignItems: 'center', gap: '4px' }} title="Private Download">
                      <Lock size={12} />
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                  {item.status === 'downloading' && <Loader2 size={14} className="spinner" />}
                  {item.status === 'error' && <AlertCircle size={14} color="#ef4444" />}
                  {item.status === 'completed' && <CheckCircle size={14} color="#22c55e" />}
                  
                  {item.status === 'error' ? (
                    <span 
                      style={{ 
                        color: '#ef4444', 
                        display: '-webkit-box', 
                        WebkitLineClamp: 2, 
                        WebkitBoxOrient: 'vertical', 
                        overflow: 'hidden',
                        wordBreak: 'break-word'
                      }}
                      title={item.error}
                    >
                      {item.error}
                    </span>
                  ) : (
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.progress || item.status}
                    </span>
                  )}
                </div>
                {item.status === 'downloading' && (
                  <progress aria-label={item.title || 'Download progress'} max={100}
                    value={item.progress?.match(/([0-9.]+)%/)?.[1]} />
                )}
              </div>

              {item.status === 'completed' && (
                <a 
                  href={`/api/media/${item.id}?download=true`} 
                  download 
                  style={{
                    padding: '0.5rem 1rem', background: 'var(--primary)', color: 'white', 
                    borderRadius: '8px', textDecoration: 'none', fontSize: '0.9rem', 
                    fontWeight: 500, marginLeft: 'auto', transition: 'background 0.2s'
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--primary-hover)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'var(--primary)'}
                >
                  Save File
                </a>
              )}
              
              {isAdmin && (item.status === 'downloading' || item.status === 'queued') && (
                <button
                  onClick={async () => {
                    await fetch(`/api/queue?id=${item.id}`, { method: 'DELETE' });
                    setQueue(prev => prev.map(i => i.id === item.id ? { ...i, status: 'error', error: 'Cancelled by user' } : i));
                  }}
                  style={{
                    padding: '0.5rem 1rem', background: 'transparent', color: '#ef4444', 
                    border: '1px solid #ef4444', borderRadius: '8px', cursor: 'pointer',
                    fontSize: '0.9rem', fontWeight: 500, marginLeft: 'auto', transition: 'all 0.2s'
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = '#ef4444'; e.currentTarget.style.color = 'white'; }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = '#ef4444'; }}
                >
                  Cancel
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
