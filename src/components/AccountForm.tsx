'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight, Loader2, ShieldCheck } from 'lucide-react';
import { account, logout, type Account } from '@/lib/account';
import { roleLabel } from '@/lib/roles';
import styles from './AccountForm.module.css';

const titles = {
  login: 'Welcome back', private: 'Private Space',
  'forgot-password': 'Reset password', profile: 'Your profile'
};
type Mode = keyof typeof titles;
export function Avatar({ user }: { user: Account }) {
  const [failed, setFailed] = useState('');
  return user.avatar && user.avatar !== failed ?
    <img src={user.avatar} referrerPolicy="no-referrer" alt="" onError={() => setFailed(user.avatar)} className={styles.avatar} /> :
    <span className={styles.avatar}>{(user.name || user.email).slice(0,1).toUpperCase()}</span>;
}

export default function AccountForm({mode}: {mode: Mode}) {
  const [user,setUser] = useState<Account | null>(null);
  const [pending,setPending] = useState(true);
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const [suffix,setSuffix] = useState('');
  const profile = mode === 'profile';
  const forgot = mode === 'forgot-password';
  useEffect(() => {
    let live = true;
    account('me').then(data => {
      if (!live) return;
      const query = new URLSearchParams(location.search);
      const key = query.get('space');
      if (key) setSuffix('?space=' + encodeURIComponent(key));
      else if (mode === 'private' || query.has('private')) setSuffix('?private=1');
      if (query.has('expired')) setError('Your session expired. Please sign in again.');
      if (query.has('unavailable')) setError('LootOps is unavailable. Please retry.');
      if (data.email) setUser(data);
      else if (profile) location.replace('/login');
    }).catch(e => { if (live) setError(e.message); })
      .finally(() => { if (live) setPending(false); });
    return () => { live = false; };
  },[profile,mode]);

  function proceed(data: Account) {
    const query = new URLSearchParams(location.search);
    const privateLogin = mode === 'private' || query.has('private');
    const key = query.get('space') || (privateLogin && data.space);
    if (key) location.assign('/' + encodeURIComponent(key));
    else if (privateLogin) {
      setUser(data);
      setError('No space is linked to this account. Open your invitation link to claim one.');
    } else location.assign(data.isAdmin ? '/admin' : '/');
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true); setError(''); setMessage('');
    try {
      if (profile) {
        const updated = await account('me', fields);
        setUser(updated);
        setMessage('Profile saved.');
        window.dispatchEvent(new Event('account-update'));
      } else if (forgot) {
        await account('forgot-password', fields);
        setMessage('Request received. Check your email for password reset instructions.');
      } else {
        proceed(await account('login', fields));
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); }
    finally { setPending(false); }
  }
  return (
    <section className={styles.view}>
      <div className={styles.card}>
        {user ? <Avatar user={user}/> : mode === 'login' ? (
          <Image src="/lootops.png" alt="LootOps Cloud" width={44} height={44} unoptimized />
        ) : <ShieldCheck size={36} color="#1858cf"/>}
        <h1>{titles[mode]}</h1>
        <p>{user?.email || (forgot ? 'Enter the email on your LootOps account.' : 'Sign in with your LootOps account.')}</p>
        {user && <strong className={styles.role}>{roleLabel(user.role)}</strong>}
        {error && <p role="alert">{error}</p>}
        {message && <p role="status">{message}</p>}
        {pending && !user && <Loader2 aria-label="Loading" className="spinner" />}
        {user && !profile && !forgot ? <>
          <button onClick={() => proceed(user)}>Continue as {user.name || user.email}</button>
          <button className={styles.secondary} onClick={logout}>Sign out</button>
        </> : ((!profile || user) && <form onSubmit={submit} key={user?.name + ':' + user?.avatar}>
          {profile && <label>Name<input name="name" required autoComplete="name" maxLength={150} defaultValue={user?.name}/></label>}
          {profile ? <label>Avatar URL<input type="url" name="avatar" placeholder="https://…" defaultValue={user?.avatar}/></label> :
            <label>Email<input name="email" type="email" autoComplete="email" required /></label>}
          {!profile && !forgot && <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>}
          {!forgot && !profile && <Link href={'/forgot-password'+suffix}>Forgot password?</Link>}
          <button disabled={pending}>{profile ? 'Save changes' : forgot ? 'Send reset instructions' : 'Sign in'} <ArrowRight size={17}/></button>
        </form>)}
        {profile && user ? <>
          {user.uid && <p>LootOps UID <code>{user.uid}</code></p>}
          {user.space && <Link href={'/' + encodeURIComponent(user.space)}>Open private space</Link>}
          <button className={styles.secondary} onClick={logout}>Sign out</button>
        </> : forgot && <Link href={'/login' + suffix}>Back to sign in</Link>}
      </div>
    </section>
  );
}
