'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, AlertCircle, CheckCircle, Video, Image as ImageIcon, Lock, Pencil, Check, X } from 'lucide-react';
import type { MediaItem } from '@/lib/db';

export default function QueuePage() {
  const [queue, setQueue] = useState<MediaItem[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const previousQueue = useRef<MediaItem[]>([]);

  // Rename state: which item is being edited + the draft value
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  useEffect(() => {
    let active = true;
    let polling = false;
    const fetchQueue = async () => {
      if (polling) return;
      polling = true;
      try {
        const res = await fetch('/api/queue');
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          if (!active || !Array.isArray(data.queue)) return;
          const items: MediaItem[] = data.queue;
          const pending = new Set(previousQueue.current.filter(item =>
            item.status === 'queued' || item.status === 'downloading').map(item => item.id));
          previousQueue.current = items;
          setQueue(items);
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted' &&
              localStorage.getItem('mediaload.notifyComplete') !== 'false') {
            for (const item of items) {
              if (item.status === 'completed' && pending.has(item.id)) {
                new Notification('Download complete', { body: item.title, tag: item.id });
              }
            }
          }
        }
      } catch (e) { } finally {
        polling = false;
      }
    };
    const fetchAuth = async () => {
      try {
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json().catch(() => ({}));
          setIsAdmin(data.isAdmin);
        }
      } catch (e) { }
    };

    fetchQueue();
    fetchAuth();
    const interval = setInterval(() => {
      // Don't clobber an active rename input
      if (!editingId) fetchQueue();
    }, 1000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [editingId]);

  const handleClear = async () => {
    await fetch('/api/queue', { method: 'DELETE' });
    setQueue(prev => prev.filter(i => i.status !== 'error' && i.status !== 'completed'));
  };

  const startEdit = (item: MediaItem) => {
    setEditingId(item.id);
    setEditingTitle(item.title);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingTitle('');
  };

  const commitEdit = async (id: string) => {
    const trimmed = editingTitle.trim();
    if (!trimmed) return cancelEdit();
    try {
      await fetch('/api/queue', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, title: trimmed }),
      });
      setQueue(prev => prev.map(i => i.id === id ? { ...i, title: trimmed } : i));
    } catch (e) { }
    cancelEdit();
  };

  // The database appends jobs. Show the latest attempt above earlier failures.
  const newestFirst = [...queue].sort((a, b) => b.addedAt - a.addedAt);

  return (
    <div style={{ maxWidth: '860px', margin: '0 auto', padding: '3.75rem 1.5rem 5rem', boxSizing: 'border-box' }}>
      <div className="page-header">
        <h1 className="page-title">Downloads Queue</h1>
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
              Kill All Processes
            </button>
          )}

          {queue.some(i => i.status === 'error' || i.status === 'completed') && (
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
              Clear History
            </button>
          )}
        </div>
      </div>

      {newestFirst.length === 0 ? (
        <div style={{ padding: '3rem', textAlign: 'center', background: 'var(--card-bg)', borderRadius: '12px' }}>
          <p style={{ color: 'var(--text-muted)' }}>The queue is empty.</p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {newestFirst.map(item => (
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

              <div style={{ flex: 1, minWidth: 0 }}>
                {/* Title row - editable for admins */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
                  {editingId === item.id ? (
                    <>
                      <input
                        autoFocus
                        value={editingTitle}
                        onChange={e => setEditingTitle(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') commitEdit(item.id);
                          if (e.key === 'Escape') cancelEdit();
                        }}
                        style={{
                          flex: 1,
                          fontSize: '1rem',
                          fontWeight: 600,
                          padding: '0.25rem 0.5rem',
                          borderRadius: '6px',
                          border: '1px solid var(--primary)',
                          background: 'var(--card-bg)',
                          color: 'var(--foreground)',
                          outline: 'none',
                          minWidth: 0,
                        }}
                      />
                      <button
                        title="Save"
                        onClick={() => commitEdit(item.id)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#22c55e', padding: '2px', display: 'flex' }}
                      >
                        <Check size={16} />
                      </button>
                      <button
                        title="Cancel"
                        onClick={cancelEdit}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '2px', display: 'flex' }}
                      >
                        <X size={16} />
                      </button>
                    </>
                  ) : (
                    <>
                      <h3 style={{ margin: 0, fontSize: '1.1rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {item.status === 'error' && item.title === 'Fetching metadata...'
                          ? 'Download failed'
                          : item.title}
                      </h3>
                      {item.isPrivate && (
                        <div style={{ background: 'rgba(239, 68, 68, 0.9)', color: 'white', padding: '0.1rem 0.4rem', borderRadius: '4px', display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }} title="Private Download">
                          <Lock size={12} />
                        </div>
                      )}
                      {isAdmin && (
                        <button
                          title="Rename"
                          onClick={() => startEdit(item)}
                          style={{
                            background: 'none', border: 'none', cursor: 'pointer',
                            color: 'var(--text-muted)', padding: '2px', display: 'flex',
                            flexShrink: 0, opacity: 0.6, transition: 'opacity 0.2s'
                          }}
                          onMouseEnter={e => (e.currentTarget.style.opacity = '1')}
                          onMouseLeave={e => (e.currentTarget.style.opacity = '0.6')}
                        >
                          <Pencil size={14} />
                        </button>
                      )}
                    </>
                  )}
                </div>

                {item.addedAt > 0 && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
                    Queued {new Date(item.addedAt).toLocaleString()}
                  </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                  {item.status === 'downloading' && <Loader2 size={14} className="spinner" />}
                  {item.status === 'error' && <AlertCircle size={14} color="#ef4444" />}
                  {item.status === 'completed' && <CheckCircle size={14} color="#22c55e" />}

                  {item.status === 'error' ? (
                    <span
                      style={{
                        color: '#ef4444',
                        overflowWrap: 'anywhere'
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
              </div>

              {item.status === 'completed' && (
                <a
                  href={`/api/media/${item.id}?download=true`}
                  download
                  style={{
                    padding: '0.5rem 1rem', background: 'var(--primary)', color: 'white',
                    borderRadius: '8px', textDecoration: 'none', fontSize: '0.9rem',
                    fontWeight: 500, marginLeft: 'auto', transition: 'background 0.2s', flexShrink: 0
                  }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--primary-hover)'}
                  onMouseLeave={e => e.currentTarget.style.background = 'var(--primary)'}
                >
                  Save File
                </a>
              )}

              {(item.status === 'downloading' || item.status === 'queued') && (
                <button
                  onClick={async () => {
                    await fetch(`/api/queue?id=${item.id}`, { method: 'DELETE' });
                    setQueue(prev => prev.map(i => i.id === item.id ? { ...i, status: 'error', error: 'Cancelled by user' } : i));
                  }}
                  style={{
                    padding: '0.5rem 1rem', background: 'transparent', color: '#ef4444',
                    border: '1px solid #ef4444', borderRadius: '8px', cursor: 'pointer',
                    fontSize: '0.9rem', fontWeight: 500, marginLeft: 'auto', transition: 'all 0.2s', flexShrink: 0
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
