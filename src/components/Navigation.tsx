"use client";

import Link from 'next/link';
import { Download, ListMusic, Tv, Rss, Settings, LogOut, Shield, Menu, X, LogIn } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

export default function Navigation({ isAdmin: initialIsAdmin }: { isAdmin?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(initialIsAdmin || false);
  const [userEmail, setUserEmail] = useState<string | null>(null);

  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          setIsAdmin(!!data.isAdmin);
          setUserEmail(data.email || null);
        }
      } catch (e) {
        // Silently ignore fetch errors to prevent dev overlays when server drops connection
      }
    }
    checkAuth();
  }, [pathname, initialIsAdmin]);

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setIsAdmin(false);
      setUserEmail(null);
      router.push('/login');
      router.refresh();
    } catch (e) {
      console.error(e);
    }
  };

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on route change
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  // Hide navigation on public share pages
  if (pathname?.startsWith('/v/')) return null;

  const isActive = (href: string) => pathname === href;

  const navLinks = [
    { href: '/', icon: <Download size={17} />, label: 'Download' },
    { href: '/queue', icon: <ListMusic size={17} />, label: 'Queue' },
    { href: '/library', icon: <Tv size={17} />, label: 'Library' },
    { href: '/subscriptions', icon: <Rss size={17} />, label: 'Subscriptions' },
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
          height: 68px;
          display: flex;
          align-items: center;
          padding: 0 clamp(1rem, 4vw, 3.5rem);
          background: rgba(255,255,255,.88);
          border-bottom: 1px solid rgba(25, 39, 60, .07);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
          transition: box-shadow .25s ease, background .25s ease;
        }
        .site-header.scrolled {
          background: rgba(255,255,255,.96);
          box-shadow: 0 8px 28px rgba(25, 39, 60, .055);
        }
        .header-inner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          max-width: 1320px;
          margin: 0 auto;
          gap: 2rem;
        }

        /* ── Logo ── */
        .header-logo {
          display: flex;
          align-items: center;
          gap: .55rem;
          text-decoration: none;
          flex-shrink: 0;
        }
        .header-logo img { width: 38px !important; height: 38px !important; border-radius: 11px !important; filter: grayscale(1) sepia(1) saturate(2.4) hue-rotate(72deg); }
        .logo-text {
          font-size: 1.22rem;
          font-weight: 750;
          letter-spacing: -.045em;
          color: #1d241f;
          line-height: 1;
        }
        .logo-text span {
          color: #28743d;
        }

        /* ── Desktop nav ── */
        .header-nav {
          display: flex;
          align-items: center;
          gap: .2rem;
          padding: .3rem;
          border: 1px solid #e9eee9;
          border-radius: 14px;
          background: rgba(249, 251, 249, .9);
        }
        .h-nav-item {
          display: flex;
          align-items: center;
          gap: .42rem;
          padding: .58rem .78rem;
          border-radius: 10px;
          color: #68736a;
          text-decoration: none;
          font-weight: 550;
          font-size: .83rem;
          transition: background .18s, color .18s, transform .18s;
          white-space: nowrap;
          background: transparent;
          border: none;
          cursor: pointer;
        }
        .h-nav-item svg { opacity: .8; }
        .h-nav-item:hover {
          background: #eff5ef;
          color: #27352a;
        }
        .h-nav-item.active {
          background: #e9f3e9;
          color: #26743c;
          font-weight: 600;
        }
        .h-nav-item[href="/"] { background: #26743c; color: white; box-shadow: 0 4px 10px rgba(38,116,60,.18); }
        .h-nav-item[href="/"] svg { opacity: 1; }
        .h-nav-item[href="/"].active, .h-nav-item[href="/"]:hover { background: #1d6231; color: white; }
        .header-nav > a[href="/login"] { margin-left: .35rem; color: #28743d !important; }
        .h-nav-item.logout {
          color: #4a554c;
        }
        .h-nav-item.logout:hover {
          background: #eff5ef;
          color: #26372a;
        }

        /* ── Mobile burger ── */
        .mobile-burger {
          display: none;
          align-items: center;
          justify-content: center;
          width: 40px; height: 40px;
          border-radius: 12px;
          border: 1px solid #e3e9e3;
          background: #fff;
          color: #31543a;
          cursor: pointer;
          transition: background 0.15s;
        }
        .mobile-burger:hover { background: #eff5ef; }

        /* ── Mobile drawer ── */
        .mobile-drawer {
          display: none;
          position: absolute;
          top: 100%; left: 0; right: 0;
          background: rgba(255,255,255,.98);
          border-bottom: 1px solid #e8eee8;
          backdrop-filter: blur(16px);
          -webkit-backdrop-filter: blur(16px);
          padding: 0.75rem 1rem;
          flex-direction: column;
          gap: 0.25rem;
          z-index: 99;
          box-shadow: 0 18px 35px rgba(25,39,60,.1);
        }
        .mobile-drawer.open { display: flex; }
        .mobile-drawer .h-nav-item {
          padding: 0.7rem 1rem;
          border-radius: 10px;
          font-size: 0.95rem;
        }
        .mobile-drawer .h-nav-item[href="/"] { justify-content: center; margin-bottom: .25rem; }

        @media (max-width: 768px) {
          .site-header { height: 62px; padding: 0 1rem; }
          .header-inner { gap: 1rem; }
          .header-nav { display: none; }
          .mobile-burger { display: flex; }
        }
      `}</style>

      <header className={`site-header${scrolled ? ' scrolled' : ''}`}>
        <div className="header-inner">
          {/* Logo */}
          <Link 
            href="/" 
            className="header-logo"
            onClick={(e) => {
              if (pathname === '/') {
                e.preventDefault();
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }
            }}
          >
          <img src="/logo.png" alt="" style={{ width: 44, height: 44, borderRadius: 10, objectFit: 'contain', flexShrink: 0 }} />
            <span className="logo-text">Media<span>Load</span></span>
          </Link>

          {/* Desktop nav */}
          <nav className="header-nav" aria-label="Main navigation">
            {navLinks.map(({ href, icon, label }) => (
              <Link key={href} href={href} className={`h-nav-item${isActive(href) ? ' active' : ''}`}>
                {icon}
                {label}
              </Link>
            ))}
            {(isAdmin || userEmail) ? (
              <button onClick={handleLogout} className="h-nav-item logout" title={userEmail ? `Signed in as ${userEmail}` : 'Sign Out'}>
                <LogOut size={17} />
                Logout
              </button>
            ) : (
              !pathname?.startsWith('/login') && !pathname?.startsWith('/private') && (
                <Link href="/login" className="h-nav-item" style={{ color: 'var(--primary)', fontWeight: 600 }}>
                  <LogIn size={17} />
                  Sign In
                </Link>
              )
            )}
          </nav>

          {/* Mobile burger */}
          <button className="mobile-burger" onClick={() => setMobileOpen(o => !o)} aria-label={mobileOpen ? 'Close menu' : 'Open menu'} aria-expanded={mobileOpen} aria-controls="mobile-navigation">
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Mobile drawer */}
        <nav id="mobile-navigation" aria-label="Mobile navigation" className={`mobile-drawer${mobileOpen ? ' open' : ''}`}>
          {navLinks.map(({ href, icon, label }) => (
            <Link key={href} href={href} className={`h-nav-item${isActive(href) ? ' active' : ''}`}>
              {icon}
              {label}
            </Link>
          ))}
          {(isAdmin || userEmail) ? (
            <button onClick={handleLogout} className="h-nav-item logout">
              <LogOut size={17} />
              Logout
            </button>
          ) : (
            !pathname?.startsWith('/login') && !pathname?.startsWith('/private') && (
              <Link href="/login" className="h-nav-item" style={{ color: 'var(--primary)', fontWeight: 600 }}>
                <LogIn size={17} />
                Sign In
              </Link>
            )
          )}
        </nav>
      </header>
    </>
  );
}
