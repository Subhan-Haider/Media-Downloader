'use client';

import { useEffect, useState } from 'react';
import { History, KeyRound, ChevronDown, ScanLine, RefreshCw, Trash2, X, Users, Edit2, Check, Pause, Play, Unlock, CheckCircle2, XCircle, RotateCcw, ExternalLink, Copy } from 'lucide-react';

import { roleLabel } from '@/lib/roles';

import styles from './admin.module.css';

const sections = [
  ['failed', 'Failed downloads', RotateCcw],
  ['history', 'Download history', History],
  ['keys', 'Access keys', KeyRound],
  ['users', 'LootOps users', Users],
  ['scanner', 'Library scanner', ScanLine],
] as const;
type Section = typeof sections[number][0];

export default function AdminDashboard() {
  const [active, setActive] = useState<Section | null>(null);
  const [loadError, setLoadError] = useState<Section | null>(null);
  const [busy, setBusy] = useState(false);
  // Failed Downloads state
  const [failedDownloads, setFailedDownloads] = useState<any[]>([]);
  const [retryingIds, setRetryingIds] = useState<Record<string, boolean>>({});
  const [isRetryingAll, setIsRetryingAll] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [failedMsg, setFailedMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Successful Downloads state
  const [successfulDownloads, setSuccessfulDownloads] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Tools state
  const [scanResult, setScanResult] = useState<any>(null);
  const [isScanning, setIsScanning] = useState(false);
  // User Management
  const [directoryError, setDirectoryError] = useState('');
  const [users, setUsers] = useState<any[]>([]);

  // Access Keys
  const [accessKeys, setAccessKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyMaxGb, setNewKeyMaxGb] = useState(5);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editKeyName, setEditKeyName] = useState('');
  const [editKeyMaxGb, setEditKeyMaxGb] = useState(5);

  const handleScan = async () => {
    setIsScanning(true);
    try {
      const res = await fetch('/api/admin/scan');
      const data = await res.json();
      setScanResult(data);
    } catch (e) {
      alert('Failed to scan library');
    }
    setIsScanning(false);
  };

  const handleClean = async (action: 'clean_orphans' | 'remove_missing') => {
    try {
      const res = await fetch('/api/admin/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      alert(`Successfully processed ${data.cleanedCount} items.`);
      handleScan();
    } catch (e) {
      alert('Failed to process');
    }
  };

  const fetchKeys = async () => {
    try {
      const res = await fetch('/api/admin/keys');
      if (!res.ok) throw new Error();
      const data = await res.json();
      setAccessKeys(data.keys || []);
    } catch { setLoadError('keys'); }
  };

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/admin/users');
      const data = await res.json();
      setDirectoryError(res.ok ? '' : data.error);
      setUsers(data.users || []);
    } catch { setDirectoryError('Directory unavailable.'); }
  };

  const handleKeyAction = async (action: 'create' | 'delete' | 'update', keyId?: string, updateData?: any) => {
    try {
      let keyData = updateData;
      if (action === 'create') {
        const randomKey = Math.random().toString(36).slice(-8);
        keyData = { key: randomKey, name: newKeyName, maxGb: newKeyMaxGb, usedGb: 0 };
      }
      const res = await fetch('/api/admin/keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, keyId, keyData })
      });
      const data = await res.json();
      if (data.keys) setAccessKeys(data.keys);
      if (action === 'create') setNewKeyName('');
      if (action === 'update') setEditingKey(null);
    } catch (e) {
      alert('Failed to manage key');
    }
  };

  const fetchFailedDownloads = async () => {
    try {
      const res = await fetch('/api/admin/failed-downloads');
      if (!res.ok) throw new Error();
      {
        const data = await res.json();
        setFailedDownloads(data.failedDownloads || []);
      }
    } catch { setLoadError('failed'); }
  };

  const fetchSuccessfulDownloads = async () => {
    try {
      const res = await fetch('/api/admin/successful_downloads');
      if (!res.ok) throw new Error();
      const { links } = await res.json();
      if (!Array.isArray(links) || links.some(link => typeof link !== 'string')) {
        throw new Error('Invalid download history');
      }
      setSuccessfulDownloads(links);
      setLoadError(previous => previous === 'history' ? null : previous);
    } catch { setLoadError('history'); }
  };

  const handleClearSuccessful = async () => {
    if (successfulDownloads.length === 0) return;
    if (!confirm('Are you sure you want to clear all successful downloads logs?')) return;
    try {
      const res = await fetch('/api/admin/successful_downloads', {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        setSuccessfulDownloads([]);
        setSuccessMsg({ type: 'success', text: 'Cleared all successful downloads logs.' });
        setTimeout(() => setSuccessMsg(null), 3000);
      }
    } catch (e) {}
  };

  const handleRetryFailed = async (id: string, url: string) => {
    setRetryingIds(prev => ({ ...prev, [id]: true }));
    try {
      const res = await fetch('/api/admin/failed-downloads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retry', id, url })
      });
      const data = await res.json();
      if (data.success) {
        setFailedMsg({ type: 'success', text: `Retry queued for: ${url.length > 60 ? url.substring(0, 60) + '...' : url}` });
        setTimeout(() => setFailedMsg(null), 4000);
        fetchFailedDownloads();
      } else {
        setFailedMsg({ type: 'error', text: data.error || 'Failed to retry download' });
      }
    } catch (e) {
      setFailedMsg({ type: 'error', text: 'Error triggering retry' });
    } finally {
      setRetryingIds(prev => ({ ...prev, [id]: false }));
    }
  };

  const handleRetryAllFailed = async () => {
    if (failedDownloads.length === 0) return;
    setIsRetryingAll(true);
    try {
      const res = await fetch('/api/admin/failed-downloads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retry-all' })
      });
      const data = await res.json();
      if (data.success) {
        setFailedMsg({ type: 'success', text: `Queued retry for all ${failedDownloads.length} failed downloads!` });
        setTimeout(() => setFailedMsg(null), 4000);
        fetchFailedDownloads();
      }
    } catch (e) {
      setFailedMsg({ type: 'error', text: 'Error retrying all downloads' });
    } finally {
      setIsRetryingAll(false);
    }
  };

  const handleDeleteFailed = async (id: string) => {
    try {
      const res = await fetch('/api/admin/failed-downloads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id })
      });
      const data = await res.json();
      if (data.success) {
        setFailedDownloads(prev => prev.filter(f => f.id !== id));
      }
    } catch (e) {}
  };

  const handleClearAllFailed = async () => {
    if (failedDownloads.length === 0) return;
    if (!confirm('Are you sure you want to clear all failed downloads history?')) return;
    try {
      const res = await fetch('/api/admin/failed-downloads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear' })
      });
      const data = await res.json();
      if (data.success) {
        setFailedDownloads([]);
        setFailedMsg({ type: 'success', text: 'Cleared all failed downloads.' });
        setTimeout(() => setFailedMsg(null), 3000);
      }
    } catch (e) {}
  };

  const handleCopyUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(null), 2000);
  };


  useEffect(() => {
    if (!active || active === 'scanner') return;
    let current = true;
    const load = {
      failed: fetchFailedDownloads,
      history: fetchSuccessfulDownloads,
      keys: fetchKeys,
      users: fetchUsers,
    }[active];
    load().finally(() => { if (current) setBusy(false); });
    const timer = active === 'failed' || active === 'history' ? setInterval(load, 15000) : undefined;
    return () => { current = false; clearInterval(timer); };
  }, [active]);

  return (
    <div className={`admin-workspace ${styles.dashboard}`}>
      <h1>Admin</h1>
      <div className={styles.list}>
        {sections.map(([key, label, Icon]) => (
          <section key={key}>
            <h2>
              <button className={styles.row} aria-expanded={active === key} aria-controls={key}
                onClick={() => {
                  setLoadError(null);
                  setBusy(active !== key && key !== 'scanner');
                  setActive(active === key ? null : key);
                }}>
                <Icon size={19} />{label}<ChevronDown size={18} />
              </button>
            </h2>
            <div id={key} hidden={active !== key} className={styles.content}>
              {active === key && (busy ? <p role="status">Loading…</p> : loadError === key ? <p role="alert">Couldn’t load this section. Reopen it to retry.</p> : <>
              {key === 'failed' && (
      <div style={{ marginTop: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {failedDownloads.length > 0 && (
              <>
                <button
                  onClick={handleRetryAllFailed}
                  disabled={isRetryingAll}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 1rem', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: '8px', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, opacity: isRetryingAll ? 0.7 : 1 }}
                >
                  <RotateCcw size={14} className={isRetryingAll ? 'spin' : ''} />
                  {isRetryingAll ? 'Retrying All...' : `Retry All (${failedDownloads.length})`}
                </button>
                <button
                  onClick={handleClearAllFailed}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 1rem', background: 'transparent', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', cursor: 'pointer', fontSize: '0.85rem' }}
                >
                  <Trash2 size={14} /> Clear History
                </button>
              </>
            )}
            <button
              onClick={fetchFailedDownloads}
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 0.8rem', background: 'transparent', border: '1px solid var(--border)', borderRadius: '8px', cursor: 'pointer', fontSize: '0.85rem' }}
              title="Refresh failed downloads"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px', marginBottom: '2rem' }}>
          {failedMsg && (
            <div style={{ padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1rem', background: failedMsg.type === 'success' ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)', color: failedMsg.type === 'success' ? '#16a34a' : '#dc2626', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.5rem', border: `1px solid ${failedMsg.type === 'success' ? '#22c55e' : '#ef4444'}` }}>
              {failedMsg.type === 'success' ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
              {failedMsg.text}
            </div>
          )}

          {failedDownloads.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-secondary)' }}>
              <CheckCircle2 size={36} color="#22c55e" style={{ margin: '0 auto 0.75rem auto', display: 'block' }} />
              <p style={{ margin: '0 0 0.25rem 0', fontWeight: 600, color: 'var(--text-primary)' }}>No failed downloads</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {failedDownloads.map((item) => {
                const isRetrying = !!retryingIds[item.id];
                const isCopied = copiedUrl === item.url;
                return (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.6rem',
                      padding: '1rem',
                      borderRadius: '8px',
                      border: '1px solid var(--border)',
                      background: '#ffffff',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', flexWrap: 'wrap' }}>
                      <div style={{ flex: '1 1 300px', minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.3rem', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '2px 8px', borderRadius: '4px', background: 'rgba(0,0,0,0.06)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            {item.platform || 'URL'}
                          </span>
                          {item.type && (
                            <span style={{ fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px', background: 'rgba(99,102,241,0.1)', color: '#6366f1', textTransform: 'capitalize' }}>
                              {item.type}
                            </span>
                          )}
                          {item.retries > 0 && (
                            <span style={{ fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px', background: 'rgba(245,158,11,0.1)', color: '#d97706' }}>
                              Retried {item.retries}x
                            </span>
                          )}
                          {item.isPrivate && (
                            <span style={{ fontSize: '0.7rem', padding: '2px 6px', borderRadius: '4px', background: 'rgba(168,85,247,0.1)', color: '#9333ea' }}>
                              Private
                            </span>
                          )}
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {item.failedAt ? new Date(item.failedAt).toLocaleString() : ''}
                          </span>
                        </div>

                        {item.title && (
                          <div style={{ fontWeight: 600, fontSize: '0.95rem', marginBottom: '0.25rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={item.title}>
                            {item.title}
                          </div>
                        )}

                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem', fontFamily: 'monospace', color: 'var(--text-secondary)', wordBreak: 'break-all' }}>
                          <span style={{ flex: '1 1 auto', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {item.url}
                          </span>
                          <button
                            onClick={() => handleCopyUrl(item.url)}
                            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 4px', color: isCopied ? '#16a34a' : 'var(--text-muted)' }}
                            title="Copy URL"
                          >
                            {isCopied ? <Check size={14} /> : <Copy size={14} />}
                          </button>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noreferrer"
                            style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}
                            title="Open URL in new tab"
                          >
                            <ExternalLink size={14} />
                          </a>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexShrink: 0 }}>
                        <button
                          onClick={() => handleRetryFailed(item.id, item.url)}
                          disabled={isRetrying}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.45rem 0.9rem',
                            borderRadius: '6px',
                            border: 'none',
                            background: 'var(--primary)',
                            color: 'white',
                            cursor: 'pointer',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            opacity: isRetrying ? 0.7 : 1,
                          }}
                        >
                          <RotateCcw size={13} className={isRetrying ? 'spin' : ''} />
                          {isRetrying ? 'Retrying...' : 'Retry'}
                        </button>
                        <button
                          onClick={() => handleDeleteFailed(item.id)}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            padding: '0.45rem',
                            borderRadius: '6px',
                            border: '1px solid var(--border)',
                            background: 'transparent',
                            color: '#ef4444',
                            cursor: 'pointer',
                          }}
                          title="Delete from list"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* Error Reason */}
                    <div style={{ fontSize: '0.8rem', color: '#b91c1c', background: 'rgba(239,68,68,0.06)', padding: '0.4rem 0.6rem', borderRadius: '6px', borderLeft: '3px solid #ef4444', wordBreak: 'break-word' }}>
                      <strong>Reason:</strong> {item.error}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

              )}
              {key === 'history' && (
      <div style={{ marginTop: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {successfulDownloads.length > 0 && (
              <button
                onClick={handleClearSuccessful}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 1rem', background: 'transparent', color: '#ef4444', border: '1px solid rgba(239,68,68,0.3)', borderRadius: '8px', cursor: 'pointer', fontSize: '0.85rem' }}
              >
                <Trash2 size={14} /> Clear Logs
              </button>
            )}
            <button
              onClick={fetchSuccessfulDownloads}
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 0.8rem', background: 'transparent', border: '1px solid var(--border)', borderRadius: '8px', cursor: 'pointer', fontSize: '0.85rem' }}
              title="Refresh successful downloads"
            >
              <RefreshCw size={14} />
            </button>
          </div>
        </div>

        <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px', marginBottom: '2rem' }}>
          {successMsg && (
            <div style={{ padding: '0.75rem 1rem', borderRadius: '8px', marginBottom: '1rem', background: successMsg.type === 'success' ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)', color: successMsg.type === 'success' ? '#16a34a' : '#dc2626', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.5rem', border: `1px solid ${successMsg.type === 'success' ? '#22c55e' : '#ef4444'}` }}>
              {successMsg.type === 'success' ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
              {successMsg.text}
            </div>
          )}

          {successfulDownloads.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--text-secondary)' }}>
              <CheckCircle2 size={36} color="var(--text-muted)" style={{ margin: '0 auto 0.75rem auto', display: 'block' }} />
              <p style={{ margin: '0 0 0.25rem 0', fontWeight: 600, color: 'var(--text-primary)' }}>No downloads yet</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '400px', overflowY: 'auto', paddingRight: '0.5rem' }}>
              {successfulDownloads.map((url, i) => {
                const isCopied = copiedUrl === url;
                return (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: '#ffffff', borderRadius: '8px', border: '1px solid var(--border)' }}>
                    <div style={{ fontSize: '0.85rem', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1, marginRight: '1rem' }} title={url}>
                      {url}
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
                      <button
                        onClick={() => handleCopyUrl(url)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: isCopied ? '#16a34a' : 'var(--text-muted)' }}
                        title="Copy URL"
                      >
                        {isCopied ? <Check size={16} /> : <Copy size={16} />}
                      </button>
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', padding: '4px' }}
                        title="Open URL in new tab"
                      >
                        <ExternalLink size={16} />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

              )}
              {key === 'keys' && (
          <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px', marginBottom: '2rem' }}>
            <p style={{ margin: '0 0 1.5rem 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Creating a key restricts downloads to key holders and admins.
            </p>

            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
              <input
                type="text"
                placeholder="Key name"
                value={newKeyName}
                onChange={e => setNewKeyName(e.target.value)}
                style={{ flex: 1, padding: '0.7rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: '#111' }}
              />
              <input
                type="number"
                placeholder="Max GB"
                value={newKeyMaxGb}
                onChange={e => setNewKeyMaxGb(Number(e.target.value))}
                style={{ width: '100px', padding: '0.7rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: '#111' }}
              />
              <button
                onClick={() => handleKeyAction('create')}
                disabled={!newKeyName}
                style={{ padding: '0.7rem 1.5rem', borderRadius: '8px', border: 'none', background: 'var(--primary)', color: 'white', cursor: 'pointer', fontWeight: 500 }}
              >
                Generate Key
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {accessKeys.map(k => {
                const isEditing = editingKey === k.key;
                return (
                  <div key={k.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '1rem', background: '#ffffff', borderRadius: '8px', border: '1px solid var(--border)', opacity: k.isActive === false ? 0.6 : 1 }}>
                    {isEditing ? (
                      <div style={{ display: 'flex', gap: '0.5rem', flex: 1, alignItems: 'center' }}>
                        <input
                          type="text"
                          value={editKeyName}
                          onChange={e => setEditKeyName(e.target.value)}
                          style={{ flex: 1, padding: '0.4rem 0.8rem', borderRadius: '4px', border: '1px solid var(--border)', fontSize: '0.9rem', background: 'transparent', color: '#111' }}
                        />
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontFamily: 'monospace', background: 'rgba(0,0,0,0.08)', padding: '2px 6px', borderRadius: '4px', marginRight: '0.5rem' }}>
                          Key: {k.key}
                        </div>
                      </div>
                    ) : (
                      <div>
                        <div style={{ fontWeight: 600, marginBottom: '4px', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                          <span>{k.name}</span>
                          {k.ownerEmail && (
                            <span style={{ fontSize: '0.75rem', fontWeight: 'normal', color: '#10b981', background: 'rgba(16, 185, 129, 0.1)', padding: '2px 8px', borderRadius: '4px', border: '1px solid rgba(16, 185, 129, 0.2)' }}>
                              Claimed: {k.ownerEmail}
                            </span>
                          )}
                          <span style={{ fontSize: '0.75rem', fontWeight: 'normal', color: '#8b5cf6', background: 'rgba(139, 92, 246, 0.1)', padding: '2px 8px', borderRadius: '4px', border: '1px solid rgba(139, 92, 246, 0.2)' }}>
                            Downloads: {k.downloadsCount || 0}
                          </span>
                          {k.isActive === false && (
                            <span style={{ fontSize: '0.75rem', fontWeight: 'normal', color: '#f59e0b', background: 'rgba(245, 158, 11, 0.1)', padding: '2px 8px', borderRadius: '4px', border: '1px solid rgba(245, 158, 11, 0.2)' }}>
                              Paused
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontFamily: 'monospace', background: 'rgba(0,0,0,0.08)', padding: '2px 6px', borderRadius: '4px', display: 'inline-block' }}>
                          Key: {k.key}
                        </div>
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', marginLeft: '1rem' }}>
                      {isEditing ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Limit (GB):</span>
                          <input
                            type="number"
                            value={editKeyMaxGb}
                            onChange={e => setEditKeyMaxGb(Number(e.target.value))}
                            style={{ width: '70px', padding: '0.4rem 0.8rem', borderRadius: '4px', border: '1px solid var(--border)', fontSize: '0.9rem', background: 'transparent', color: '#111' }}
                          />
                        </div>
                      ) : (
                        <div style={{ fontSize: '0.9rem' }}>
                          <span style={{ color: k.usedGb >= k.maxGb ? '#ef4444' : 'var(--text-primary)' }}>{k.usedGb.toFixed(2)} GB</span> / {k.maxGb} GB
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        {isEditing ? (
                          <>
                            <button
                              onClick={() => handleKeyAction('update', k.key, { name: editKeyName, maxGb: editKeyMaxGb })}
                              style={{ background: 'transparent', border: 'none', color: '#10b981', cursor: 'pointer', padding: '4px' }}
                              title="Save"
                            >
                              <Check size={18} />
                            </button>
                            <button
                              onClick={() => setEditingKey(null)}
                              style={{ background: 'transparent', border: 'none', color: '#6b7280', cursor: 'pointer', padding: '4px' }}
                              title="Cancel"
                            >
                              <X size={18} />
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              onClick={() => handleKeyAction('update', k.key, { isActive: k.isActive === false ? true : false })}
                              style={{ background: 'transparent', border: 'none', color: k.isActive === false ? '#10b981' : '#f59e0b', cursor: 'pointer', padding: '4px' }}
                              title={k.isActive === false ? "Resume Key" : "Pause Key"}
                            >
                              {k.isActive === false ? <Play size={18} /> : <Pause size={18} />}
                            </button>
                            <button
                              onClick={() => { if(confirm('Reset used GB to 0?')) handleKeyAction('update', k.key, { usedGb: 0 }) }}
                              style={{ background: 'transparent', border: 'none', color: '#3b82f6', cursor: 'pointer', padding: '4px' }}
                              title="Reset Data Usage"
                            >
                              <RefreshCw size={18} />
                            </button>
                            {k.ownerEmail && (
                              <button
                                onClick={() => { if(confirm('Revoke claim so someone else can use this key?')) handleKeyAction('update', k.key, { ownerEmail: null }) }}
                                style={{ background: 'transparent', border: 'none', color: '#8b5cf6', cursor: 'pointer', padding: '4px' }}
                                title="Revoke Claim"
                              >
                                <Unlock size={18} />
                              </button>
                            )}
                            <button
                              onClick={() => {
                                setEditingKey(k.key);
                                setEditKeyName(k.name);
                                setEditKeyMaxGb(k.maxGb);
                              }}
                              style={{ background: 'transparent', border: 'none', color: 'var(--primary)', cursor: 'pointer', padding: '4px' }}
                              title="Edit"
                            >
                              <Edit2 size={18} />
                            </button>
                            <button
                              onClick={() => { if(confirm('Are you sure you want to delete this key?')) handleKeyAction('delete', k.key) }}
                              style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '4px' }}
                              title="Delete Key"
                            >
                              <Trash2 size={18} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              {accessKeys.length === 0 && <div style={{ color: 'var(--text-secondary)', fontSize: '0.9rem' }}>No keys active. Public access is currently open to everyone.</div>}
            </div>
          </div>

              )}
              {key === 'users' && (
          <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px' }}>
            {directoryError && <p role="alert">{directoryError}</p>}
            {users.map(u => (
              <div key={u.uid || u.email} style={{padding:16,borderBottom:'1px solid var(--border)'}}>
                <strong>{u.name || u.email}</strong> {u.name && u.email} {roleLabel(u.role)}
                <small>{u.uid}</small>
              </div>
            ))}
            {!directoryError && !users.length && <p>No users found.</p>}
          </div>

              )}
              {key === 'scanner' && <>
          <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px' }}>
            <p style={{ margin: '0 0 1rem 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Find orphaned files (taking up disk space but not in DB) and missing entries (in DB but missing from disk).
            </p>
            <button
              onClick={handleScan}
              disabled={isScanning}
              style={{ padding: '0.6rem 1.2rem', borderRadius: '8px', border: 'none', background: 'var(--hover)', color: '#111', cursor: 'pointer', fontWeight: 500, width: '100%', display: 'flex', justifyContent: 'center', gap: '0.5rem' }}
            >
              {isScanning ? 'Scanning...' : 'Run Integrity Scan'}
            </button>

            {scanResult && (
              <div style={{ marginTop: '1rem', padding: '1rem', background: '#ffffff', borderRadius: '8px' }}>
                <div style={{ marginBottom: '1rem' }}>
                  <strong>Orphaned Files: {scanResult.orphanedFiles.length}</strong>
                  {scanResult.orphanedFiles.length > 0 && (
                    <button onClick={() => handleClean('clean_orphans')} style={{ marginLeft: '1rem', padding: '0.3rem 0.6rem', background: '#ef4444', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}>Delete Files</button>
                  )}
                </div>
                <div>
                  <strong>Missing DB Entries: {scanResult.missingEntries.length}</strong>
                  {scanResult.missingEntries.length > 0 && (
                    <button onClick={() => handleClean('remove_missing')} style={{ marginLeft: '1rem', padding: '0.3rem 0.6rem', background: '#eab308', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}>Remove from DB</button>
                  )}
                </div>
              </div>
            )}
          </div>
              </>}
              </>)}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
