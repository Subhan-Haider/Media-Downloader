'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import cookieStyles from './cookie-manager.module.css';
import { 
  ShieldAlert, Shield, Server, HardDrive, Cpu, Activity, Settings, 
  RefreshCw, Terminal, Trash2, X, Users, UserPlus, Palette, Edit2, 
  Check, Pause, Play, Unlock, Cookie, Upload, CheckCircle2, XCircle, 
  AlertTriangle, RotateCcw, ExternalLink, Copy, Search, Key, Ban, 
  UserCheck, Lock, Plus, User, ChevronRight, Layers, FileText
} from 'lucide-react';

export default function AdminDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'users' | 'metrics' | 'cookies' | 'queue' | 'settings'>('users');
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Auth / Role State
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [userRole, setUserRole] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);

  // User Management State
  const [users, setUsers] = useState<any[]>([]);
  const [userStats, setUserStats] = useState<any>({ totalUsers: 0, superAdmins: 0, admins: 0, moderators: 0, totpActive: 0, suspended: 0 });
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

  // Access Keys State
  const [accessKeys, setAccessKeys] = useState<any[]>([]);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyMaxGb, setNewKeyMaxGb] = useState(5);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editKeyName, setEditKeyName] = useState('');
  const [editKeyMaxGb, setEditKeyMaxGb] = useState(5);

  // Cookies State
  const [cookieStatus, setCookieStatus] = useState<Record<string, { exists: boolean; size: number; modified?: string; issue?: string }>>({});
  const [cookiePlatform, setCookiePlatform] = useState<'instagram' | 'youtube' | 'tubitv' | 'tiktok'>('instagram');
  const [cookieContent, setCookieContent] = useState('');
  const [cookieSaving, setCookieSaving] = useState(false);
  const [cookieStatusLoading, setCookieStatusLoading] = useState(false);
  const [cookieStatusError, setCookieStatusError] = useState(false);
  const [cookieMsg, setCookieMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Failed & Successful Downloads State
  const [failedDownloads, setFailedDownloads] = useState<any[]>([]);
  const [retryingIds, setRetryingIds] = useState<Record<string, boolean>>({});
  const [isRetryingAll, setIsRetryingAll] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [failedMsg, setFailedMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [successfulDownloads, setSuccessfulDownloads] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // System Tools State
  const [scanResult, setScanResult] = useState<any>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [logs, setLogs] = useState<any[]>([]);
  const [showLogs, setShowLogs] = useState(false);

  // Site Settings State
  const [themeColor, setThemeColor] = useState('#059669');
  const [siteTitle, setSiteTitle] = useState('MediaLoad');
  const [siteDescription, setSiteDescription] = useState('Universal high-fidelity media saver');
  const [announcementText, setAnnouncementText] = useState('');
  const [proxyUrl, setProxyUrl] = useState('');
  const [enableWatermark, setEnableWatermark] = useState(true);
  const [enableImageZoomEnhance, setEnableImageZoomEnhance] = useState(true);
  const savedDownloadPreferences = useRef({ enableWatermark: true, enableImageZoomEnhance: true });
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSavedMsg, setSettingsSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    fetchAuth();
  }, []);

  const fetchAuth = async () => {
    try {
      const res = await fetch('/api/auth/me');
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        const adminAccess = !!data.isAdmin || !!data.isSuperAdmin || data.role === 'admin' || data.role === 'super_admin' || data.role === 'moderator';
        if (!adminAccess) {
          setIsAdmin(false);
          setIsSuperAdmin(false);
          setAuthLoaded(true);
          router.replace('/');
          return;
        }

        setIsAdmin(!!data.isAdmin);
        setIsSuperAdmin(!!data.isSuperAdmin);
        setUserRole(data.role || (data.isAdmin ? 'admin' : null));
        setAuthEmail(data.email || null);

        // Fetch administrative data only if authorized
        fetchStats();
        fetchUsers();
        fetchKeys();
        fetchCookieStatus();
        fetchFailedDownloads();
        fetchSuccessfulDownloads();
        fetchSettings();
      } else {
        router.replace('/');
      }
    } catch (e) {
      console.error('Failed to fetch auth state:', e);
      router.replace('/');
    } finally {
      setAuthLoaded(true);
    }
  };

  useEffect(() => {
    if (!isAdmin && !isSuperAdmin) return;
    const interval = setInterval(() => {
      fetchStats();
      fetchFailedDownloads();
    }, 8000);
    return () => clearInterval(interval);
  }, [isAdmin, isSuperAdmin]);

  const fetchStats = async () => {
    try {
      const res = await fetch('/api/admin/stats');
      if (res.ok) {
        const json = await res.json().catch(() => ({}));
        setStats(json.data);
        setError(null);
      }
    } catch (err) {
      // Ignore background refresh aborts
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/admin/users');
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
        if (data.stats) setUserStats(data.stats);
      }
    } catch (e) {}
  };

  const fetchKeys = async () => {
    try {
      const res = await fetch('/api/admin/keys');
      if (res.ok) {
        const data = await res.json();
        setAccessKeys(data.keys || []);
      }
    } catch (e) {}
  };

  const fetchCookieStatus = async () => {
    setCookieStatusLoading(true);
    setCookieStatusError(false);
    try {
      const res = await fetch('/api/admin/cookies', { cache: 'no-store' });
      if (!res.ok) throw new Error('Could not load cookie status');
      const data = await res.json();
      if (!data.status) throw new Error('Cookie status was missing');
      setCookieStatus(data.status);
    } catch {
      setCookieStatusError(true);
    } finally {
      setCookieStatusLoading(false);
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

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings');
      if (res.ok) {
        const data = await res.json();
        if (data.settings) {
          savedDownloadPreferences.current = {
            enableWatermark: data.settings.enableWatermark !== false,
            enableImageZoomEnhance: data.settings.enableImageZoomEnhance !== false,
          };
          if (data.settings.themeColor) setThemeColor(data.settings.themeColor);
          if (data.settings.siteTitle) setSiteTitle(data.settings.siteTitle);
          if (data.settings.siteDescription) setSiteDescription(data.settings.siteDescription);
          if (data.settings.announcementText !== undefined) setAnnouncementText(data.settings.announcementText);
          if (data.settings.proxyUrl !== undefined) setProxyUrl(data.settings.proxyUrl);
          if (data.settings.enableWatermark !== undefined) setEnableWatermark(data.settings.enableWatermark);
          if (data.settings.enableImageZoomEnhance !== undefined) setEnableImageZoomEnhance(!!data.settings.enableImageZoomEnhance);
        }
      }
    } catch (e) {}
  };

  const formatBytes = (bytes: number, decimals = 2) => {
    if (!bytes || bytes === 0) return '0 Bytes';
    const k = 1024;
    const dm = decimals < 0 ? 0 : decimals;
    const sizes = ['Bytes', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i];
  };

  // User Actions
  const handleUserAction = async (action: string, email: string, extraData?: any) => {
    if (action === 'delete_user' && !confirm(`Permanently delete user ${email}?`)) return;
    if (action === 'disable_2fa' && !confirm(`Disable 2FA for ${email}? They will be able to sign in without an authenticator code.`)) return;
    if (action === 'enable_2fa' && !confirm(`Enable and require 2FA for ${email}?`)) return;
    if (action === 'reset_2fa' && !confirm(`Reset 2FA for ${email}? This will invalidate their current keys/backup codes and require a new setup on next login.`)) return;

    let role = undefined;
    let storageQuotaGb = undefined;
    let newEmail = undefined;

    if (action === 'update_role') role = extraData;
    if (action === 'update_quota') {
      const q = prompt(`Enter storage quota in GB for ${email}:`, String(extraData ?? 25));
      if (q === null) return;
      storageQuotaGb = parseInt(q);
    }
    if (action === 'change_email') {
      newEmail = prompt(`Enter new email for ${email}:`);
      if (!newEmail || !newEmail.includes('@')) return;
    }

    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, email, role, newEmail, storageQuotaGb })
      });
      const data = await res.json();
      if (data.error) alert(data.error);
      else fetchUsers();
    } catch (e) {
      alert('Failed to execute user action');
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
      }
    } catch (e) {
      alert('Failed to create user');
    } finally {
      setCreatingUser(false);
    }
  };

  // Access Key Actions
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

  // Cookie Actions
  const handleCookieUpload = async () => {
    if (!cookieContent.trim()) {
      setCookieMsg({ type: 'error', text: 'Cookie content cannot be empty.' });
      return;
    }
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
      else {
        setCookieMsg({ type: 'success', text: data.message || 'Cookies updated successfully!' });
        setCookieContent('');
        fetchCookieStatus();
      }
    } catch (e: any) {
      setCookieMsg({ type: 'error', text: e.message || 'Upload failed' });
    } finally {
      setCookieSaving(false);
    }
  };

  const handleCookieDelete = async (platform: string) => {
    if (!confirm(`Delete ${platform} cookies from server?`)) return;
    try {
      const res = await fetch('/api/admin/cookies', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform })
      });
      const data = await res.json();
      if (data.error) alert(data.error);
      else fetchCookieStatus();
    } catch (e) {
      alert('Failed to delete cookies');
    }
  };

  // System / Logs Actions
  const handleScan = async () => {
    setIsScanning(true);
    try {
      const res = await fetch('/api/admin/scan');
      const data = await res.json();
      setScanResult(data);
    } catch (e) {
      alert('Failed to scan library');
    } finally {
      setIsScanning(false);
    }
  };

  const handleClean = async (action: 'clean_orphans' | 'remove_missing') => {
    try {
      const res = await fetch('/api/admin/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action })
      });
      const data = await res.json();
      alert(`Cleaned ${data.cleanedCount || 0} items successfully.`);
      handleScan();
    } catch (e) {
      alert('Failed to process clean action');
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

  // Failed Download Actions
  const handleRetryFailed = async (id: string, url: string) => {
    setRetryingIds(prev => ({ ...prev, [id]: true }));
    try {
      const res = await fetch('/api/admin/failed-downloads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'retry', id, url })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setFailedMsg({ type: 'success', text: `Retry queued for: ${url.length > 50 ? url.substring(0, 50) + '...' : url}` });
        setTimeout(() => setFailedMsg(null), 4000);
        fetchFailedDownloads();
      } else {
        setFailedMsg({ type: 'error', text: data?.error || `The retry request returned HTTP ${res.status} without a queue result.` });
      }
    } catch (e) {
      setFailedMsg({ type: 'error', text: 'Could not connect to the server to retry the download.' });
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
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        setFailedMsg({ type: 'success', text: data.message });
        setTimeout(() => setFailedMsg(null), 4000);
      } else {
        setFailedMsg({ type: 'error', text: data?.error || `The retry request returned HTTP ${res.status} without a queue result.` });
      }
      fetchFailedDownloads();
    } catch (e) {
      setFailedMsg({ type: 'error', text: 'Error retrying all' });
    } finally {
      setIsRetryingAll(false);
    }
  };

  const handleDeleteFailed = async (id: string) => {
    try {
      await fetch('/api/admin/failed-downloads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete', id })
      });
      setFailedDownloads(prev => prev.filter(f => f.id !== id));
    } catch (e) {}
  };

  const handleClearAllFailed = async () => {
    if (failedDownloads.length === 0) return;
    if (!confirm('Clear all failed downloads history?')) return;
    try {
      await fetch('/api/admin/failed-downloads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear' })
      });
      setFailedDownloads([]);
    } catch (e) {}
  };

  const handleCopyUrl = (url: string) => {
    navigator.clipboard.writeText(url);
    setCopiedUrl(url);
    setTimeout(() => setCopiedUrl(null), 2000);
  };

  const saveSettings = async () => {
    setSavingSettings(true);
    try {
      const previous = savedDownloadPreferences.current;
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          settings: {
            themeColor,
            siteTitle,
            siteDescription,
            announcementText,
            proxyUrl,
            ...(previous.enableWatermark !== enableWatermark && { enableWatermark }),
            ...(previous.enableImageZoomEnhance !== enableImageZoomEnhance && { enableImageZoomEnhance }),
          }
        })
      });
      const data = await response.json();
      if (!response.ok || !data.success) throw new Error(data.error || 'Could not save settings.');
      savedDownloadPreferences.current = {
        enableWatermark: data.settings.enableWatermark !== false,
        enableImageZoomEnhance: data.settings.enableImageZoomEnhance !== false,
      };
      setEnableWatermark(savedDownloadPreferences.current.enableWatermark);
      setEnableImageZoomEnhance(savedDownloadPreferences.current.enableImageZoomEnhance);
      setSettingsSavedMsg('Settings saved successfully!');
      setTimeout(() => setSettingsSavedMsg(null), 3000);
    } catch (e) {
      alert('Failed to save settings');
    } finally {
      setSavingSettings(false);
    }
  };

  // Filtered users
  const filteredUsers = users.filter(u => {
    const matchesSearch = !userSearchQuery || 
      u.email.toLowerCase().includes(userSearchQuery.toLowerCase()) || 
      (u.name && u.name.toLowerCase().includes(userSearchQuery.toLowerCase()));
    const matchesRole = userRoleFilter === 'all' || u.role === userRoleFilter;
    return matchesSearch && matchesRole;
  });

  const hasAdminAccess = isAdmin || isSuperAdmin;

  if (!authLoaded) {
    return (
      <div style={{ display: 'flex', minHeight: '60vh', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ width: 36, height: 36, border: '3px solid #e2e8f0', borderTopColor: '#059669', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
        <p style={{ color: '#64748b', fontSize: '0.95rem' }}>Verifying administrative privileges...</p>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (!hasAdminAccess) {
    return (
      <div style={{ display: 'flex', minHeight: '70vh', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
        <div style={{ maxWidth: 440, width: '100%', textAlign: 'center', background: '#fff', border: '1px solid #fee2e2', borderRadius: 16, padding: '2.5rem 2rem', boxShadow: '0 10px 25px -5px rgba(239, 68, 68, 0.1)' }}>
          <div style={{ width: 56, height: 56, borderRadius: '50%', background: '#fef2f2', color: '#dc2626', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
            <ShieldAlert size={32} />
          </div>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: '#0f172a', marginBottom: '0.5rem' }}>Access Denied</h2>
          <p style={{ color: '#64748b', fontSize: '0.9rem', lineHeight: 1.5, marginBottom: '1.5rem' }}>
            This command center is restricted to authorized administrative personnel only. Your account is not authorized to access this section.
          </p>
          <Link href="/" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', padding: '0.75rem 1.5rem', background: '#0f172a', color: '#fff', borderRadius: 10, fontSize: '0.9rem', fontWeight: 600, textDecoration: 'none' }}>
            Return to Safety
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <style>{`
        .admin-wrap {
          min-height: calc(100vh - 68px);
          background: #ffffff;
          padding: clamp(2.25rem, 3.5vw, 3.25rem) clamp(1rem, 3vw, 2rem) 4rem;
          color: #0f172a;
        }
        .admin-container {
          max-width: 1180px;
          margin: 0 auto;
        }

        /* ── Top Header ── */
        .admin-header {
          background: #fff;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          margin-bottom: 1.75rem;
          box-shadow: 0 4px 14px rgba(15, 23, 42, 0.04);
        }
        .admin-top-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 1rem;
          padding: clamp(1rem, 3vw, 1.65rem);
          background: #101c2c;
          border-radius: 13px 13px 0 0;
        }
        .admin-heading, .admin-header-actions {
          display: flex;
          align-items: center;
          gap: 0.8rem;
          min-width: 0;
        }
        .admin-header-actions {
          flex-wrap: wrap;
          max-width: 100%;
        }
        .admin-badge-icon {
          width: 46px;
          height: 46px;
          border-radius: 12px;
          background: #20384b;
          color: #9de9d1;
          display: grid;
          place-items: center;
          flex: none;
        }
        .admin-title {
          font-size: clamp(1.4rem, 3vw, 2rem);
          font-weight: 800;
          letter-spacing: -0.04em;
          color: #f8fafc;
          margin: 0;
          line-height: 1.15;
        }
        .admin-account {
          display: flex;
          flex-direction: column;
          min-width: 0;
          gap: 0.15rem;
        }
        .admin-account-role {
          color: #9de9d1;
          font-size: 0.72rem;
          font-weight: 750;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        .admin-account-email {
          font-size: 0.83rem;
          color: #cbd5e1;
          overflow-wrap: anywhere;
        }
        .admin-header-actions .btn-outline-sm {
          min-height: 44px;
          border-color: #4a5c70;
          background: #203044;
          color: #f8fafc;
        }
        .admin-header-actions .btn-outline-sm:hover {
          background: #31465e;
          border-color: #7890a9;
        }
        .admin-tabs-nav {
          display: flex;
          flex-wrap: wrap;
          gap: 0 0.65rem;
          padding: 0 1rem;
        }
        .tab-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 0.45rem;
          min-height: 48px;
          padding: 0.55rem 0.65rem;
          border: 0;
          border-bottom: 3px solid transparent;
          background: transparent;
          color: #475569;
          font-size: 0.85rem;
          font-weight: 650;
          cursor: pointer;
          white-space: nowrap;
        }
        .tab-btn:hover {
          color: #0f172a;
          background: #f1f5f9;
        }
        .tab-btn.active {
          background: #f0faf6;
          color: #065f46;
          border-bottom-color: #047857;
          font-weight: 750;
        }
        .tab-btn:focus-visible {
          outline: 2px solid #047857;
          outline-offset: -3px;
        }
        .admin-header-actions a:focus-visible {
          outline: 2px solid #9de9d1;
          outline-offset: 2px;
        }
        @media (max-width: 600px) {
          .admin-header-actions {
            width: 100%;
            justify-content: space-between;
          }
          .admin-account {
            flex: 1 1 8rem;
          }
          .admin-tabs-nav {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            padding: 0.4rem;
            gap: 0.25rem;
          }
          .tab-btn {
            flex-wrap: wrap;
            justify-content: flex-start;
            text-align: left;
            white-space: normal;
          }
        }
        .tab-badge {
          padding: 0.15rem 0.45rem;
          border-radius: 9999px;
          font-size: 0.72rem;
          font-weight: 750;
          background: #e2e8f0;
          color: #475569;
        }
        .tab-btn.active .tab-badge {
          background: rgba(16, 185, 129, 0.15);
          color: #059669;
        }
        .tab-badge.danger {
          background: #fef2f2;
          color: #ef4444;
        }

        /* ── Cards & Containers ── */
        .admin-card {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 18px;
          padding: clamp(1.15rem, 2.5vw, 1.75rem);
          margin-bottom: 1.5rem;
          box-shadow: 0 2px 8px rgba(15, 23, 42, 0.03);
        }
        .admin-card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 1.25rem;
          flex-wrap: wrap;
          gap: 0.75rem;
        }
        .card-title-wrap {
          display: flex;
          align-items: center;
          gap: 0.65rem;
        }
        .card-icon-pill {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          background: rgba(16, 185, 129, 0.09);
          color: #059669;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .card-title {
          font-size: 1.15rem;
          font-weight: 750;
          color: #0f172a;
          margin: 0;
        }
        .card-sub {
          font-size: 0.82rem;
          color: #64748b;
          margin: 0.15rem 0 0 0;
        }

        /* ── Metric Summary Tiles ── */
        .metrics-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 1rem;
          margin-bottom: 1.5rem;
        }
        .metric-tile {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          padding: 1.15rem 1.25rem;
          display: flex;
          align-items: center;
          gap: 1rem;
          box-shadow: 0 1px 4px rgba(15, 23, 42, 0.02);
        }
        .metric-tile-icon {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .metric-tile-val {
          font-size: 1.45rem;
          font-weight: 800;
          color: #0f172a;
          line-height: 1.1;
        }
        .metric-tile-label {
          font-size: 0.78rem;
          font-weight: 600;
          color: #64748b;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          margin-top: 0.2rem;
        }

        /* ── Action buttons & Inputs ── */
        .btn-emerald {
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          padding: 0.6rem 1.15rem;
          border-radius: 10px;
          background: #10b981;
          color: white;
          font-size: 0.86rem;
          font-weight: 650;
          border: none;
          cursor: pointer;
          transition: all 0.18s ease;
          text-decoration: none;
        }
        .btn-emerald:hover {
          background: #059669;
          transform: translateY(-1px);
        }
        .btn-outline-sm {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          padding: 0.45rem 0.85rem;
          border-radius: 8px;
          background: white;
          border: 1px solid #cbd5e1;
          color: #334155;
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .btn-outline-sm:hover {
          background: #f8fafc;
          border-color: #94a3b8;
          color: #0f172a;
        }
        .btn-danger-sm {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          padding: 0.45rem 0.85rem;
          border-radius: 8px;
          background: white;
          border: 1px solid #fecaca;
          color: #dc2626;
          font-size: 0.8rem;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .btn-danger-sm:hover {
          background: #fef2f2;
          border-color: #f87171;
        }

        /* ── Search & Filter Bars ── */
        .filter-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 1.25rem;
          gap: 0.75rem;
          flex-wrap: wrap;
        }
        .search-box {
          position: relative;
          flex: 1 1 240px;
          max-width: 420px;
        }
        .search-icon {
          position: absolute;
          left: 12px;
          top: 50%;
          transform: translateY(-50%);
          color: #94a3b8;
          pointer-events: none;
        }
        .search-input {
          width: 100%;
          padding: 0.65rem 1rem 0.65rem 2.4rem;
          border-radius: 11px;
          border: 1.5px solid #e2e8f0;
          background: #f8fafc;
          font-size: 0.88rem;
          color: #0f172a;
          outline: none;
          transition: all 0.18s ease;
        }
        .search-input:focus {
          border-color: #10b981;
          background: white;
          box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.12);
        }

        .role-filters {
          display: flex;
          gap: 0.35rem;
          flex-wrap: wrap;
        }
        .role-chip {
          padding: 0.35rem 0.75rem;
          border-radius: 9999px;
          font-size: 0.78rem;
          font-weight: 600;
          border: 1px solid #e2e8f0;
          background: white;
          color: #64748b;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .role-chip.active {
          background: #0f172a;
          color: white;
          border-color: #0f172a;
        }

        /* ── Responsive Table & Mobile Cards ── */
        .desktop-table {
          width: 100%;
          border-collapse: separate;
          border-spacing: 0;
          font-size: 0.86rem;
        }
        .desktop-table th {
          text-align: left;
          padding: 0.75rem 1rem;
          font-size: 0.75rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          color: #64748b;
          border-bottom: 1.5px solid #e2e8f0;
          background: #f8fafc;
        }
        .desktop-table th:first-child { border-top-left-radius: 10px; }
        .desktop-table th:last-child { border-top-right-radius: 10px; }
        .desktop-table td {
          padding: 0.95rem 1rem;
          border-bottom: 1px solid #f1f5f9;
          vertical-align: middle;
        }
        .desktop-table tr:hover td {
          background: #f8fafc;
        }

        /* Mobile cards view (hidden on desktop) */
        .mobile-cards-wrap {
          display: none;
          flex-direction: column;
          gap: 0.85rem;
        }
        .mobile-card {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          padding: 1.1rem;
          display: flex;
          flex-direction: column;
          gap: 0.75rem;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.03);
        }
        .mobile-card-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 0.5rem;
        }
        .mobile-card-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 0.84rem;
          padding-top: 0.35rem;
          border-top: 1px solid #f8fafc;
        }
        .mobile-card-actions {
          display: flex;
          gap: 0.45rem;
          margin-top: 0.35rem;
          flex-wrap: wrap;
        }

        /* Badge Pills */
        .badge-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.3rem;
          padding: 0.2rem 0.6rem;
          border-radius: 9999px;
          font-size: 0.74rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.03em;
        }
        .badge-pill.super_admin { background: #fef2f2; color: #dc2626; border: 1px solid #fecaca; }
        .badge-pill.admin { background: #ecfdf5; color: #059669; border: 1px solid #a7f3d0; }
        .badge-pill.moderator { background: #eff6ff; color: #2563eb; border: 1px solid #bfdbfe; }
        .badge-pill.vip { background: #faf5ff; color: #9333ea; border: 1px solid #e9d5ff; }
        .badge-pill.user { background: #f8fafc; color: #475569; border: 1px solid #e2e8f0; }

        .select-role {
          padding: 0.3rem 0.6rem;
          border-radius: 8px;
          border: 1px solid #cbd5e1;
          font-size: 0.78rem;
          font-weight: 600;
          background: white;
          color: #0f172a;
          outline: none;
        }

        /* ── Modal ── */
        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(15, 23, 42, 0.45);
          backdrop-filter: blur(8px);
          -webkit-backdrop-filter: blur(8px);
          z-index: 1000;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 1rem;
        }
        .modal-card {
          background: white;
          border-radius: 20px;
          max-width: 520px;
          width: 100%;
          box-shadow: 0 25px 50px -12px rgba(15, 23, 42, 0.25);
          border: 1px solid #e2e8f0;
          overflow: hidden;
          animation: modalSlide 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }
        @keyframes modalSlide {
          from { opacity: 0; transform: translateY(12px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .modal-header {
          padding: 1.25rem 1.5rem;
          border-bottom: 1px solid #e2e8f0;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .modal-body {
          padding: 1.5rem;
          display: flex;
          flex-direction: column;
          gap: 1.15rem;
        }
        .form-group {
          display: flex;
          flex-direction: column;
          gap: 0.4rem;
        }
        .form-group label {
          font-size: 0.84rem;
          font-weight: 650;
          color: #334155;
        }
        .form-group input, .form-group select, .form-group textarea {
          padding: 0.65rem 0.95rem;
          border-radius: 10px;
          border: 1.5px solid #cbd5e1;
          font-size: 0.9rem;
          outline: none;
          color: #0f172a;
          background: white;
          transition: border-color 0.15s ease;
        }
        .form-group input:focus, .form-group select:focus, .form-group textarea:focus {
          border-color: #10b981;
          box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.12);
        }

        /* ── Mobile Layout Adjustments ── */
        @media (max-width: 768px) {
          .admin-wrap {
            padding: 1rem 0.75rem 3rem;
          }
          .admin-card {
            border-radius: 16px;
            padding: 1.15rem 1rem;
          }
          .desktop-table-wrap {
            display: none;
          }
          .mobile-cards-wrap {
            display: flex;
          }
          .metrics-grid {
            grid-template-columns: 1fr 1fr;
          }
        }
        @media (max-width: 480px) {
          .metrics-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      <div className="admin-wrap">
        <div className="admin-container">
          
          <header className="admin-header">
            <div className="admin-top-bar">
              <div className="admin-heading">
                <div className="admin-badge-icon">
                  <Shield size={22} aria-hidden="true" />
                </div>
                <h1 className="admin-title">Admin Center</h1>
              </div>

              <div className="admin-header-actions">
                <div className="admin-account">
                  <span className="admin-account-role">{userRole?.replaceAll('_', ' ') || 'Super Admin'}</span>
                  {authEmail && <span className="admin-account-email">{authEmail}</span>}
                </div>
                <Link href="/settings" className="btn-outline-sm">
                  <Settings size={14} />
                  <span>Settings</span>
                </Link>
              </div>
            </div>

            {/* Navigation Tabs */}
            <nav className="admin-tabs-nav" aria-label="Admin Sections">
              <button
                type="button"
                onClick={() => setActiveTab('users')}
                className={`tab-btn ${activeTab === 'users' ? 'active' : ''}`}
                aria-pressed={activeTab === 'users'}
              >
                <Users size={16} />
                <span>Users & Roles</span>
                <span className="tab-badge">{userStats.totalUsers || users.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('metrics')}
                className={`tab-btn ${activeTab === 'metrics' ? 'active' : ''}`}
                aria-pressed={activeTab === 'metrics'}
              >
                <Activity size={16} />
                <span>System & Metrics</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('cookies')}
                className={`tab-btn ${activeTab === 'cookies' ? 'active' : ''}`}
                aria-pressed={activeTab === 'cookies'}
              >
                <Cookie size={16} />
                <span>Platform Cookies</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('queue')}
                className={`tab-btn ${activeTab === 'queue' ? 'active' : ''}`}
                aria-pressed={activeTab === 'queue'}
              >
                <RefreshCw size={16} />
                <span>Queue & Health</span>
                {failedDownloads.length > 0 && (
                  <span className="tab-badge danger">{failedDownloads.length}</span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('settings')}
                className={`tab-btn ${activeTab === 'settings' ? 'active' : ''}`}
                aria-pressed={activeTab === 'settings'}
              >
                <Settings size={16} />
                <span>Site Settings</span>
              </button>
            </nav>
          </header>

          {/* ═══════════════════════════════════════════
              TAB 1: USERS & ACCESS
          ═══════════════════════════════════════════ */}
          {activeTab === 'users' && (
            <div>
              {hasAdminAccess && (
                <p style={{ marginBottom: '1rem' }}><Link href="/admin/storage-users">View storage users</Link></p>
              )}
              {/* Metrics Tiles */}
              <div className="metrics-grid">
                <div className="metric-tile">
                  <div className="metric-tile-icon" style={{ background: 'rgba(16, 185, 129, 0.1)', color: '#059669' }}>
                    <Users size={22} />
                  </div>
                  <div>
                    <div className="metric-tile-val">{userStats.totalUsers || users.length}</div>
                    <div className="metric-tile-label">Total Users</div>
                  </div>
                </div>

                <div className="metric-tile">
                  <div className="metric-tile-icon" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#dc2626' }}>
                    <Shield size={22} />
                  </div>
                  <div>
                    <div className="metric-tile-val">{(userStats.superAdmins || 0) + (userStats.admins || 0)}</div>
                    <div className="metric-tile-label">Admins & Staff</div>
                  </div>
                </div>

                <div className="metric-tile">
                  <div className="metric-tile-icon" style={{ background: 'rgba(59, 130, 246, 0.1)', color: '#2563eb' }}>
                    <Lock size={22} />
                  </div>
                  <div>
                    <div className="metric-tile-val">{userStats.totpActive || 0}</div>
                    <div className="metric-tile-label">2FA Active</div>
                  </div>
                </div>

                <div className="metric-tile">
                  <div className="metric-tile-icon" style={{ background: 'rgba(245, 158, 11, 0.1)', color: '#d97706' }}>
                    <HardDrive size={22} />
                  </div>
                  <div>
                    <div className="metric-tile-val">{accessKeys.length}</div>
                    <div className="metric-tile-label">Access Keys</div>
                  </div>
                </div>
              </div>

              {/* User Accounts Management Card */}
              <div className="admin-card">
                <div className="admin-card-header">
                  <div className="card-title-wrap">
                    <div className="card-icon-pill">
                      <Users size={18} />
                    </div>
                    <div>
                      <h2 className="card-title">User Accounts & RBAC</h2>
                      <p className="card-sub">Manage user roles, quotas, 2FA status, and permissions</p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowCreateUserModal(true)}
                    className="btn-emerald"
                  >
                    <Plus size={16} />
                    <span>Create User</span>
                  </button>
                </div>

                {/* Filter and Search Bar */}
                <div className="filter-bar">
                  <div className="search-box">
                    <Search size={15} className="search-icon" />
                    <input
                      type="text"
                      placeholder="Search users by name or email..."
                      value={userSearchQuery}
                      onChange={e => setUserSearchQuery(e.target.value)}
                      className="search-input"
                    />
                  </div>

                  <div className="role-filters">
                    {['all', 'super_admin', 'admin', 'moderator', 'vip', 'user'].map(role => (
                      <button
                        key={role}
                        type="button"
                        onClick={() => setUserRoleFilter(role)}
                        className={`role-chip ${userRoleFilter === role ? 'active' : ''}`}
                      >
                        {role === 'all' ? 'All Roles' : role.replace('_', ' ').toUpperCase()}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Desktop Table View */}
                <div className="desktop-table-wrap">
                  <table className="desktop-table">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Role</th>
                        <th>2FA Status</th>
                        <th>Storage</th>
                        <th>Status</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', padding: '2.5rem', color: '#94a3b8' }}>
                            No users found matching your search.
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map(u => (
                          <tr key={u.id || u.email}>
                            <td>
                              <div style={{ fontWeight: 650, color: '#0f172a' }}>{u.name || u.email.split('@')[0]}</div>
                              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>{u.email}</div>
                            </td>
                            <td>
                              <select
                                value={u.role || 'user'}
                                onChange={e => handleUserAction('update_role', u.email, e.target.value)}
                                className="select-role"
                              >
                                <option value="user">User</option>
                                <option value="vip">VIP</option>
                                <option value="moderator">Moderator</option>
                                <option value="admin">Admin</option>
                                <option value="super_admin">Super Admin</option>
                              </select>
                            </td>
                            <td>
                              {u.totpEnabled ? (
                                <span style={{ color: '#059669', fontWeight: 600, fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <CheckCircle2 size={14} /> Active
                                </span>
                              ) : u.totpRequired ? (
                                <span style={{ color: '#d97706', fontWeight: 600, fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                  <AlertTriangle size={14} /> Required
                                </span>
                              ) : (
                                <span style={{ color: '#94a3b8', fontSize: '0.8rem' }}>Off</span>
                              )}
                            </td>
                            <td>
                              <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>{u.storageQuotaGb || 25} GB</span>
                            </td>
                            <td>
                              <span className={`badge-pill ${u.status === 'suspended' ? 'super_admin' : 'admin'}`}>
                                {u.status || 'active'}
                              </span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <div style={{ display: 'inline-flex', gap: '0.4rem', alignItems: 'center' }}>
                                {u.totpEnabled ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleUserAction('disable_2fa', u.email)}
                                      className="btn-outline-sm"
                                      title="Disable 2FA for this user"
                                      style={{ color: '#dc2626', borderColor: '#fecaca' }}
                                    >
                                      Disable 2FA
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleUserAction('reset_2fa', u.email)}
                                      className="btn-outline-sm"
                                      title="Reset keys and require new 2FA setup"
                                    >
                                      Reset 2FA
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleUserAction('enable_2fa', u.email)}
                                      className="btn-outline-sm"
                                      title="Enable and activate 2FA for this user"
                                      style={{ color: '#059669', borderColor: '#a7f3d0' }}
                                    >
                                      Enable 2FA
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleUserAction('reset_2fa', u.email)}
                                      className="btn-outline-sm"
                                      title="Reset keys and require setup on next login"
                                    >
                                      Reset 2FA
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleUserAction('toggle_status', u.email)}
                                  className="btn-outline-sm"
                                >
                                  {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleUserAction('delete_user', u.email)}
                                  className="btn-danger-sm"
                                >
                                  <Trash2 size={13} />
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Cards View */}
                <div className="mobile-cards-wrap">
                  {filteredUsers.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: '2rem', color: '#94a3b8' }}>No users found</div>
                  ) : (
                    filteredUsers.map(u => (
                      <div key={u.id || u.email} className="mobile-card">
                        <div className="mobile-card-header">
                          <div>
                            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#0f172a' }}>{u.name || u.email.split('@')[0]}</div>
                            <div style={{ fontSize: '0.8rem', color: '#64748b' }}>{u.email}</div>
                          </div>
                          <span className={`badge-pill ${u.status === 'suspended' ? 'super_admin' : 'admin'}`}>
                            {u.status || 'active'}
                          </span>
                        </div>

                        <div className="mobile-card-row">
                          <span style={{ color: '#64748b' }}>Role</span>
                          <select
                            value={u.role || 'user'}
                            onChange={e => handleUserAction('update_role', u.email, e.target.value)}
                            className="select-role"
                          >
                            <option value="user">User</option>
                            <option value="vip">VIP</option>
                            <option value="moderator">Moderator</option>
                            <option value="admin">Admin</option>
                            <option value="super_admin">Super Admin</option>
                          </select>
                        </div>

                        <div className="mobile-card-row">
                          <span style={{ color: '#64748b' }}>2FA Security</span>
                          <span>{u.totpEnabled ? '✅ Active' : u.totpRequired ? '⚠️ Required' : '❌ Disabled'}</span>
                        </div>

                        <div className="mobile-card-row">
                          <span style={{ color: '#64748b' }}>Cloud Storage</span>
                          <span>{u.storageQuotaGb || 25} GB</span>
                        </div>

                        <div className="mobile-card-actions">
                          {u.totpEnabled ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleUserAction('disable_2fa', u.email)}
                                className="btn-outline-sm"
                                style={{ flex: 1, justifyContent: 'center', color: '#dc2626', borderColor: '#fecaca' }}
                              >
                                Disable 2FA
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUserAction('reset_2fa', u.email)}
                                className="btn-outline-sm"
                                style={{ flex: 1, justifyContent: 'center' }}
                              >
                                Reset 2FA
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleUserAction('enable_2fa', u.email)}
                                className="btn-outline-sm"
                                style={{ flex: 1, justifyContent: 'center', color: '#059669', borderColor: '#a7f3d0' }}
                              >
                                Enable 2FA
                              </button>
                              <button
                                type="button"
                                onClick={() => handleUserAction('reset_2fa', u.email)}
                                className="btn-outline-sm"
                                style={{ flex: 1, justifyContent: 'center' }}
                              >
                                Reset 2FA
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => handleUserAction('toggle_status', u.email)}
                            className="btn-outline-sm"
                            style={{ flex: 1, justifyContent: 'center' }}
                          >
                            {u.status === 'suspended' ? 'Activate' : 'Suspend'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUserAction('delete_user', u.email)}
                            className="btn-danger-sm"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Access Keys Section */}
              <div className="admin-card">
                <div className="admin-card-header">
                  <div className="card-title-wrap">
                    <div className="card-icon-pill">
                      <Key size={18} />
                    </div>
                    <div>
                      <h2 className="card-title">Access Keys & Storage Spaces</h2>
                      <p className="card-sub">Generate passkeys for guest users or private spaces</p>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.65rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    placeholder="Space Name (e.g. VIP Vault)"
                    value={newKeyName}
                    onChange={e => setNewKeyName(e.target.value)}
                    style={{ flex: '1 1 200px', padding: '0.65rem 0.95rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.88rem' }}
                  />
                  <input
                    type="number"
                    placeholder="Max GB"
                    value={newKeyMaxGb}
                    onChange={e => setNewKeyMaxGb(Number(e.target.value))}
                    style={{ width: '100px', padding: '0.65rem 0.95rem', borderRadius: '10px', border: '1.5px solid #cbd5e1', fontSize: '0.88rem' }}
                  />
                  <button
                    type="button"
                    onClick={() => handleKeyAction('create')}
                    disabled={!newKeyName.trim()}
                    className="btn-emerald"
                  >
                    <Plus size={16} />
                    <span>Generate Passkey</span>
                  </button>
                </div>

                <div className="desktop-table-wrap">
                  <table className="desktop-table">
                    <thead>
                      <tr>
                        <th>Key Code</th>
                        <th>Space Name</th>
                        <th>Storage Limit</th>
                        <th>Used</th>
                        <th style={{ textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {accessKeys.length === 0 ? (
                        <tr>
                          <td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem', color: '#94a3b8' }}>
                            No access keys generated yet.
                          </td>
                        </tr>
                      ) : (
                        accessKeys.map(k => (
                          <tr key={k.id || k.key}>
                            <td>
                              <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#059669', background: '#ecfdf5', padding: '3px 8px', borderRadius: '6px' }}>
                                {k.key}
                              </span>
                            </td>
                            <td style={{ fontWeight: 600 }}>{k.name}</td>
                            <td>{k.maxGb} GB</td>
                            <td>{k.usedGb || 0} GB</td>
                            <td style={{ textAlign: 'right' }}>
                              <button
                                type="button"
                                onClick={() => handleKeyAction('delete', k.id || k.key)}
                                className="btn-danger-sm"
                              >
                                <Trash2 size={13} />
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ═══════════════════════════════════════════
              TAB 2: SYSTEM & METRICS
          ═══════════════════════════════════════════ */}
          {activeTab === 'metrics' && (
            <div>
              <div className="metrics-grid">
                {/* Memory Gauge */}
                <div className="metric-tile">
                  <div style={{ position: 'relative', width: '50px', height: '50px', flexShrink: 0 }}>
                    <svg viewBox="0 0 36 36" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="#f1f5f9" strokeWidth="3" />
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="#10b981" strokeWidth="3" strokeDasharray={`${stats?.memory ? (stats.memory.used / stats.memory.total) * 97.4 : 0} 97.4`} strokeLinecap="round" />
                    </svg>
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700 }}>
                      {stats?.memory ? Math.round((stats.memory.used / stats.memory.total) * 100) : 0}%
                    </div>
                  </div>
                  <div>
                    <div className="metric-tile-label">RAM Usage</div>
                    <div className="metric-tile-val" style={{ fontSize: '1.25rem' }}>{stats?.memory ? formatBytes(stats.memory.used) : '...'}</div>
                    <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>Total {stats?.memory ? formatBytes(stats.memory.total) : '...'}</div>
                  </div>
                </div>

                {/* CPU Gauge */}
                <div className="metric-tile">
                  <div style={{ position: 'relative', width: '50px', height: '50px', flexShrink: 0 }}>
                    <svg viewBox="0 0 36 36" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="#f1f5f9" strokeWidth="3" />
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="#6366f1" strokeWidth="3" strokeDasharray={`${stats?.cpu ? Math.min(stats.cpu.loadAvg[0] / stats.cpu.cores * 97.4, 97.4) : 0} 97.4`} strokeLinecap="round" />
                    </svg>
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700 }}>
                      {stats?.cpu ? Math.round(Math.min(stats.cpu.loadAvg[0] / stats.cpu.cores * 100, 100)) : 0}%
                    </div>
                  </div>
                  <div>
                    <div className="metric-tile-label">CPU Cores</div>
                    <div className="metric-tile-val" style={{ fontSize: '1.25rem' }}>{stats?.cpu?.cores || 4} Cores</div>
                    <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>Load: {stats?.cpu ? stats.cpu.loadAvg[0].toFixed(2) : '0.00'}</div>
                  </div>
                </div>

                {/* Disk Gauge */}
                <div className="metric-tile">
                  <div style={{ position: 'relative', width: '50px', height: '50px', flexShrink: 0 }}>
                    <svg viewBox="0 0 36 36" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="#f1f5f9" strokeWidth="3" />
                      <circle cx="18" cy="18" r="15.5" fill="none" stroke="#06b6d4" strokeWidth="3" strokeDasharray={`${stats?.disk ? ((stats.disk.total - stats.disk.available) / stats.disk.total) * 97.4 : 0} 97.4`} strokeLinecap="round" />
                    </svg>
                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700 }}>
                      {stats?.disk ? Math.round(((stats.disk.total - stats.disk.available) / stats.disk.total) * 100) : 0}%
                    </div>
                  </div>
                  <div>
                    <div className="metric-tile-label">Storage Disk</div>
                    <div className="metric-tile-val" style={{ fontSize: '1.25rem' }}>{stats?.disk ? formatBytes(stats.disk.total - stats.disk.available) : '...'}</div>
                    <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>Total {stats?.disk ? formatBytes(stats.disk.total) : '...'}</div>
                  </div>
                </div>

                {/* Node & OS */}
                <div className="metric-tile">
                  <div className="metric-tile-icon" style={{ background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1' }}>
                    <Server size={22} />
                  </div>
                  <div>
                    <div className="metric-tile-label">Node / OS</div>
                    <div className="metric-tile-val" style={{ fontSize: '1.15rem' }}>{stats?.os?.platform || 'Linux'}</div>
                    <div style={{ fontSize: '0.74rem', color: '#94a3b8' }}>Uptime: {stats?.os ? `${Math.floor(stats.os.uptime / 3600)}h` : '...'}</div>
                  </div>
                </div>
              </div>

              {/* Maintenance & Tools */}
              <div className="admin-card">
                <div className="admin-card-header">
                  <div className="card-title-wrap">
                    <div className="card-icon-pill">
                      <HardDrive size={18} />
                    </div>
                    <div>
                      <h2 className="card-title">Library Health & Orphan Scanner</h2>
                      <p className="card-sub">Scan media storage to detect and remove orphaned files or missing records</p>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={handleScan}
                      disabled={isScanning}
                      className="btn-emerald"
                    >
                      <RefreshCw size={14} className={isScanning ? 'animate-spin' : ''} />
                      <span>{isScanning ? 'Scanning...' : 'Scan Storage'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={fetchLogs}
                      className="btn-outline-sm"
                    >
                      <Terminal size={14} />
                      <span>View Server Logs</span>
                    </button>
                  </div>
                </div>

                {scanResult && (
                  <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0', marginTop: '1rem' }}>
                    <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.95rem' }}>Scan Results:</h4>
                    <p style={{ margin: '0 0 0.85rem 0', fontSize: '0.85rem', color: '#475569' }}>
                      Database records: <strong>{scanResult.dbRecordsCount}</strong> | Disk files: <strong>{scanResult.diskFilesCount}</strong> | Orphaned files: <strong>{scanResult.orphanFiles?.length || 0}</strong>
                    </p>
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => handleClean('clean_orphans')}
                        className="btn-danger-sm"
                      >
                        Delete Orphaned Files
                      </button>
                      <button
                        type="button"
                        onClick={() => handleClean('remove_missing')}
                        className="btn-outline-sm"
                      >
                        Remove Missing Records
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═══════════════════════════════════════════
              TAB 3: COOKIES & PLATFORMS
          ═══════════════════════════════════════════ */}
          {activeTab === 'cookies' && (
            <section className={`admin-card ${cookieStyles.manager}`} aria-labelledby="cookie-manager-title">
              <header className={cookieStyles.header}>
                <div className={cookieStyles.headerTitle}>
                  <span className={cookieStyles.headerIcon} aria-hidden="true"><Cookie size={24} /></span>
                  <div>
                    <h2 id="cookie-manager-title">Cookie Manager</h2>
                    <p>Manage sign-ins for downloads that require an account.</p>
                  </div>
                </div>
                <button type="button" className={cookieStyles.refresh} onClick={fetchCookieStatus} disabled={cookieStatusLoading || cookieSaving}>
                  <RefreshCw size={15} aria-hidden="true" />
                  {cookieStatusLoading ? 'Refreshing…' : 'Refresh status'}
                </button>
              </header>
              {cookieStatusError && <p className={cookieStyles.notice} role="status">Couldn’t refresh platform status. Try again.</p>}

              <div className={cookieStyles.platforms} role="group" aria-label="Select a platform">
                {([
                  ['instagram', 'Instagram'], ['youtube', 'YouTube'],
                  ['tiktok', 'TikTok'], ['tubitv', 'Tubi TV'],
                ] as const).map(([platform, label]) => {
                  const status = cookieStatus[platform];
                  const selected = cookiePlatform === platform;
                  return (
                    <button
                      key={platform}
                      type="button"
                      aria-pressed={selected}
                      className={cookieStyles.platform}
                      disabled={cookieSaving}
                      onClick={() => {
                        if (selected) return;
                        setCookiePlatform(platform);
                        setCookieContent('');
                        setCookieMsg(null);
                      }}
                    >
                      <strong>{label}</strong>
                      <span data-state={status?.issue ? 'issue' : status?.exists ? 'uploaded' : 'missing'}>
                        {cookieStatusError ? 'Status unavailable' : status?.issue ? 'Needs attention' : status?.exists ? 'Uploaded' : status ? 'Missing' : 'Checking status'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <form className={cookieStyles.editor} onSubmit={(event) => { event.preventDefault(); void handleCookieUpload(); }}>
                <div className={cookieStyles.editorHeader}>
                  <div>
                    <h3>{({ instagram: 'Instagram', youtube: 'YouTube', tubitv: 'Tubi TV', tiktok: 'TikTok' })[cookiePlatform]} cookies</h3>
                    {cookieStatus[cookiePlatform]?.exists && !cookieStatus[cookiePlatform].issue && (
                      <p>{formatBytes(cookieStatus[cookiePlatform].size)} stored on the server</p>
                    )}
                  </div>
                  {cookieStatus[cookiePlatform]?.exists && (
                    <button type="button" className="btn-danger-sm" onClick={() => handleCookieDelete(cookiePlatform)} disabled={cookieSaving}>
                      <Trash2 size={14} /> Remove
                    </button>
                  )}
                </div>

                {cookieStatus[cookiePlatform]?.issue && <p className={cookieStyles.notice}>{cookieStatus[cookiePlatform].issue}</p>}
                {cookiePlatform === 'instagram' && (
                  <p className={cookieStyles.hint}>For Stories, export cookies from an account that can open the Story in Instagram. After saving, retry it in the download queue.</p>
                )}

                <label htmlFor="cookie-manager-content" className={cookieStyles.inputLabel}>Netscape cookies.txt</label>
                <textarea
                  id="cookie-manager-content"
                  rows={5}
                  placeholder="Paste your exported cookies here"
                  value={cookieContent}
                  spellCheck={false}
                  autoComplete="off"
                  disabled={cookieSaving}
                  onChange={(event) => setCookieContent(event.target.value)}
                />

                {cookieMsg && <p className={cookieStyles.feedback} data-state={cookieMsg.type} role="status">{cookieMsg.text}</p>}

                <div className={cookieStyles.actions}>
                  <label className={cookieStyles.filePicker}>
                    <Upload size={15} /> Choose a .txt file
                    <input
                      type="file"
                      accept=".txt,text/plain"
                      disabled={cookieSaving}
                      onChange={async (event) => {
                        const input = event.currentTarget;
                        const file = input.files?.[0];
                        input.value = '';
                        if (!file) return;
                        setCookieSaving(true);
                        try {
                          const content = await file.text();
                          setCookieContent(content);
                          setCookieMsg(null);
                        } catch {
                          setCookieMsg({ type: 'error', text: 'Could not read the selected file.' });
                        } finally {
                          setCookieSaving(false);
                        }
                      }}
                    />
                  </label>
                  <button type="submit" disabled={cookieSaving || !cookieContent.trim()} className="btn-emerald">
                    {cookieSaving ? 'Saving…' : 'Save cookies'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* ═══════════════════════════════════════════
              TAB 4: QUEUE & HEALTH
          ═══════════════════════════════════════════ */}
          {activeTab === 'queue' && (
            <div>
              <div className="admin-card">
                <div className="admin-card-header">
                  <div className="card-title-wrap">
                    <div className="card-icon-pill" style={{ background: failedDownloads.length > 0 ? '#fef2f2' : '#ecfdf5', color: failedDownloads.length > 0 ? '#ef4444' : '#059669' }}>
                      <AlertTriangle size={18} />
                    </div>
                    <div>
                      <h2 className="card-title">Failed Downloads & Retry Queue</h2>
                      <p className="card-sub">{failedDownloads.length} downloads encountered errors</p>
                    </div>
                  </div>

                  {failedDownloads.length > 0 && (
                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={handleRetryAllFailed}
                        disabled={isRetryingAll}
                        className="btn-emerald"
                      >
                        <RotateCcw size={14} className={isRetryingAll ? 'animate-spin' : ''} />
                        <span>Retry All</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleClearAllFailed}
                        className="btn-danger-sm"
                      >
                        Clear All
                      </button>
                    </div>
                  )}
                </div>

                {failedMsg && (
                  <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', marginBottom: '1rem', background: failedMsg.type === 'success' ? '#ecfdf5' : '#fef2f2', color: failedMsg.type === 'success' ? '#065f46' : '#991b1b', border: `1px solid ${failedMsg.type === 'success' ? '#a7f3d0' : '#fecaca'}`, fontSize: '0.86rem' }}>
                    {failedMsg.text}
                  </div>
                )}

                {failedDownloads.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '3rem 1rem', color: '#059669' }}>
                    <CheckCircle2 size={36} style={{ margin: '0 auto 0.75rem auto' }} />
                    <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#0f172a' }}>Zero Failed Downloads!</div>
                    <div style={{ fontSize: '0.85rem', color: '#64748b', marginTop: '0.2rem' }}>All recent downloads processed smoothly without rate limits or errors.</div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {failedDownloads.map(f => (
                      <div key={f.id} style={{ padding: '0.95rem 1.15rem', borderRadius: '12px', border: '1px solid #fee2e2', background: '#fff5f5', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap' }}>
                        <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                          <div style={{ fontWeight: 650, fontSize: '0.88rem', color: '#991b1b', wordBreak: 'break-all' }}>{f.url}</div>
                          <div style={{ fontSize: '0.78rem', color: '#b91c1c', marginTop: '0.25rem' }}>{f.error || 'Unknown error'}</div>
                        </div>

                        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={() => handleCopyUrl(f.url)}
                            className="btn-outline-sm"
                          >
                            <Copy size={13} />
                            <span>{copiedUrl === f.url ? 'Copied' : 'Copy'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRetryFailed(f.id, f.url)}
                            disabled={retryingIds[f.id]}
                            className="btn-emerald"
                            style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}
                          >
                            <RotateCcw size={13} className={retryingIds[f.id] ? 'animate-spin' : ''} />
                            <span>Retry</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteFailed(f.id)}
                            className="btn-danger-sm"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ═══════════════════════════════════════════
              TAB 5: SITE SETTINGS
          ═══════════════════════════════════════════ */}
          {activeTab === 'settings' && (
            <div className="admin-card">
              <div className="admin-card-header">
                <div className="card-title-wrap">
                  <div className="card-icon-pill">
                    <Settings size={18} />
                  </div>
                  <div>
                    <h2 className="card-title">Global Site Configuration</h2>
                    <p className="card-sub">Custom branding, default download flags, and announcements</p>
                  </div>
                </div>
              </div>

              {settingsSavedMsg && (
                <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', marginBottom: '1rem', background: '#ecfdf5', color: '#065f46', border: '1px solid #a7f3d0', fontSize: '0.86rem' }}>
                  {settingsSavedMsg}
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div className="form-group">
                  <label>Application Title</label>
                  <input
                    type="text"
                    value={siteTitle}
                    onChange={e => setSiteTitle(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>Site Description / Tagline</label>
                  <input
                    type="text"
                    value={siteDescription}
                    onChange={e => setSiteDescription(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>Announcement Banner Text (Optional)</label>
                  <input
                    type="text"
                    placeholder="e.g. Scheduled maintenance at midnight UTC"
                    value={announcementText}
                    onChange={e => setAnnouncementText(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label>Default Watermark on Saved Videos</label>
                  <select
                    value={enableWatermark ? 'true' : 'false'}
                    onChange={e => setEnableWatermark(e.target.value === 'true')}
                  >
                    <option value="true">Enabled (Stamp mediaload mark)</option>
                    <option value="false">Disabled (Completely clean video)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>High-Fidelity 4K Zoom Enhancement</label>
                  <select
                    value={enableImageZoomEnhance ? 'true' : 'false'}
                    onChange={e => setEnableImageZoomEnhance(e.target.value === 'true')}
                  >
                    <option value="true">Enabled (Crisp vector zoom)</option>
                    <option value="false">Disabled</option>
                  </select>
                </div>

                <div style={{ marginTop: '0.5rem', display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={saveSettings}
                    disabled={savingSettings}
                    className="btn-emerald"
                  >
                    <Check size={16} />
                    <span>{savingSettings ? 'Saving...' : 'Save Settings'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ═══════════════════════════════════════════
              MODAL: CREATE USER
          ═══════════════════════════════════════════ */}
          {showCreateUserModal && (
            <div className="modal-overlay" onClick={() => setShowCreateUserModal(false)}>
              <div className="modal-card" onClick={e => e.stopPropagation()}>
                <div className="modal-header">
                  <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 750, color: '#0f172a' }}>
                    Create New User Account
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowCreateUserModal(false)}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8' }}
                  >
                    <X size={20} />
                  </button>
                </div>

                <form onSubmit={handleCreateUser} className="modal-body">
                  <div className="form-group">
                    <label>Email Address *</label>
                    <input
                      type="email"
                      required
                      placeholder="user@example.com"
                      value={newUserData.email}
                      onChange={e => setNewUserData({ ...newUserData, email: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Full Name / Display Name</label>
                    <input
                      type="text"
                      placeholder="e.g. John Doe"
                      value={newUserData.name}
                      onChange={e => setNewUserData({ ...newUserData, name: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label>Account Role & Tier</label>
                    <select
                      value={newUserData.role}
                      onChange={e => setNewUserData({ ...newUserData, role: e.target.value })}
                    >
                      <option value="user">Standard User (Downloads & Personal Vault)</option>
                      <option value="vip">VIP (Unlimited speeds, higher quota)</option>
                      <option value="moderator">Moderator (Queue & Library cleanup)</option>
                      <option value="admin">Admin (Full Dashboard access)</option>
                      <option value="super_admin">Super Admin (Master authority)</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>Storage Quota (GB)</label>
                    <input
                      type="number"
                      value={newUserData.storageQuotaGb}
                      onChange={e => setNewUserData({ ...newUserData, storageQuotaGb: Number(e.target.value) })}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.75rem' }}>
                    <button
                      type="button"
                      onClick={() => setShowCreateUserModal(false)}
                      className="btn-outline-sm"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creatingUser}
                      className="btn-emerald"
                    >
                      {creatingUser ? 'Creating...' : 'Create Account'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* ═══════════════════════════════════════════
              MODAL: SERVER LOGS
          ═══════════════════════════════════════════ */}
          {showLogs && (
            <div className="modal-overlay" onClick={() => setShowLogs(false)}>
              <div className="modal-card" style={{ maxWidth: '800px', width: '95%' }} onClick={e => e.stopPropagation()}>
                <div className="modal-header" style={{ background: '#0f172a', color: 'white', borderBottom: 'none' }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Terminal size={18} color="#10b981" />
                    <span>Live Server Logs (Last 200 events)</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowLogs(false)}
                    style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8' }}
                  >
                    <X size={20} />
                  </button>
                </div>
                <div style={{ background: '#090d16', color: '#a7f3d0', padding: '1.25rem', maxHeight: '500px', overflowY: 'auto', fontFamily: 'monospace', fontSize: '0.78rem', lineHeight: 1.6 }}>
                  {logs.length === 0 ? (
                    <div style={{ color: '#64748b' }}>No recent server logs recorded.</div>
                  ) : (
                    logs.map((log, i) => (
                      <div key={i} style={{ borderBottom: '1px solid rgba(255,255,255,0.05)', padding: '2px 0' }}>
                        {typeof log === 'string' ? log : JSON.stringify(log)}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

        </div>
      </div>
    </>
  );
}
