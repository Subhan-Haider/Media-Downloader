'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ShieldAlert, Shield, Server, HardDrive, Cpu, Activity, Settings, RefreshCw, Terminal, Trash2, X, Users, UserPlus, UserMinus, Palette, Edit2, Check, Pause, Play, Unlock, Cookie, Upload, CheckCircle2, XCircle, AlertTriangle, RotateCcw, ExternalLink, Copy, Search, Key, Ban, UserCheck, Lock, Plus, User } from 'lucide-react';

export default function AdminDashboard() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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
  const [logs, setLogs] = useState<any[]>([]);
  const [showLogs, setShowLogs] = useState(false);
  const [admins, setAdmins] = useState<{email: string, role: string}[]>([]);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState('limited');
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  // User Management
  const [users, setUsers] = useState<any[]>([]);
  const [userStats, setUserStats] = useState<any>({ totalUsers: 0, superAdmins: 0, admins: 0, moderators: 0, totpActive: 0, totpRequired: 0, suspended: 0 });
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState('all');
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [newUserData, setNewUserData] = useState({
    email: '',
    name: '',
    role: 'user',
    totpRequired: true,
    storageQuotaGb: 25,
  });

  // Access Keys
  const [accessKeys, setAccessKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyMaxGb, setNewKeyMaxGb] = useState(5);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editKeyName, setEditKeyName] = useState('');
  const [editKeyMaxGb, setEditKeyMaxGb] = useState(5);

  // Branding State
  const [themeColor, setThemeColor] = useState('#0070f3');
  const [siteTitle, setSiteTitle] = useState('Media Server');
  const [siteDescription, setSiteDescription] = useState('');
  const [announcementText, setAnnouncementText] = useState('');
  const [proxyUrl, setProxyUrl] = useState('');
  const [enableImageZoomEnhance, setEnableImageZoomEnhance] = useState(true);
  const [savingBrand, setSavingBrand] = useState(false);

  // Cookie Manager
  const [cookieStatus, setCookieStatus] = useState<Record<string, { exists: boolean; size: number; modified?: string }>>({});
  const [cookiePlatform, setCookiePlatform] = useState<'instagram' | 'youtube' | 'tubitv' | 'tiktok'>('instagram');
  const [cookieContent, setCookieContent] = useState('');
  const [cookieSaving, setCookieSaving] = useState(false);
  const [cookieMsg, setCookieMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    fetchStats();
    fetchAdmins();
    fetchAuth();
    fetchSettings();
    fetchKeys();
    fetchUsers();
    fetchCookieStatus();
    fetchFailedDownloads();
    fetchSuccessfulDownloads();
    // Poll every 5 seconds
    const interval = setInterval(() => {
      fetchStats();
      fetchFailedDownloads();
      fetchSuccessfulDownloads();
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/admin/stats');
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        setStats(json.data);
        setError(null);
      } else if (res.status === 401) {
        // Not authenticated yet, monitor mode message is shown
      } else {
        setError('Failed to load stats');
      }
    } catch (err: any) {
      // Ignore network aborts or silent refreshes
    } finally {
      setLoading(false);
    }
  };

  const formatBytes = (bytes: number, decimals = 2) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB', 'PB', 'EB', 'ZB', 'YB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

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

  const fetchLogs = async () => {
    try {
      const res = await fetch('/api/admin/logs');
      const data = await res.json();
      setLogs(data.logs || []);
      setShowLogs(true);
    } catch (e) {}
  };

  const fetchAdmins = async () => {
    try {
      const res = await fetch('/api/admin/whitelist');
      const data = await res.json();
      setAdmins(data.admins || []);
    } catch (e) {}
  };

  const fetchAuth = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setIsAdmin(!!data.isAdmin);
        setIsSuperAdmin(!!data.isSuperAdmin);
        setUserRole(data.role || (data.isAdmin ? 'full' : null));
        setAuthEmail(data.email || null);
      }
    } catch (e) {
      console.error('Failed to fetch auth state:', e);
    } finally {
      setAuthLoaded(true);
    }
  };

  const fetchKeys = async () => {
    try {
      const res = await fetch('/api/admin/keys');
      const data = await res.json();
      setAccessKeys(data.keys || []);
    } catch (e) {}
  };

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/admin/users');
      const data = await res.json();
      setUsers(data.users || []);
      if (data.stats) setUserStats(data.stats);
    } catch (e) {}
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      const data = await res.json();
      if (data.settings) {
        if (data.settings.themeColor) setThemeColor(data.settings.themeColor);
        if (data.settings.siteTitle) setSiteTitle(data.settings.siteTitle);
        if (data.settings.siteDescription) setSiteDescription(data.settings.siteDescription);
        if (data.settings.announcementText !== undefined) setAnnouncementText(data.settings.announcementText);
        if (data.settings.proxyUrl !== undefined) setProxyUrl(data.settings.proxyUrl);
        if (data.settings.enableImageZoomEnhance !== undefined) setEnableImageZoomEnhance(!!data.settings.enableImageZoomEnhance);
      }
    } catch (e) {}
  };

  const fetchCookieStatus = async () => {
    try {
      const res = await fetch('/api/admin/cookies');
      const data = await res.json();
      if (data.status) setCookieStatus(data.status);
    } catch (e) {}
  };

  const handleCookieUpload = async () => {
    if (!cookieContent.trim()) { setCookieMsg({ type: 'error', text: 'Cookie content cannot be empty.' }); return; }
    setCookieSaving(true);
    setCookieMsg(null);
    try {
      const res = await fetch('/api/admin/cookies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform: cookiePlatform, content: cookieContent })
      });
      const data = await res.json();
      if (data.error) setCookieMsg({ type: 'error', text: data.error });
      else { setCookieMsg({ type: 'success', text: data.message }); setCookieContent(''); fetchCookieStatus(); }
    } catch (e: any) {
      setCookieMsg({ type: 'error', text: e.message || 'Upload failed' });
    }
    setCookieSaving(false);
  };

  const handleCookieDelete = async (platform: string) => {
    if (!confirm(`Delete ${platform} cookies from the server?`)) return;
    try {
      const res = await fetch('/api/admin/cookies', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform })
      });
      const data = await res.json();
      if (data.error) alert(data.error);
      else { fetchCookieStatus(); }
    } catch (e) { alert('Failed to delete cookies'); }
  };

  const saveBranding = async () => {
    setSavingBrand(true);
    try {
      await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: { themeColor, siteTitle, siteDescription, announcementText, proxyUrl, enableImageZoomEnhance } })
      });
      alert('Branding updated successfully! Refresh the page to see changes.');
    } catch (e) {
      alert('Failed to save branding.');
    }
    setSavingBrand(false);
  };

  const handleAdminAction = async (action: 'add' | 'remove', email: string, role?: string) => {
    if (action === 'remove' && !confirm(`Are you sure you want to remove ${email} from admins?`)) return;
    try {
      const res = await fetch('/api/admin/whitelist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, email, role })
      });
      const data = await res.json();
      if (data.error) alert(data.error);
      else setAdmins(data.admins);
      setNewAdminEmail('');
      fetchUsers(); // Refresh users list too
    } catch (e) {
      alert('Failed to update admins');
    }
  };

  const handleUserAction = async (action: string, email: string, extraData?: any) => {
    let newEmail = undefined;
    let role = undefined;
    let storageQuotaGb = undefined;

    if (action === 'delete_user' && !confirm(`Are you sure you want to permanently delete user ${email}?`)) return;
    if (action === 'reset_2fa' && !confirm(`Reset 2FA for ${email}? This will remove their authenticator secret and allow them to log in or re-configure.`)) return;
    if (action === 'change_email') {
      newEmail = prompt(`Enter new email address for ${email}:`);
      if (!newEmail || !newEmail.includes('@')) return;
    }
    if (action === 'update_role') {
      role = extraData;
    }
    if (action === 'update_quota') {
      const q = prompt(`Enter storage quota in GB for ${email} (-1 for unlimited):`, String(extraData ?? 25));
      if (q === null) return;
      storageQuotaGb = parseInt(q);
    }

    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, email, role, newEmail, storageQuotaGb })
      });
      const data = await res.json();
      if (data.error) alert(data.error);
      else {
        fetchUsers();
        fetchAdmins();
      }
    } catch (e) {
      alert('Failed to perform user action');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserData.email || !newUserData.email.includes('@')) {
      alert('Please enter a valid email address');
      return;
    }
    setCreatingUser(true);
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_user',
          email: newUserData.email.trim(),
          name: newUserData.name.trim(),
          role: newUserData.role,
          totpRequired: newUserData.totpRequired,
          storageQuotaGb: Number(newUserData.storageQuotaGb),
        })
      });
      const data = await res.json();
      if (data.error) alert(data.error);
      else {
        setShowCreateUserModal(false);
        setNewUserData({ email: '', name: '', role: 'user', totpRequired: true, storageQuotaGb: 25 });
        fetchUsers();
        fetchAdmins();
      }
    } catch (e) {
      alert('Failed to create user');
    } finally {
      setCreatingUser(false);
    }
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
      if (res.ok) {
        const data = await res.json();
        setFailedDownloads(data.failedDownloads || []);
      }
    } catch (e) {}
  };

  const fetchSuccessfulDownloads = async () => {
    try {
      const res = await fetch('/api/admin/successful_downloads');
      if (res.ok) {
        const data = await res.json();
        setSuccessfulDownloads(data.links || []);
      }
    } catch (e) {}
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

  const hasAdminAccess = isAdmin || userRole === 'super' || userRole === 'full' || isSuperAdmin;
  const hasSuperAdminAccess = isSuperAdmin || userRole === 'super';

  return (
    <div style={{ padding: '2rem', maxWidth: '1000px', margin: '0 auto', color: 'var(--text-primary)' }}>
      {/* Header & Status */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <ShieldAlert size={32} color="var(--primary)" />
          <div>
            <h1 style={{ fontSize: '2rem', margin: 0, lineHeight: 1.2 }}>Admin Dashboard</h1>
            <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-secondary)' }}>System metrics, queue health, cookies, and access control</p>
          </div>
        </div>

        {/* Quick Actions / Auth Status Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          {authLoaded && hasAdminAccess ? (
            <>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 12px', background: 'rgba(34,197,94,0.1)', color: '#16a34a', borderRadius: '999px', fontSize: '0.825rem', fontWeight: 600, border: '1px solid rgba(34,197,94,0.2)' }}>
                <CheckCircle2 size={14} />
                <span>{authEmail || 'Admin'} ({userRole?.toUpperCase() || 'FULL'})</span>
              </div>
              <Link href="/settings" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 14px', background: 'var(--primary)', color: 'white', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 600, textDecoration: 'none' }}>
                <Settings size={15} />
                Settings
              </Link>
            </>
          ) : authLoaded && !hasAdminAccess ? (
            <Link href="/login" style={{ display: 'flex', alignItems: 'center', gap: '6px', padding: '7px 16px', background: 'var(--primary)', color: 'white', borderRadius: '8px', fontSize: '0.875rem', fontWeight: 600, textDecoration: 'none', boxShadow: '0 2px 8px rgba(0,0,0,0.1)' }}>
              <Shield size={16} />
              Sign In as Admin
            </Link>
          ) : null}
        </div>
      </div>

      {/* Public Monitor Notice if not logged in */}
      {authLoaded && !hasAdminAccess && (
        <div style={{ background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.08) 0%, rgba(245, 158, 11, 0.08) 100%)', border: '1px solid rgba(239, 68, 68, 0.2)', padding: '1rem 1.25rem', borderRadius: '12px', marginBottom: '2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <AlertTriangle size={22} color="#ef4444" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#1e293b' }}>Viewing in Monitor Mode</div>
              <div style={{ fontSize: '0.85rem', color: '#64748b' }}>You are not logged in as an authorized admin. Sign in to access full settings, branding, cookies, user keys, and permissions.</div>
            </div>
          </div>
          <Link href="/login" style={{ padding: '0.5rem 1.2rem', background: 'var(--primary)', color: 'white', borderRadius: '8px', fontSize: '0.85rem', fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}>
            Admin Login &rarr;
          </Link>
        </div>
      )}

      {error && (
        <div style={{ background: 'rgba(255,0,0,0.1)', border: '1px solid red', padding: '1rem', borderRadius: '8px', marginBottom: '2rem' }}>
          {error}
        </div>
      )}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', marginBottom: '2rem' }}>
        
        {/* Memory Gauge */}
        <div className="glass-panel" style={{ padding: '1rem 1.5rem', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '1rem', flex: '1 1 220px', minWidth: '220px' }}>
          {loading || !stats ? <p style={{ margin: 0 }}>Loading...</p> : (
            <>
              <div style={{ position: 'relative', width: '56px', height: '56px', flexShrink: 0 }}>
                <svg viewBox="0 0 36 36" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="3" />
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--primary)" strokeWidth="3" strokeDasharray={`${(stats.memory.used / stats.memory.total) * 97.4} 97.4`} strokeLinecap="round" />
                </svg>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700 }}>
                  {Math.round((stats.memory.used / stats.memory.total) * 100)}%
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Memory</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{formatBytes(stats.memory.used)}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>of {formatBytes(stats.memory.total)}</div>
              </div>
            </>
          )}
        </div>

        {/* CPU Gauge */}
        <div className="glass-panel" style={{ padding: '1rem 1.5rem', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '1rem', flex: '1 1 220px', minWidth: '220px' }}>
          {loading || !stats ? <p style={{ margin: 0 }}>Loading...</p> : (
            <>
              <div style={{ position: 'relative', width: '56px', height: '56px', flexShrink: 0 }}>
                <svg viewBox="0 0 36 36" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="3" />
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="#ec4899" strokeWidth="3" strokeDasharray={`${Math.min(stats.cpu.loadAvg[0] / stats.cpu.cores * 97.4, 97.4)} 97.4`} strokeLinecap={stats.cpu.loadAvg[0] === 0 ? "butt" : "round"} />
                </svg>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700 }}>
                  {Math.round(Math.min(stats.cpu.loadAvg[0] / stats.cpu.cores * 100, 100))}%
                </div>
              </div>
              <div style={{ minWidth: 0, overflow: 'hidden' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>CPU</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{stats.cpu.cores} Cores</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={stats.cpu.model}>{stats.cpu.model}</div>
              </div>
            </>
          )}
        </div>

        {/* Disk Gauge */}
        <div className="glass-panel" style={{ padding: '1rem 1.5rem', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '1rem', flex: '1 1 220px', minWidth: '220px' }}>
          {loading || !stats ? <p style={{ margin: 0 }}>Loading...</p> : stats.disk ? (
            <>
              <div style={{ position: 'relative', width: '56px', height: '56px', flexShrink: 0 }}>
                <svg viewBox="0 0 36 36" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="rgba(0,0,0,0.08)" strokeWidth="3" />
                  <circle cx="18" cy="18" r="15.5" fill="none" stroke="#10b981" strokeWidth="3" strokeDasharray={`${((stats.disk.total - stats.disk.available) / stats.disk.total) * 97.4} 97.4`} strokeLinecap="round" />
                </svg>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700 }}>
                  {Math.round(((stats.disk.total - stats.disk.available) / stats.disk.total) * 100)}%
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Disk</div>
                <div style={{ fontSize: '1.1rem', fontWeight: 700 }}>{formatBytes(stats.disk.total - stats.disk.available)}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>of {formatBytes(stats.disk.total)}</div>
              </div>
            </>
          ) : <p style={{ margin: 0 }}>No disk info</p>}
        </div>

        {/* Environment Mini */}
        <div className="glass-panel" style={{ padding: '1rem 1.5rem', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '1rem', flex: '1 1 220px', minWidth: '220px' }}>
          {loading || !stats ? <p style={{ margin: 0 }}>Loading...</p> : (
            <>
              <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(99,102,241,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Server size={22} color="#6366f1" />
              </div>
              <div style={{ fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                <div><span style={{ color: 'var(--text-muted)' }}>OS:</span> <strong>{stats.os.platform}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Node:</span> <strong>{stats.node.version}</strong></div>
                <div><span style={{ color: 'var(--text-muted)' }}>Up:</span> <strong>{Math.floor(stats.os.uptime / 3600)}h {Math.floor((stats.os.uptime % 3600) / 60)}m</strong></div>
              </div>
            </>
          )}
        </div>

        {/* Failed URLs Counter Card */}
        <div className="glass-panel" style={{ padding: '1rem 1.5rem', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '1rem', flex: '1 1 220px', minWidth: '220px', border: failedDownloads.length > 0 ? '1px solid rgba(239, 68, 68, 0.4)' : undefined, background: failedDownloads.length > 0 ? 'rgba(239, 68, 68, 0.04)' : undefined }}>
          <div style={{ width: '56px', height: '56px', borderRadius: '50%', background: failedDownloads.length > 0 ? 'rgba(239,68,68,0.15)' : 'rgba(34,197,94,0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            {failedDownloads.length > 0 ? <AlertTriangle size={24} color="#ef4444" /> : <CheckCircle2 size={24} color="#22c55e" />}
          </div>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Failed URLs</div>
            <div style={{ fontSize: '1.2rem', fontWeight: 700, color: failedDownloads.length > 0 ? '#ef4444' : 'var(--text-primary)' }}>{failedDownloads.length} {failedDownloads.length === 1 ? 'Error' : 'Errors'}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{failedDownloads.length > 0 ? 'Review & retry below' : 'All URLs healthy'}</div>
          </div>
        </div>

      </div>

      {/* Failed Downloads Hub (Visible to all admins) */}
      <div style={{ marginTop: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
          <h2 style={{ fontSize: '1.5rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <AlertTriangle size={24} color={failedDownloads.length > 0 ? '#ef4444' : 'var(--text-secondary)'} />
            Failed Downloads Hub
            {failedDownloads.length > 0 && (
              <span style={{ fontSize: '0.8rem', background: '#ef4444', color: 'white', padding: '2px 8px', borderRadius: '999px', fontWeight: 600 }}>
                {failedDownloads.length}
              </span>
            )}
          </h2>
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
              <p style={{ margin: '0 0 0.25rem 0', fontWeight: 600, color: 'var(--text-primary)' }}>No Failed Downloads</p>
              <p style={{ margin: 0, fontSize: '0.85rem' }}>When a user or admin downloads a URL that fails (e.g. DRM, login required, or age restriction), it is automatically saved here so you can review and retry it anytime.</p>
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

      {/* Successful Downloads Hub (Visible to all admins) */}
      <div style={{ marginTop: '2rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '1rem' }}>
          <h2 style={{ fontSize: '1.5rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <CheckCircle2 size={24} color={successfulDownloads.length > 0 ? '#22c55e' : 'var(--text-secondary)'} />
            Successful Downloads Log
            {successfulDownloads.length > 0 && (
              <span style={{ fontSize: '0.8rem', background: '#22c55e', color: 'white', padding: '2px 8px', borderRadius: '999px', fontWeight: 600 }}>
                {successfulDownloads.length}
              </span>
            )}
          </h2>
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
              <p style={{ margin: '0 0 0.25rem 0', fontWeight: 600, color: 'var(--text-primary)' }}>No Successful Downloads Logged</p>
              <p style={{ margin: 0, fontSize: '0.85rem' }}>Successfully downloaded URLs will appear here.</p>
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

      {hasAdminAccess && (
        <>
          <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <h3 style={{ margin: '0 0 8px 0' }}>Configuration</h3>
              <p style={{ margin: 0, color: 'var(--text-secondary)' }}>Manage your YouTube cookies, Discord webhook, and queue settings.</p>
            </div>
            <Link href="/settings" style={{
              display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 20px', 
              background: 'var(--primary)', color: '#fff', borderRadius: '8px', textDecoration: 'none', fontWeight: 500
            }}>
              <Settings size={18} />
              Go to Settings
            </Link>
          </div>

          <div style={{ marginTop: '2rem' }}>
            <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Branding & Communication</h2>
            <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
                
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Site Title</label>
                  <input 
                    type="text" 
                    value={siteTitle} 
                    onChange={e => setSiteTitle(e.target.value)}
                    style={{ padding: '0.7rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: '#111' }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Site Description</label>
                  <input 
                    type="text" 
                    value={siteDescription} 
                    onChange={e => setSiteDescription(e.target.value)}
                    placeholder="E.g. Modern Self-Hosted Media Library"
                    style={{ padding: '0.7rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: '#111' }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Primary Brand Color</label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input 
                      type="color" 
                      value={themeColor} 
                      onChange={e => setThemeColor(e.target.value)}
                      style={{ width: '45px', height: '42px', padding: 0, border: 'none', borderRadius: '8px', cursor: 'pointer', background: 'transparent' }}
                    />
                    <input 
                      type="text" 
                      value={themeColor} 
                      onChange={e => setThemeColor(e.target.value)}
                      style={{ flex: 1, padding: '0.7rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: '#111' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Global Announcement Banner</label>
                  <input 
                    type="text" 
                    value={announcementText} 
                    onChange={e => setAnnouncementText(e.target.value)}
                    placeholder="E.g. Server maintenance tonight! (Leave blank to hide banner)"
                    style={{ padding: '0.7rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: '#111' }}
                  />
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>HTTP Proxy URL for Downloader (Fixes IP Bans)</label>
                  <input 
                    type="text" 
                    value={proxyUrl} 
                    onChange={e => setProxyUrl(e.target.value)}
                    placeholder="E.g. http://user:pass@ip:port (Leave blank to disable proxy)"
                    style={{ padding: '0.7rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: '#111' }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', gridColumn: '1 / -1', marginTop: '0.5rem' }}>
                  <input 
                    type="checkbox" 
                    id="zoomEnhanceCheck"
                    checked={enableImageZoomEnhance} 
                    onChange={e => setEnableImageZoomEnhance(e.target.checked)}
                    style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                  />
                  <label htmlFor="zoomEnhanceCheck" style={{ fontSize: '0.95rem', fontWeight: 600, color: 'var(--foreground)', cursor: 'pointer' }}>
                    Enable Smart Image Zoom & Auto-Deblur (Removes blur and restores high-definition details when users zoom in)
                  </label>
                </div>

              </div>
              <button 
                onClick={saveBranding}
                disabled={savingBrand}
                style={{ marginTop: '1.5rem', padding: '0.7rem 1.5rem', borderRadius: '8px', border: 'none', background: 'var(--primary)', color: 'white', cursor: 'pointer', fontWeight: 500 }}
              >
                {savingBrand ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </div>

          {/* Cookie Manager */}
          <div style={{ marginTop: '2rem' }}>
            <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Cookie size={22} /> Cookie Manager
            </h2>
            <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px', marginBottom: '2rem' }}>
              <p style={{ margin: '0 0 1.5rem 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Upload Netscape-format cookie files (exported via browser extension like "Get cookies.txt") to enable authenticated downloading from Instagram, YouTube, TikTok, and TubiTV on the server.
              </p>

              {/* Status Row */}
              <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
                {(['instagram', 'youtube', 'tiktok', 'tubitv'] as const).map(p => {
                  const s = cookieStatus[p];
                  return (
                    <div key={p} style={{ flex: '1 1 180px', padding: '0.75rem 1rem', borderRadius: '8px', border: `1px solid ${s?.exists ? '#22c55e' : 'var(--border)'}`, background: s?.exists ? 'rgba(34,197,94,0.07)' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {s?.exists ? <CheckCircle2 size={16} color="#22c55e" /> : <XCircle size={16} color="var(--text-muted)" />}
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.85rem', textTransform: 'capitalize' }}>{p}</div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                            {s?.exists ? `${(s.size / 1024).toFixed(1)} KB · ${new Date(s.modified!).toLocaleDateString()}` : 'Not uploaded'}
                          </div>
                        </div>
                      </div>
                      {s?.exists && (
                        <button onClick={() => handleCookieDelete(p)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', padding: '4px' }} title="Delete">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Upload Form */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                  <label style={{ fontSize: '0.9rem', fontWeight: 500, whiteSpace: 'nowrap' }}>Platform:</label>
                  <select
                    value={cookiePlatform}
                    onChange={e => setCookiePlatform(e.target.value as any)}
                    style={{ padding: '0.5rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: '#111', fontSize: '0.9rem' }}
                  >
                    <option value="instagram">Instagram</option>
                    <option value="youtube">YouTube</option>
                    <option value="tiktok">TikTok</option>
                    <option value="tubitv">TubiTV</option>
                  </select>
                </div>
                <textarea
                  value={cookieContent}
                  onChange={e => setCookieContent(e.target.value)}
                  placeholder={`Paste your ${cookiePlatform} Netscape cookie file contents here...\n# Netscape HTTP Cookie File\n.${cookiePlatform}.com\tTRUE\t/\tTRUE\t...`}
                  rows={8}
                  style={{ padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: '#111', fontFamily: 'monospace', fontSize: '0.8rem', resize: 'vertical' }}
                />
                {cookieMsg && (
                  <div style={{ padding: '0.6rem 1rem', borderRadius: '8px', background: cookieMsg.type === 'success' ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)', color: cookieMsg.type === 'success' ? '#16a34a' : '#dc2626', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {cookieMsg.type === 'success' ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                    {cookieMsg.text}
                  </div>
                )}
                <button
                  onClick={handleCookieUpload}
                  disabled={cookieSaving || !cookieContent.trim()}
                  style={{ alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.7rem 1.5rem', borderRadius: '8px', border: 'none', background: 'var(--primary)', color: 'white', cursor: 'pointer', fontWeight: 500, opacity: cookieSaving ? 0.7 : 1 }}
                >
                  <Upload size={16} />
                  {cookieSaving ? 'Uploading...' : `Upload ${cookiePlatform} Cookies`}
                </button>
              </div>
            </div>
          </div>

        {/* Access Keys (Visible to all admins) */}
        <div style={{ marginTop: '2rem' }}>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Access Keys & Limits</h2>
          <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px', marginBottom: '2rem' }}>
            <p style={{ margin: '0 0 1.5rem 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              If you generate Access Keys, regular users MUST enter a key to download media. Admins bypass this.
            </p>
            
            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
              <input 
                type="text" 
                placeholder="Friend's Name" 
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
        </div>
      </>
      )}

      <div style={{ marginTop: '2rem' }}>
        <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Admin Tools</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.5rem' }}>
          
          {/* Integrity Scanner */}
          <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1rem', color: 'var(--text-secondary)' }}>
              <RefreshCw size={20} />
              <h3 style={{ margin: 0 }}>Library Scanner</h3>
            </div>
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

          {/* Logs Viewer */}
          <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1rem', color: 'var(--text-secondary)' }}>
              <Terminal size={20} />
              <h3 style={{ margin: 0 }}>Server Logs</h3>
            </div>
            <p style={{ margin: '0 0 1rem 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              View live background download logs and debug errors directly from the UI.
            </p>
            <button
              onClick={fetchLogs}
              style={{ padding: '0.6rem 1.2rem', borderRadius: '8px', border: 'none', background: 'var(--primary)', color: 'white', cursor: 'pointer', fontWeight: 500, width: '100%', display: 'flex', justifyContent: 'center', gap: '0.5rem' }}
            >
              Open Live Logs
            </button>
          </div>

        </div>
      </div>

      {hasSuperAdminAccess && (
        <div style={{ marginTop: '2rem' }}>
          <h2 style={{ fontSize: '1.5rem', marginBottom: '1rem' }}>Access Control</h2>
          <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '1rem', color: 'var(--text-secondary)' }}>
              <Users size={20} />
              <h3 style={{ margin: 0 }}>Admin Whitelist</h3>
            </div>
            <p style={{ margin: '0 0 1.5rem 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
              Users in this list can access the Admin Dashboard and change system settings via Google Login.
            </p>

            <div style={{ display: 'flex', gap: '1rem', marginBottom: '1.5rem' }}>
              <input 
                type="email" 
                placeholder="user@gmail.com" 
                value={newAdminEmail}
                onChange={e => setNewAdminEmail(e.target.value)}
                style={{ flex: 1, padding: '0.7rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: '#111' }}
              />
              <select 
                value={newAdminRole}
                onChange={e => setNewAdminRole(e.target.value)}
                style={{ padding: '0.7rem 1rem', borderRadius: '8px', border: '1px solid var(--border)', background: '#ffffff', color: '#111' }}
              >
                <option value="full">Full Admin</option>
                <option value="limited">Limited Admin</option>
              </select>
              <button 
                onClick={() => handleAdminAction('add', newAdminEmail, newAdminRole)}
                disabled={!newAdminEmail.includes('@')}
                style={{ padding: '0.7rem 1.5rem', borderRadius: '8px', border: 'none', background: 'var(--primary)', color: 'white', cursor: 'pointer', fontWeight: 500, display: 'flex', alignItems: 'center', gap: '8px' }}
              >
                <UserPlus size={18} />
                Add Admin
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {admins.map(admin => (
                <div key={admin.email} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.8rem 1rem', background: '#ffffff', borderRadius: '8px', border: '1px solid var(--border)' }}>
                  <span style={{ fontWeight: 500 }}>
                    {admin.email} 
                    {admin.role === 'super' && <span style={{ color: 'var(--primary)', fontSize: '0.8rem', marginLeft: '8px', fontWeight: 700 }}>(SUPER ADMIN)</span>}
                    {admin.role === 'full' && <span style={{ color: '#10b981', fontSize: '0.8rem', marginLeft: '8px', fontWeight: 700 }}>(FULL ADMIN)</span>}
                    {admin.role === 'limited' && <span style={{ color: '#f59e0b', fontSize: '0.8rem', marginLeft: '8px', fontWeight: 700 }}>(LIMITED ADMIN)</span>}
                  </span>
                  {admin.role !== 'super' && (
                    <button 
                      onClick={() => handleAdminAction('remove', admin.email)}
                      title="Remove Admin"
                      style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', display: 'flex', alignItems: 'center' }}
                    >
                      <UserMinus size={18} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* User Management System */}
      {hasAdminAccess && (
        <div style={{ marginTop: '2.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <h2 style={{ fontSize: '1.6rem', fontWeight: 800, margin: '0 0 0.35rem 0', color: 'var(--foreground)' }}>
                User Management & Roles
              </h2>
              <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
                Manage user permissions, assign roles, enforce Two-Factor Authentication, and oversee account access.
              </p>
            </div>

            <button
              onClick={() => setShowCreateUserModal(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '0.75rem 1.4rem',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                color: 'white',
                fontWeight: 700,
                fontSize: '0.9rem',
                border: 'none',
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(16, 185, 129, 0.25)'
              }}
            >
              <Plus size={18} />
              Create New User
            </button>
          </div>

          {/* User Metrics Summary */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '1rem',
            marginBottom: '1.5rem'
          }}>
            <div className="glass-panel" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                Total Accounts
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--foreground)' }}>
                {userStats.totalUsers || users.length}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                Admins & Staff
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#059669' }}>
                {(userStats.superAdmins || 0) + (userStats.admins || 0) + (userStats.moderators || 0)}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#3b82f6', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                2FA Protected
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#3b82f6' }}>
                {userStats.totpActive || users.filter(u => u.totpEnabled).length}
              </div>
            </div>

            <div className="glass-panel" style={{ padding: '1.25rem', borderRadius: '16px', border: '1px solid var(--border)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: userStats.suspended > 0 ? '#ef4444' : 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '6px' }}>
                Suspended
              </div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: userStats.suspended > 0 ? '#ef4444' : 'var(--foreground)' }}>
                {userStats.suspended || users.filter(u => u.status === 'suspended').length}
              </div>
            </div>
          </div>

          {/* Search & Filter Toolbar */}
          <div className="glass-panel" style={{ padding: '1.25rem 1.5rem', borderRadius: '18px', border: '1px solid var(--border)', marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
              
              {/* Search box */}
              <div style={{ position: 'relative', flex: '1 1 280px', minWidth: '240px' }}>
                <Search size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  placeholder="Filter users by email or name..."
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.75rem 1rem 0.75rem 2.6rem',
                    borderRadius: '12px',
                    border: '1.5px solid var(--border)',
                    background: '#ffffff',
                    color: '#0f172a',
                    fontSize: '0.9rem',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Role filter chips */}
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-secondary)', marginRight: '4px' }}>Role:</span>
                {[
                  { id: 'all', label: 'All' },
                  { id: 'super_admin', label: 'Super Admin' },
                  { id: 'admin', label: 'Admin' },
                  { id: 'moderator', label: 'Moderator' },
                  { id: 'vip', label: 'VIP' },
                  { id: 'user', label: 'User' },
                ].map(tab => (
                  <button
                    key={tab.id}
                    onClick={() => setUserRoleFilter(tab.id)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: userRoleFilter === tab.id ? '1.5px solid #059669' : '1px solid var(--border)',
                      background: userRoleFilter === tab.id ? '#ecfdf5' : '#ffffff',
                      color: userRoleFilter === tab.id ? '#059669' : 'var(--text-secondary)',
                      fontWeight: userRoleFilter === tab.id ? 700 : 500,
                      fontSize: '0.8rem',
                      cursor: 'pointer',
                      transition: 'all 0.15s'
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

            </div>
          </div>

          {/* User List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {users
              .filter(u => {
                const matchesQuery = !userSearchQuery || 
                  u.email.toLowerCase().includes(userSearchQuery.toLowerCase()) || 
                  (u.name && u.name.toLowerCase().includes(userSearchQuery.toLowerCase()));
                const matchesRole = userRoleFilter === 'all' || u.role === userRoleFilter || (userRoleFilter === 'user' && !u.role);
                return matchesQuery && matchesRole;
              })
              .map(u => {
                const isSuper = u.role === 'super_admin' || u.role === 'super';
                const isAdminRole = u.role === 'admin' || u.role === 'full';
                const isMod = u.role === 'moderator' || u.role === 'limited';
                const isVIP = u.role === 'vip';
                const isSuspended = u.status === 'suspended';

                return (
                  <div
                    key={u.email}
                    className="glass-panel"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '1.2rem 1.5rem',
                      background: '#ffffff',
                      borderRadius: '16px',
                      border: isSuspended ? '1.5px solid #fecaca' : '1px solid var(--border)',
                      flexWrap: 'wrap',
                      gap: '1rem',
                      boxShadow: '0 2px 8px rgba(0,0,0,0.02)'
                    }}
                  >
                    {/* User Identity Column */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', minWidth: '240px' }}>
                      <div style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '14px',
                        background: isSuper ? 'linear-gradient(135deg, #059669 0%, #10b981 100%)' : isAdminRole ? '#3b82f6' : isMod ? '#f59e0b' : '#64748b',
                        color: 'white',
                        fontWeight: 800,
                        fontSize: '1.1rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        position: 'relative',
                        flexShrink: 0
                      }}>
                        {u.name ? u.name.charAt(0).toUpperCase() : u.email.charAt(0).toUpperCase()}
                        {/* Status dot */}
                        <div style={{
                          position: 'absolute',
                          bottom: '-2px',
                          right: '-2px',
                          width: '12px',
                          height: '12px',
                          borderRadius: '50%',
                          background: isSuspended ? '#ef4444' : '#10b981',
                          border: '2px solid #ffffff'
                        }} title={isSuspended ? 'Suspended' : 'Active'} />
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.95rem', color: isSuspended ? '#94a3b8' : 'var(--foreground)' }}>
                            {u.email}
                          </span>
                          {u.name && (
                            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>({u.name})</span>
                          )}
                          {isSuspended && (
                            <span style={{ padding: '2px 8px', borderRadius: '6px', background: '#fee2e2', color: '#b91c1c', fontSize: '0.7rem', fontWeight: 800 }}>
                              SUSPENDED
                            </span>
                          )}
                        </div>

                        {/* Badges / Meta */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '0.75rem', color: 'var(--text-secondary)', flexWrap: 'wrap' }}>
                          <span>
                            Joined: {new Date(u.createdAt || Date.now()).toLocaleDateString()}
                          </span>
                          {u.lastLoginAt && (
                            <span>• Last Login: {new Date(u.lastLoginAt).toLocaleDateString()}</span>
                          )}
                          <span>
                            • Quota: {u.storageQuotaGb < 0 ? 'Unlimited' : `${u.storageQuotaGb || 25} GB`}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Role & 2FA Controls */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                      
                      {/* Role Selector */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Role</span>
                        <select
                          value={u.role || 'user'}
                          disabled={isSuper && !isSuperAdmin}
                          onChange={(e) => handleUserAction('update_role', u.email, e.target.value)}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '8px',
                            border: '1.5px solid var(--border)',
                            background: '#ffffff',
                            fontWeight: 700,
                            fontSize: '0.8rem',
                            color: isSuper ? '#059669' : isAdminRole ? '#2563eb' : isMod ? '#d97706' : '#334155',
                            cursor: 'pointer'
                          }}
                        >
                          <option value="super_admin">Super Admin</option>
                          <option value="admin">Full Admin</option>
                          <option value="moderator">Moderator</option>
                          <option value="vip">VIP User</option>
                          <option value="user">Standard User</option>
                        </select>
                      </div>

                      {/* 2FA Badge & Actions */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Two-Factor (2FA)</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 10px',
                            borderRadius: '8px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            background: u.totpEnabled ? '#ecfdf5' : u.totpRequired ? '#fffbeb' : '#f1f5f9',
                            color: u.totpEnabled ? '#059669' : u.totpRequired ? '#d97706' : '#64748b',
                            border: '1px solid ' + (u.totpEnabled ? '#a7f3d0' : u.totpRequired ? '#fde68a' : '#e2e8f0')
                          }}>
                            <Shield size={12} />
                            {u.totpEnabled ? 'Active' : u.totpRequired ? 'Required' : 'Optional'}
                          </span>

                          {u.totpEnabled && (
                            <button
                              onClick={() => handleUserAction('reset_2fa', u.email)}
                              style={{
                                padding: '4px 8px',
                                borderRadius: '6px',
                                border: '1px solid #fde68a',
                                background: '#fffbeb',
                                color: '#d97706',
                                fontSize: '0.75rem',
                                fontWeight: 600,
                                cursor: 'pointer'
                              }}
                              title="Reset 2FA if user lost their phone/authenticator"
                            >
                              Reset 2FA
                            </button>
                          )}

                          <button
                            onClick={() => handleUserAction('toggle_2fa_required', u.email)}
                            style={{
                              padding: '4px 8px',
                              borderRadius: '6px',
                              border: '1px solid var(--border)',
                              background: '#ffffff',
                              color: u.totpRequired ? '#64748b' : '#059669',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            {u.totpRequired ? 'Make Optional' : 'Enforce 2FA'}
                          </button>
                        </div>
                      </div>

                      {/* Quota Button */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>Storage</span>
                        <button
                          onClick={() => handleUserAction('update_quota', u.email, u.storageQuotaGb)}
                          style={{
                            padding: '5px 10px',
                            borderRadius: '8px',
                            border: '1px solid var(--border)',
                            background: '#ffffff',
                            color: 'var(--foreground)',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                          title="Click to update storage quota"
                        >
                          {u.storageQuotaGb < 0 ? 'Unlimited' : `${u.storageQuotaGb || 25} GB`}
                        </button>
                      </div>

                      {/* Other Account Operations */}
                      {!isSuper && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '16px' }}>
                          <button
                            onClick={() => handleUserAction('toggle_status', u.email)}
                            style={{
                              padding: '6px 10px',
                              borderRadius: '8px',
                              border: '1px solid ' + (isSuspended ? '#10b981' : '#fecaca'),
                              background: isSuspended ? '#ecfdf5' : '#fee2e2',
                              color: isSuspended ? '#059669' : '#b91c1c',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            {isSuspended ? 'Activate' : 'Suspend'}
                          </button>

                          <button
                            onClick={() => handleUserAction('change_email', u.email)}
                            style={{
                              padding: '6px 10px',
                              borderRadius: '8px',
                              border: '1px solid var(--border)',
                              background: '#ffffff',
                              color: 'var(--text-secondary)',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              cursor: 'pointer'
                            }}
                          >
                            Email
                          </button>

                          <button
                            onClick={() => handleUserAction('delete_user', u.email)}
                            style={{
                              padding: '6px 8px',
                              borderRadius: '8px',
                              border: 'none',
                              background: 'transparent',
                              color: '#ef4444',
                              cursor: 'pointer'
                            }}
                            title="Delete User"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      )}

                    </div>

                  </div>
                );
              })}

            {users.length === 0 && (
              <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                No registered accounts found.
              </div>
            )}
          </div>
        </div>
      )}

      {/* CREATE USER MODAL */}
      {showCreateUserModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          background: 'rgba(0, 0, 0, 0.6)',
          backdropFilter: 'blur(4px)',
          zIndex: 10000,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem'
        }}>
          <div style={{
            background: '#ffffff',
            borderRadius: '24px',
            width: '100%',
            maxWidth: '480px',
            padding: '2rem',
            boxShadow: '0 25px 60px rgba(0, 0, 0, 0.15)',
            border: '1px solid #e2e8f0'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.3rem', fontWeight: 800, color: '#0f172a' }}>
                Create New User
              </h3>
              <button
                onClick={() => setShowCreateUserModal(false)}
                style={{ background: 'transparent', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateUser}>
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Email Address *
                </label>
                <input
                  type="email"
                  required
                  placeholder="user@example.com"
                  value={newUserData.email}
                  onChange={(e) => setNewUserData({ ...newUserData, email: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.75rem 1rem',
                    borderRadius: '12px',
                    border: '1.5px solid #e2e8f0',
                    fontSize: '0.9rem',
                    boxSizing: 'border-box',
                    outline: 'none'
                  }}
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Full Name (Optional)
                </label>
                <input
                  type="text"
                  placeholder="John Doe"
                  value={newUserData.name}
                  onChange={(e) => setNewUserData({ ...newUserData, name: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '0.75rem 1rem',
                    borderRadius: '12px',
                    border: '1.5px solid #e2e8f0',
                    fontSize: '0.9rem',
                    boxSizing: 'border-box',
                    outline: 'none'
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Role
                  </label>
                  <select
                    value={newUserData.role}
                    onChange={(e) => setNewUserData({ ...newUserData, role: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '0.75rem 1rem',
                      borderRadius: '12px',
                      border: '1.5px solid #e2e8f0',
                      fontSize: '0.9rem',
                      boxSizing: 'border-box',
                      background: '#ffffff'
                    }}
                  >
                    <option value="user">Standard User</option>
                    <option value="vip">VIP User</option>
                    <option value="moderator">Moderator</option>
                    <option value="admin">Full Admin</option>
                    {isSuperAdmin && <option value="super_admin">Super Admin</option>}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Storage Quota (GB)
                  </label>
                  <input
                    type="number"
                    value={newUserData.storageQuotaGb}
                    onChange={(e) => setNewUserData({ ...newUserData, storageQuotaGb: parseInt(e.target.value) || 25 })}
                    style={{
                      width: '100%',
                      padding: '0.75rem 1rem',
                      borderRadius: '12px',
                      border: '1.5px solid #e2e8f0',
                      fontSize: '0.9rem',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '1.5rem', padding: '10px 14px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                <input
                  type="checkbox"
                  id="req2fa"
                  checked={newUserData.totpRequired}
                  onChange={(e) => setNewUserData({ ...newUserData, totpRequired: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: '#059669', cursor: 'pointer' }}
                />
                <label htmlFor="req2fa" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
                  Require Two-Factor Authentication (2FA) on login
                </label>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowCreateUserModal(false)}
                  style={{
                    flex: 1,
                    padding: '0.75rem',
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    background: '#ffffff',
                    color: '#64748b',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  style={{
                    flex: 1,
                    padding: '0.75rem',
                    borderRadius: '12px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                    color: 'white',
                    fontWeight: 700,
                    cursor: creatingUser ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 14px rgba(16, 185, 129, 0.25)'
                  }}
                >
                  {creatingUser ? 'Creating...' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Logs Modal */}
      {showLogs && (
        <div style={{ position: 'fixed', top: 0, left: 0, width: '100%', height: '100%', background: 'rgba(0,0,0,0.8)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
          <div style={{ background: '#1e1e1e', width: '100%', maxWidth: '800px', height: '80vh', borderRadius: '12px', display: 'flex', flexDirection: 'column', border: '1px solid #333', boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}>
            <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid #333', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, color: 'white', display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Terminal size={18} /> Server Logs (Last 200 events)</h3>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button onClick={fetchLogs} style={{ padding: '0.4rem 0.8rem', background: 'transparent', color: 'white', border: '1px solid #555', borderRadius: '4px', cursor: 'pointer' }}>Refresh</button>
                <button onClick={() => setShowLogs(false)} style={{ background: 'transparent', color: 'white', border: 'none', cursor: 'pointer' }}><X size={24} /></button>
              </div>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '1rem', fontFamily: 'monospace', fontSize: '0.9rem', display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {logs.length === 0 ? <span style={{ color: '#888' }}>No logs available.</span> : logs.map((log, i) => (
                <div key={i} style={{ color: log.type === 'error' ? '#ef4444' : log.type === 'warn' ? '#eab308' : '#a3a3a3' }}>
                  <span style={{ color: '#666', marginRight: '8px' }}>[{new Date(log.timestamp).toLocaleTimeString()}]</span>
                  {log.message}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
