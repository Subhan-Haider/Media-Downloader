'use client';

import { CollectionState } from '@/components/CollectionState';
import { useEffect, useState } from 'react';
import { Loader2, Plus, RefreshCw, Trash2 } from 'lucide-react';
import type { Subscription } from '@/lib/db';

export default function SubscriptionsPage() {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [subs, setSubs] = useState<Subscription[]>([]);
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const fetchSubs = async () => {
    try {
      const res = await fetch('/api/subscriptions');
      if (!res.ok) throw new Error();
      const data = await res.json();
      setState('ready');
      setSubs(data.subscriptions || []);
    } catch { setState('error'); }
  };

  useEffect(() => {
    fetchSubs();
  }, []);

  const [notice, setNotice] = useState('');
  const updateChannels = async (action: 'add' | 'remove' | 'sync', id?: string) => {
    if (action === 'add' && !/^https?:\/\/\S+$/i.test(url.trim())) {
      setNotice('Enter a channel URL beginning with https:// or http://.');
      return;
    }
    setNotice('');
    setLoading(action === 'add');
    setSyncing(action === 'sync');
    try {
      const res = await fetch('/api/subscriptions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id, url: action === 'add' ? url.trim() : undefined })
      });
      if (!res.ok) throw new Error();
      if (action === 'sync') {
        const data = await res.json();
        setNotice(`Added ${data.queuedCount || 0} videos to the queue.`);
      }
      if (action === 'add') setUrl('');
      await fetchSubs();
    } catch {
      setNotice('Could not update subscriptions. Check the server connection and try again.');
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  };

  return (
    <div className="workspace">
      <div className="page-header">
        <h1 className="page-title">Subscriptions</h1>
        <button 
          onClick={() => updateChannels('sync')}
          disabled={syncing || subs.length === 0}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.8rem 1.5rem', background: 'white', color: 'var(--primary)', borderRadius: '10px', border: '1px solid var(--border)', cursor: 'pointer', fontWeight: 600 }}
        >
          {syncing ? <Loader2 size={18} className="spinner" /> : <RefreshCw size={18} />}
          Sync all
        </button>
      </div>

      <form className="input-row" onSubmit={event => { event.preventDefault(); updateChannels('add'); }}>
        <input 
          type="text" 
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          aria-label="Channel URL" placeholder="Paste a channel URL" inputMode="url"
          style={{ flex: 1, padding: '1rem', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--background)', color: 'var(--foreground)', minWidth: 0 }}
        />
        <button 
          type="submit"
          disabled={loading || !url}
          style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '1rem 1.5rem', background: 'var(--primary)', color: 'white', borderRadius: '8px', border: 'none', cursor: 'pointer', fontWeight: 'bold', whiteSpace: 'nowrap' }}
        >
          {loading ? <Loader2 size={20} className="spinner" /> : <Plus size={20} />}
          Add channel
        </button>
      </form>
      {notice && <p role="status" style={{marginBottom: 20}}>{notice}</p>}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {state !== "ready" || subs.length === 0 ? (
          <CollectionState state={state} kind="subscriptions" />
        ) : subs.map(sub => (
          <div key={sub.id} className="sub-item">
            <div style={{ flex: 1, minWidth: 0 }}>
              <h3 style={{ margin: '0 0 0.25rem 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub.title}</h3>
              <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{sub.url}</p>
            </div>
            <button 
              aria-label={`Remove ${sub.title}`} onClick={() => updateChannels('remove', sub.id)}
              style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', padding: '0.5rem', flexShrink: 0 }}
            >
              <Trash2 size={20} />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
