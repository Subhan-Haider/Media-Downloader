'use client';

import { useEffect, useState } from 'react';
import { Bell, ChevronDown } from 'lucide-react';
import { notificationEvents, notificationGroups } from '@/lib/notificationEvents';
import styles from './settings.module.css';

const primary = ['completed', 'error'];

export default function SettingsPage() {
  const [prefs, setPrefs] = useState<Record<string, boolean> | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/notifications', { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error();
        return response.json();
      })
      .then(data => setPrefs(data.preferences ?? {}))
      .catch(() => {
        if (!controller.signal.aborted) setError('Could not load notifications.');
      });
    return () => controller.abort();
  }, []);

  const enabled = (event: string) => prefs?.[event] !== false;

  async function save(event: string, value: boolean) {
    if (!prefs || pending) return;
    setPending(true);
    setError('');
    try {
      const response = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event, enabled: value }),
      });
      if (!response.ok) throw new Error();
      const next = { ...prefs };
      for (const key of event === 'all' ? notificationEvents : [event]) next[key] = value;
      setPrefs(next);
    } catch {
      setError('Could not save this change. Try again.');
    } finally {
      setPending(false);
    }
  }

  function toggle({event, label}: {event: string; label: string}) {
    return (
      <button key={event} className={styles.toggle} role="switch"
        aria-checked={enabled(event)} disabled={pending} onClick={() => save(event, !enabled(event))}>
        {label}<span aria-hidden="true" />
      </button>
    );
  }

  return (
    <div className={styles.page}>
      <h1 className="page-title">Settings</h1>
      <section className={styles.card} aria-busy={pending}>
        <h2><Bell size={19} />Discord notifications</h2>
        {error && <p role="alert">{error} {!prefs && <button onClick={() => location.reload()}>Retry</button>}</p>}
        {!prefs && !error && <p role="status">Loading…</p>}
        {prefs && <>
          {notificationGroups.flatMap(group => group.events).filter(item => primary.includes(item.event)).map(toggle)}
          <details>
            <summary>More notifications <ChevronDown size={17} /></summary>
            <div className={styles.actions}>
              <button disabled={pending || notificationEvents.every(enabled)} onClick={() => save('all', true)}>Enable all</button>
              <button disabled={pending || !notificationEvents.some(enabled)} onClick={() => save('all', false)}>Disable all</button>
            </div>
            {notificationGroups.map(({group, events}) => (
              <div key={group}>
                <h3>{group}</h3>
                {events.filter(item => !primary.includes(item.event)).map(toggle)}
              </div>
            ))}
          </details>
        </>}
      </section>
    </div>
  );
}
