"use client";

import Link from 'next/link';
import { Download, ListMusic, Tv, Rss, Settings, LogOut, Shield, Menu, X, LogIn, Sparkles } from 'lucide-react';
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
        // Silently ignore fetch errors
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
    const handleScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on route change
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  // Hide navigation on public share pages
  if (pathname?.startsWith('/v/')) return null;

  const isActive = (href: string) => pathname === href;

  const navLinks = [
    { href: '/', icon: <Download size={16} strokeWidth={2.2} />, label: 'Download' },
    { href: '/queue', icon: <ListMusic size={16} strokeWidth={2.2} />, label: 'Queue' },
    { href: '/library', icon: <Tv size={16} strokeWidth={2.2} />, label: 'Library' },
    { href: '/subscriptions', icon: <Rss size={16} strokeWidth={2.2} />, label: 'Subscriptions' },
    ...(isAdmin ? [
      { href: '/settings', icon: <Settings size={16} strokeWidth={2.2} />, label: 'Settings' },
      { href: '/admin', icon: <Shield size={16} strokeWidth={2.2} />, label: 'Admin' },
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
          background: rgba(255, 255, 255, 0.82);
          border-bottom: 1px solid rgba(226, 232, 240, 0.7);
          backdrop-filter: blur(20px) saturate(180%);
          -webkit-backdrop-filter: blur(20px) saturate(180%);
          transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .site-header.scrolled {
          background: rgba(255, 255, 255, 0.94);
          border-bottom-color: rgba(203, 213, 225, 0.8);
          box-shadow: 0 10px 30px -10px rgba(15, 23, 42, 0.05), 0 1px 3px rgba(15, 23, 42, 0.02);
        }
        .header-inner {
          display: flex;
          align-items: center;
          justify-content: space-between;
          width: 100%;
          max-width: 1320px;
          margin: 0 auto;
          gap: 1.5rem;
        }

        /* ── Logo ── */
        .header-logo {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          text-decoration: none;
          flex-shrink: 0;
          transition: transform 0.2s ease, opacity 0.2s ease;
        }
        .header-logo:hover {
          opacity: 0.92;
          transform: translateY(-0.5px);
        }
        .logo-badge {
          width: 38px;
          height: 38px;
          border-radius: 11px;
          display: flex;
          align-items: center;
          justify-content: center;
          background: #ffffff;
          border: 1px solid rgba(226, 232, 240, 0.9);
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
          overflow: hidden;
          flex-shrink: 0;
        }
        .logo-badge img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }
        .logo-text {
          font-size: 1.24rem;
          font-weight: 750;
          letter-spacing: -0.04em;
          color: #0f172a;
          line-height: 1;
          display: flex;
          align-items: center;
          gap: 0.35rem;
        }
        .logo-text span {
          background: linear-gradient(135deg, #059669 0%, #10b981 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }


        /* ── Desktop nav ── */
        .header-nav-wrapper {
          display: flex;
          align-items: center;
          gap: 0.85rem;
        }
        .header-nav {
          display: flex;
          align-items: center;
          gap: 0.2rem;
          padding: 0.3rem;
          border: 1px solid rgba(226, 232, 240, 0.9);
          border-radius: 9999px;
          background: rgba(248, 250, 252, 0.85);
          backdrop-filter: blur(8px);
        }
        .h-nav-item {
          display: flex;
          align-items: center;
          gap: 0.42rem;
          padding: 0.52rem 0.95rem;
          border-radius: 9999px;
          color: #64748b;
          text-decoration: none;
          font-weight: 550;
          font-size: 0.84rem;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          white-space: nowrap;
          background: transparent;
          border: none;
          cursor: pointer;
        }
        .h-nav-item svg {
          opacity: 0.8;
          transition: transform 0.2s ease, opacity 0.2s ease;
        }
        .h-nav-item:hover {
          color: #0f172a;
          background: rgba(255, 255, 255, 0.7);
        }
        .h-nav-item:hover svg {
          opacity: 1;
          transform: translateY(-1px);
        }
        .h-nav-item.active {
          background: #ffffff;
          color: #0f172a;
          font-weight: 600;
          box-shadow: 0 2px 8px rgba(15, 23, 42, 0.06), 0 0 1px rgba(15, 23, 42, 0.08);
        }
        .h-nav-item.active svg {
          color: #059669;
          opacity: 1;
        }

        /* Auth button */
        .h-auth-btn {
          display: flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.52rem 1.05rem;
          border-radius: 9999px;
          font-size: 0.84rem;
          font-weight: 600;
          text-decoration: none;
          border: 1px solid rgba(226, 232, 240, 0.9);
          background: #ffffff;
          color: #0f172a;
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.03);
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          cursor: pointer;
        }
        .h-auth-btn:hover {
          background: #f8fafc;
          border-color: #cbd5e1;
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);
        }
        .h-auth-btn.logout {
          color: #64748b;
          border-color: rgba(226, 232, 240, 0.8);
        }
        .h-auth-btn.logout:hover {
          color: #ef4444;
          background: #fef2f2;
          border-color: #fecaca;
        }

        /* ── Mobile burger ── */
        .mobile-burger {
          display: none;
          align-items: center;
          justify-content: center;
          width: 42px;
          height: 42px;
          border-radius: 12px;
          border: 1px solid rgba(226, 232, 240, 0.9);
          background: #ffffff;
          color: #0f172a;
          cursor: pointer;
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
          transition: all 0.18s ease;
        }
        .mobile-burger:hover {
          background: #f8fafc;
          transform: translateY(-1px);
        }

        /* ── Mobile drawer ── */
        .mobile-backdrop {
          position: fixed;
          top: 62px;
          left: 0;
          right: 0;
          bottom: 0;
          background: rgba(15, 23, 42, 0.3);
          backdrop-filter: blur(4px);
          -webkit-backdrop-filter: blur(4px);
          z-index: 90;
        }
        .mobile-drawer {
          display: none;
          position: absolute;
          top: 100%;
          left: 0;
          right: 0;
          background: rgba(255, 255, 255, 0.98);
          border-bottom: 1px solid rgba(226, 232, 240, 0.9);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          padding: 1rem 1.25rem 1.5rem;
          flex-direction: column;
          gap: 0.4rem;
          z-index: 99;
          box-shadow: 0 20px 40px -10px rgba(15, 23, 42, 0.1);
          animation: slideDown 0.22s cubic-bezier(0.16, 1, 0.3, 1);
          max-height: calc(100vh - 65px);
          overflow-y: auto;
        }
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .mobile-drawer.open {
          display: flex;
        }
        .mobile-drawer .h-nav-item {
          padding: 0.75rem 1rem;
          border-radius: 12px;
          font-size: 0.95rem;
          justify-content: flex-start;
          width: 100%;
        }
        .mobile-drawer .h-nav-item.active {
          background: rgba(16, 185, 129, 0.08);
          color: #059669;
        }
        .mobile-drawer .h-auth-btn {
          width: 100%;
          justify-content: center;
          padding: 0.75rem 1rem;
          margin-top: 0.5rem;
          border-radius: 12px;
        }

        @media (max-width: 820px) {
          .site-header { height: 62px; padding: 0 1.25rem; }
          .header-nav-wrapper { display: none; }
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
            <div className="logo-badge">
              <img src="/logo.png" alt="MediaLoad Logo" onError={(e) => {
                // Fallback to text icon if logo image fails
                (e.currentTarget as HTMLElement).style.display = 'none';
              }} />
            </div>
            <div className="logo-text">
              Media<span>Load</span>
            </div>
          </Link>

          {/* Desktop nav */}
          <div className="header-nav-wrapper">
            <nav className="header-nav" aria-label="Main navigation">
              {navLinks.map(({ href, icon, label }) => (
                <Link key={href} href={href} className={`h-nav-item${isActive(href) ? ' active' : ''}`}>
                  {icon}
                  <span>{label}</span>
                </Link>
              ))}
            </nav>

            {/* Auth / Profile action */}
            {(isAdmin || userEmail) ? (
              <button 
                onClick={handleLogout} 
                className="h-auth-btn logout" 
                title={userEmail ? `Signed in as ${userEmail}` : 'Sign Out'}
              >
                <LogOut size={15} />
                <span>Logout</span>
              </button>
            ) : (
              !pathname?.startsWith('/login') && !pathname?.startsWith('/private') && (
                <Link href="/login" className="h-auth-btn">
                  <LogIn size={15} />
                  <span>Sign In</span>
                </Link>
              )
            )}
          </div>

          {/* Mobile burger */}
          <button 
            className="mobile-burger" 
            onClick={() => setMobileOpen(o => !o)} 
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'} 
            aria-expanded={mobileOpen} 
            aria-controls="mobile-navigation"
          >
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>

        {/* Mobile drawer & backdrop */}
        {mobileOpen && (
          <div className="mobile-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />
        )}
        <nav id="mobile-navigation" aria-label="Mobile navigation" className={`mobile-drawer${mobileOpen ? ' open' : ''}`}>
          {navLinks.map(({ href, icon, label }) => (
            <Link key={href} href={href} className={`h-nav-item${isActive(href) ? ' active' : ''}`} onClick={() => setMobileOpen(false)}>
              {icon}
              <span>{label}</span>
            </Link>
          ))}
          {(isAdmin || userEmail) ? (
            <button onClick={handleLogout} className="h-auth-btn logout">
              <LogOut size={16} />
              <span>Logout</span>
            </button>
          ) : (
            !pathname?.startsWith('/login') && !pathname?.startsWith('/private') && (
              <Link href="/login" className="h-auth-btn">
                <LogIn size={16} />
                <span>Sign In</span>
              </Link>
            )
          )}
        </nav>
      </header>
    </>
  );
}
