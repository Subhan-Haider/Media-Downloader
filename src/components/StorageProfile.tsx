'use client';

import { useState, type FormEvent } from 'react';

const fieldStyle = { padding: '0.65rem', border: '1px solid #cbd5e1', borderRadius: '8px', width: '100%' };

export default function StorageProfile() {
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [metadata, setMetadata] = useState('{}');
  const [message, setMessage] = useState('');

  async function load() {
    setLoading(true);
    setMessage('');
    try {
      const response = await fetch('/api/auth/storage-profile');
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setName(data.profile.name ?? '');
      setAvatar(data.profile.avatar ?? '');
      setMetadata(JSON.stringify(data.profile.metadata ?? {}, null, 2));
      setLoaded(true);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not load your profile.');
    } finally {
      setLoading(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      let parsedMetadata: unknown;
      try {
        parsedMetadata = JSON.parse(metadata);
      } catch {
        throw new Error('Metadata must be a valid JSON object.');
      }
      const response = await fetch('/api/auth/storage-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, avatar, metadata: parsedMetadata }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setMessage('Storage profile saved.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save your profile.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="settings-card" aria-labelledby="storage-profile-heading">
      <h2 className="card-title" id="storage-profile-heading">Storage Profile</h2>
      {loaded ? (
        <form onSubmit={save} style={{ display: 'grid', gap: '0.75rem', marginTop: '1rem' }}>
          <label>Display name<input style={fieldStyle} value={name} onChange={event => setName(event.target.value)} maxLength={120} disabled={loading} /></label>
          <label>Avatar URL<input style={fieldStyle} type="url" value={avatar} onChange={event => setAvatar(event.target.value)} maxLength={2048} disabled={loading} /></label>
          <label>Metadata (JSON)<textarea style={fieldStyle} value={metadata} onChange={event => setMetadata(event.target.value)} rows={4} disabled={loading} /></label>
          <button className="btn-outline" type="submit" disabled={loading}>{loading ? 'Saving…' : 'Save profile'}</button>
        </form>
      ) : (
        <button className="btn-outline" type="button" onClick={load} disabled={loading} style={{ marginTop: '1rem' }}>
          {loading ? 'Loading…' : 'Load storage profile'}
        </button>
      )}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
