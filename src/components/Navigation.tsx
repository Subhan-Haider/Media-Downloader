"use client";

import { roleLabel } from '@/lib/roles';
import { Avatar } from './AccountForm';
import { account, logout, type Account } from '@/lib/account';
import Link from 'next/link';
import { Download, ListVideo, Library, Settings, LogOut, Shield, Menu, X, LogIn } from 'lucide-react';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function Navigation() {
  const pathname = usePathname();

  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [user, setUser] = useState<Account | null>(null);
  const [checking, setChecking] = useState(true);
  const userEmail = user?.email;
  const isAdmin = user?.isAdmin;
  const handleLogout = logout;
  useEffect(() => {
    let live = true;
    let sequence = 0;
    async function checkAuth() {
      const request = ++sequence;
      try {
        const data = await account('me');
        if (live && request === sequence) {
          if (userEmail && !data.email && pathname !== '/login') location.replace('/login?expired=1');
          setUser(data.email ? data : null);
        }
      } catch { /* A transient outage does not end the server session. */ }
      finally { if (live) setChecking(false); }
    }
    checkAuth();
    window.addEventListener('account-update', checkAuth);
    window.addEventListener('focus', checkAuth);
    const timer = setInterval(checkAuth, 60000);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener('account-update', checkAuth);
      window.removeEventListener('focus', checkAuth);
    };
  }, [pathname, userEmail]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        document.querySelector<HTMLButtonElement>('.mobile-burger')?.focus();
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [mobileOpen]);

  // Hide navigation on public share pages
  if (pathname?.startsWith('/v/')) return null;

  const isActive = (href: string) => pathname === href;

  const profileLink = user && (
    <Link className="h-nav-item" onClick={() => setMobileOpen(false)} href="/profile" title={user.email}>
      <Avatar user={user} /><span style={{display: "grid", gap: 2}}><span style={{maxWidth: 106, overflow: 'hidden', textOverflow: 'ellipsis'}}>{user.name || user.email}</span><small style={{color: "var(--primary)"}}>{roleLabel(user.role)}</small></span>
    </Link>
  );
  const navLinks = [
    { href: '/', icon: <Download size={17} />, label: 'Download' },
    { href: '/queue', icon: <ListVideo size={17} />, label: 'Queue' },
    { href: '/library', icon: <Library size={17} />, label: 'Library' },
    ...(isAdmin ? [
      { href: '/settings', icon: <Settings size={17} />, label: 'Settings' },
      { href: '/admin', icon: <Shield size={17} />, label: 'Admin' },
    ] : []),
  ];

  return (
    <>
      <style>{`
        .site-header {
          position: sticky;
          top: 0; 
          width: 100%;
          z-index: 100;
          height: 70px;
          display: flex;
          align-items: center;
          padding: 0 1.5rem;
          transition: background 0.3s, box-shadow 0.3s, border-color 0.3s;
          background: var(--background, #fff);
          border-bottom: 1px solid var(--border);
        }
        .site-header.scrolled {
          background: var(--card-bg, rgba(255,255,255,0.92));
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          border-bottom-color: var(--border);
          box-shadow: 0 1px 12px rgba(0,0,0,0.06);
        }
        .header-inner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          max-width: 1160px;
          margin: 0 auto;
        }

        /* ── Logo ── */
        .header-logo {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          text-decoration: none;
          flex-shrink: 0;
        }
        .logo-text {
          font-size: 1.35rem;
          font-weight: 700;
          letter-spacing: -0.02em;
          color: var(--foreground);
          line-height: 1;
        }
        .logo-text span {
          color: var(--primary, #1a85ff);
        }

        /* ── Desktop nav ── */
        .header-nav {
          display: flex;
          align-items: center;
          gap: 0.15rem;
        }
        .h-nav-item {
          display: flex;
          align-items: center;
          gap: 0.4rem;
          padding: 0.7rem 0.85rem;
          border-radius: 8px;
          color: var(--text-muted, #888);
          text-decoration: none;
          font-weight: 500;
          font-size: 0.875rem;
          transition: background 0.15s, color 0.15s;
          white-space: nowrap;
          background: transparent;
          border: none;
          cursor: pointer;
        }
        .h-nav-item:hover {
          background: var(--hover);
          color: var(--foreground);
        }
        .h-nav-item.active {
          background: rgba(var(--primary-rgb, 26,133,255), 0.1);
          color: var(--primary, #1a85ff);
          font-weight: 600;
        }
        .h-nav-item.logout {
          color: #ef4444;
        }
        .h-nav-item.logout:hover {
          background: rgba(239, 68, 68, 0.08);
          color: #ef4444;
        }

        /* ── Mobile burger ── */
        .mobile-burger {
          display: none;
          align-items: center;
          justify-content: center;
          width: 38px; height: 38px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: transparent;
          color: var(--foreground);
          cursor: pointer;
          transition: background 0.15s;
        }
        .mobile-burger:hover { background: var(--hover); }

        /* ── Mobile drawer ── */
        .mobile-drawer {
          display: none;
          position: absolute;
          top: 100%; left: 0; right: 0;
          background: var(--card-bg, white);
          border-bottom: 1px solid var(--border);
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          padding: 0.75rem 1rem;
          flex-direction: column;
          gap: 0.25rem;
          z-index: 99;
          box-shadow: 0 8px 24px rgba(0,0,0,0.08);
        }
        .mobile-drawer.open { display: flex; }
        .mobile-drawer .h-nav-item {
          padding: 0.7rem 1rem;
          border-radius: 10px;
          font-size: 0.95rem;
        }

        @media (max-width: 960px) {
          .header-nav { display: none; }
          .mobile-burger { display: flex; }
        }
        @media (min-width: 961px) and (max-width: 1280px) {
          .header-nav .h-nav-item { padding-inline: 8px; }
          .header-nav:has(a[href="/admin"]) { display: none; }
          .header-inner:has(a[href="/admin"]) .mobile-burger { display: flex; }
        }
        .brand-mark { filter: drop-shadow(0 3px 5px #12469124); }
        .logo-text { letter-spacing: -.055em; }
        .logo-text span { color: #1765dc; }
        .site-header { height: 82px; }
        .site-header:not(.scrolled):has(+ .landing) {
          background: #ffffffad;
          border-color: #ffffff80;
        }
        .h-nav-item { color: #344966; border-radius: 12px; }
        .h-nav-item.active { color: #125dcf; background: #e2efff; font-weight: 600; }
        .header-nav a[href="/login"] {
          background: #ffffffcc; box-shadow: 0 2px 8px #19376310; color: #153963 !important; padding-inline: 19px; margin-left: 16px;
        }
        @media(max-width: 640px) {
          .site-header { height: 68px; padding-inline: 18px; }
          .mobile-burger { background: #ffffff90; }
        }
      `}</style>

      <header className={`site-header${scrolled ? ' scrolled' : ''}`}>
        <div className="header-inner">
          {/* Logo */}
          <Link 
            href="/" 
            className="header-logo"
            onClick={(e) => {
              setMobileOpen(false);
              if (pathname === '/') {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
          >
            <img className="brand-mark" src="/lootops.png" width={38} height={38} alt="" />
            <span className="logo-text">Media<span>Load</span></span>
          </Link>

          {/* Desktop nav */}
          <nav className="header-nav">
            {navLinks.map(({ href, icon, label }) => (
              <Link key={href} href={href} aria-current={isActive(href) ? 'page' : undefined} onClick={() => setMobileOpen(false)} className={`h-nav-item${isActive(href) ? ' active' : ''}`}>
                {icon}
                {label}
              </Link>
            ))}
            {profileLink}
          {checking ? <span className="spinner" aria-label="Checking session" /> : userEmail ? (
              <button onClick={handleLogout} className="h-nav-item logout" title={userEmail ? `Signed in as ${userEmail}` : 'Sign Out'}>
                <LogOut size={17} />
                Logout
              </button>
            ) : (
              !pathname?.startsWith('/login') && !pathname?.startsWith('/private') && (
                <Link href="/login" onClick={() => setMobileOpen(false)} className="h-nav-item" style={{ color: 'var(--primary)', fontWeight: 600 }}>
                  <LogIn size={17} />
                  Sign In
                </Link>
              )
            )}
          </nav>

          {/* Mobile burger */}
          <button className="mobile-burger" onClick={() => setMobileOpen(o => !o)} aria-label="Toggle menu" aria-expanded={mobileOpen} aria-controls="mobile-nav">
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Mobile drawer */}
        <div id="mobile-nav" className={`mobile-drawer${mobileOpen ? ' open' : ''}`}>
          {navLinks.map(({ href, icon, label }) => (
            <Link key={href} href={href} aria-current={isActive(href) ? 'page' : undefined} onClick={() => setMobileOpen(false)} className={`h-nav-item${isActive(href) ? ' active' : ''}`}>
              {icon}
              {label}
            </Link>
          ))}
          {profileLink}
          {checking ? <span className="spinner" aria-label="Checking session" /> : userEmail ? (
            <button onClick={handleLogout} className="h-nav-item logout">
              <LogOut size={17} />
              Logout
            </button>
          ) : (
            !pathname?.startsWith('/login') && !pathname?.startsWith('/private') && (
              <Link href="/login" onClick={() => setMobileOpen(false)} className="h-nav-item" style={{ color: 'var(--primary)', fontWeight: 600 }}>
                <LogIn size={17} />
                Sign In
              </Link>
            )
          )}
        </div>
      </header>
    </>
  );
}
