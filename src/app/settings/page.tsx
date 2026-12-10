'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import StorageProfile from '@/components/StorageProfile';
import { 
  ShieldCheck, ShieldAlert, Key, Copy, Check, LogOut, 
  Sparkles, HardDrive, Bell, Eye, EyeOff, RotateCcw, 
  Smartphone, User, Shield, CheckCircle2, ChevronRight,
  ExternalLink, Layers
} from 'lucide-react';

export default function SettingsPage() {
  const router = useRouter();
  
  // User info state
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [loadingUser, setLoadingUser] = useState(true);

  // 2FA Security State
  const [twoFactorData, setTwoFactorData] = useState<any>(null);
  const [twoFactorLoading, setTwoFactorLoading] = useState(false);
  const [setupCode, setSetupCode] = useState('');
  const [setupError, setSetupError] = useState<string | null>(null);
  const [setupSuccess, setSetupSuccess] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedBackupCodes, setCopiedBackupCodes] = useState(false);
  const [showBackupCodes, setShowBackupCodes] = useState(false);

  // Preferences State
  const [enableWatermark, setEnableWatermark] = useState(true);
  const [enableImageZoomEnhance, setEnableImageZoomEnhance] = useState(true);
  const [notifyComplete, setNotifyComplete] = useState(true);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [preferenceMessage, setPreferenceMessage] = useState<string | null>(null);
  const [savingPref, setSavingPref] = useState<string | null>(null);

  const fetchUser = async () => {
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setCurrentUser(data);
      }
    } catch (e) {
      console.error('Failed to load user profile:', e);
    } finally {
      setLoadingUser(false);
    }
  };

  const fetch2FA = async () => {
    try {
      const res = await fetch('/api/auth/2fa', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data && !data.error) {
          setTwoFactorData(data);
        }
      }
    } catch (e) {
      console.error('Failed to load 2FA:', e);
    }
  };

  const fetchSettings = async () => {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      if (!res.ok) throw new Error('Could not load settings');
      if (res.ok) {
        const data = await res.json();
        if (data?.settings) {
          setPreferencesLoaded(true);
          if (data.settings.enableWatermark !== undefined) {
            setEnableWatermark(data.settings.enableWatermark);
          }
          if (data.settings.enableImageZoomEnhance !== undefined) {
            setEnableImageZoomEnhance(data.settings.enableImageZoomEnhance);
          }
        }
      }
    } catch (e) {
      setPreferenceMessage('Could not load download preferences. Refresh to try again.');
    }
  };

  useEffect(() => {
    fetchUser();
    fetch2FA();
    fetchSettings();
    try {
      setNotifyComplete(localStorage.getItem('mediaload.notifyComplete') !== 'false');
    } catch {
      setPreferenceMessage('This browser could not load the completion alert preference.');
    }
  }, []);

  const handleEnable2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!setupCode.trim()) return;
    setTwoFactorLoading(true);
    setSetupError(null);
    setSetupSuccess(null);
    try {
      const res = await fetch('/api/auth/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify_and_enable', code: setupCode.trim() })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSetupSuccess('Two-factor authentication successfully enabled!');
        setSetupCode('');
        fetch2FA();
        fetchUser();
      } else {
        setSetupError(data.error || 'Failed to verify 2FA code. Please check your authenticator code.');
      }
    } catch (e) {
      setSetupError('Network error while verifying 2FA.');
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const handleDisable2FA = async () => {
    if (!confirm('Disable two-factor authentication? You will be able to sign in directly without an authenticator app.')) return;
    setTwoFactorLoading(true);
    setSetupError(null);
    try {
      const res = await fetch('/api/auth/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'disable' })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSetupSuccess('Two-factor authentication has been disabled.');
        await fetch2FA();
        await fetchUser();
      } else {
        setSetupError(data.error || 'Failed to disable 2FA');
      }
    } catch (e) {
      setSetupError('Network error while disabling 2FA');
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const handleRegenerateBackupCodes = async () => {
    if (!confirm('Generate new backup codes? Any previous backup codes will be permanently invalidated.')) return;
    setTwoFactorLoading(true);
    try {
      const res = await fetch('/api/auth/2fa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'regenerate_backup_codes' })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSetupSuccess('New emergency backup codes generated.');
        fetch2FA();
      }
    } catch (e) {
      setSetupError('Failed to regenerate backup codes');
    } finally {
      setTwoFactorLoading(false);
    }
  };

  const saveDownloadPreference = async (key: 'enableWatermark' | 'enableImageZoomEnhance', value: boolean) => {
    setSavingPref(key);
    setPreferenceMessage(null);
    try {
      const response = await fetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings: { [key]: value } }),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok || data?.settings?.[key] !== value) {
        throw new Error(response.status === 401 ? 'Only an administrator can change this setting.' : 'Could not save this setting. Try again.');
      }
      if (key === 'enableWatermark') setEnableWatermark(value);
      else setEnableImageZoomEnhance(value);
    } catch (error) {
      setPreferenceMessage(error instanceof Error ? error.message : 'Could not save this setting.');
    } finally {
      setSavingPref(null);
    }
  };

  const toggleCompletionAlerts = async (value: boolean) => {
    setPreferenceMessage(null);
    try {
      localStorage.setItem('mediaload.notifyComplete', String(value));
      setNotifyComplete(value);
      if (value && typeof Notification !== 'undefined' && Notification.permission === 'default') {
        await Notification.requestPermission();
      }
      if (value && (typeof Notification === 'undefined' || Notification.permission !== 'granted')) {
        setPreferenceMessage('Allow desktop notifications in your browser to receive completion alerts.');
      }
    } catch {
      setPreferenceMessage('This browser could not update completion alerts.');
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/login');
      router.refresh();
    } catch (e) {
      console.error(e);
    }
  };

  const copyToClipboard = (text: string, type: 'key' | 'backup') => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      if (type === 'key') {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 2000);
      } else {
        setCopiedBackupCodes(true);
        setTimeout(() => setCopiedBackupCodes(false), 2000);
      }
    }
  };

  const isTotpEnabled = !!(twoFactorData?.totpEnabled !== undefined ? twoFactorData.totpEnabled : (twoFactorData?.enabled || currentUser?.totpEnabled));
  const qrCodeUrl = twoFactorData?.qrCodeUrl || twoFactorData?.qrCode || twoFactorData?.setupData?.qrCode;
  const secretKey = twoFactorData?.secret || twoFactorData?.setupData?.secret;

  return (
    <>
      <style>{`
        .settings-wrap {
          min-height: calc(100vh - 68px);
          background: #ffffff;
          padding: clamp(2.25rem, 3.5vw, 3.25rem) clamp(1rem, 3vw, 2rem) 4rem;
          color: #0f172a;
        }
        .settings-container {
          max-width: 820px;
          margin: 0 auto;
        }
        .settings-header {
          margin-bottom: 2rem;
        }
        .settings-title {
          font-size: clamp(1.6rem, 3vw, 2.1rem);
          font-weight: 800;
          letter-spacing: -0.035em;
          color: #0f172a;
          margin: 0 0 0.35rem 0;
          display: flex;
          align-items: center;
          gap: 0.65rem;
        }
        .settings-subtitle {
          color: #64748b;
          font-size: 0.95rem;
          margin: 0;
        }

        /* ── Cards ── */
        .settings-card {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 20px;
          padding: clamp(1.25rem, 2.5vw, 1.85rem);
          margin-bottom: 1.5rem;
          box-shadow: 0 2px 10px rgba(15, 23, 42, 0.03);
          transition: border-color 0.2s ease, box-shadow 0.2s ease;
        }
        .settings-card:hover {
          border-color: #cbd5e1;
          box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
        }
        .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 1.25rem;
          flex-wrap: wrap;
          gap: 0.75rem;
        }
        .card-title-group {
          display: flex;
          align-items: center;
          gap: 0.65rem;
        }
        .card-icon-pill {
          width: 38px;
          height: 38px;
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
        .card-desc {
          color: #64748b;
          font-size: 0.84rem;
          margin: 0.15rem 0 0 0;
        }

        /* ── Profile Grid ── */
        .profile-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 1rem 0;
          border-bottom: 1px solid #f1f5f9;
          flex-wrap: wrap;
          gap: 0.75rem;
        }
        .profile-row:last-child {
          border-bottom: none;
          padding-bottom: 0;
        }
        .profile-label {
          font-size: 0.88rem;
          color: #64748b;
          font-weight: 500;
        }
        .profile-value {
          font-size: 0.92rem;
          font-weight: 600;
          color: #0f172a;
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }
        .role-badge {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          padding: 0.25rem 0.65rem;
          border-radius: 9999px;
          font-size: 0.75rem;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        .role-badge.super_admin {
          background: #fef2f2;
          color: #dc2626;
          border: 1px solid #fecaca;
        }
        .role-badge.admin {
          background: #ecfdf5;
          color: #059669;
          border: 1px solid #a7f3d0;
        }
        .role-badge.moderator {
          background: #eff6ff;
          color: #2563eb;
          border: 1px solid #bfdbfe;
        }
        .role-badge.user {
          background: #f8fafc;
          color: #475569;
          border: 1px solid #e2e8f0;
        }

        /* ── Storage Progress ── */
        .storage-bar-wrap {
          margin-top: 1rem;
          padding-top: 1rem;
          border-top: 1px solid #f1f5f9;
        }
        .storage-bar-label {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 0.84rem;
          font-weight: 600;
          color: #475569;
          margin-bottom: 0.5rem;
        }
        .storage-track {
          width: 100%;
          height: 8px;
          background: #f1f5f9;
          border-radius: 9999px;
          overflow: hidden;
        }
        .storage-fill {
          height: 100%;
          background: linear-gradient(90deg, #10b981 0%, #059669 100%);
          border-radius: 9999px;
          transition: width 0.3s ease;
        }

        /* ── 2FA Section ── */
        .badge-2fa {
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          padding: 0.35rem 0.8rem;
          border-radius: 9999px;
          font-size: 0.8rem;
          font-weight: 700;
        }
        .badge-2fa.active {
          background: #ecfdf5;
          color: #059669;
          border: 1px solid #a7f3d0;
        }
        .badge-2fa.inactive {
          background: #fffbeb;
          color: #d97706;
          border: 1px solid #fde68a;
        }

        .twofa-setup-box {
          background: #f8fafc;
          border: 1.5px dashed #cbd5e1;
          border-radius: 16px;
          padding: clamp(1rem, 2.5vw, 1.5rem);
          margin-top: 1.25rem;
        }
        .setup-steps {
          display: flex;
          flex-direction: column;
          gap: 1.25rem;
        }
        .step-row {
          display: flex;
          align-items: flex-start;
          gap: 0.85rem;
        }
        .step-num {
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: #10b981;
          color: white;
          font-size: 0.75rem;
          font-weight: 700;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          margin-top: 2px;
        }
        .step-content {
          flex: 1;
        }
        .step-content h4 {
          margin: 0 0 0.35rem 0;
          font-size: 0.95rem;
          font-weight: 700;
          color: #0f172a;
        }
        .step-content p {
          margin: 0 0 0.75rem 0;
          font-size: 0.84rem;
          color: #64748b;
          line-height: 1.5;
        }

        .qr-wrapper {
          display: inline-block;
          background: white;
          padding: 10px;
          border-radius: 14px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.04);
          margin-bottom: 0.75rem;
        }
        .qr-wrapper img {
          display: block;
          max-width: 170px;
          height: auto;
          border-radius: 6px;
        }

        .secret-key-pill {
          display: inline-flex;
          align-items: center;
          gap: 0.65rem;
          padding: 0.5rem 0.85rem;
          background: white;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 0.85rem;
          color: #0f172a;
          word-break: break-all;
        }
        .btn-copy-secret {
          border: none;
          background: #f1f5f9;
          color: #475569;
          border-radius: 6px;
          padding: 0.25rem 0.5rem;
          font-size: 0.75rem;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 0.35rem;
          transition: all 0.15s ease;
        }
        .btn-copy-secret:hover {
          background: #e2e8f0;
          color: #0f172a;
        }

        /* ── Input and Action Buttons ── */
        .pin-verify-form {
          display: flex;
          align-items: center;
          gap: 0.65rem;
          flex-wrap: wrap;
          margin-top: 0.75rem;
        }
        .pin-input {
          padding: 0.65rem 1rem;
          border-radius: 11px;
          border: 1.5px solid #cbd5e1;
          font-size: 1.1rem;
          font-weight: 700;
          letter-spacing: 0.2em;
          text-align: center;
          width: 160px;
          background: white;
          color: #0f172a;
          outline: none;
          transition: border-color 0.2s ease;
        }
        .pin-input:focus {
          border-color: #10b981;
          box-shadow: 0 0 0 3px rgba(16, 185, 129, 0.15);
        }
        .btn-enable-2fa {
          padding: 0.68rem 1.25rem;
          border-radius: 11px;
          background: #10b981;
          color: white;
          font-size: 0.88rem;
          font-weight: 600;
          border: none;
          cursor: pointer;
          transition: all 0.2s ease;
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
        }
        .btn-enable-2fa:hover:not(:disabled) {
          background: #059669;
          transform: translateY(-1px);
        }
        .btn-enable-2fa:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        /* Backup codes container */
        .backup-codes-box {
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          padding: 1.15rem;
          margin-top: 1rem;
        }
        .backup-codes-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
          gap: 0.5rem;
          margin: 0.75rem 0;
        }
        .backup-code-item {
          background: white;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          padding: 0.45rem 0.65rem;
          font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
          font-size: 0.85rem;
          font-weight: 700;
          color: #0f172a;
          text-align: center;
          letter-spacing: 0.05em;
        }

        /* ── Preferences Toggle Rows ── */
        .pref-toggle-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 1rem 0;
          border-bottom: 1px solid #f1f5f9;
          gap: 1rem;
        }
        .pref-toggle-row:last-child {
          border-bottom: none;
          padding-bottom: 0;
        }
        .pref-text h4 {
          margin: 0 0 0.25rem 0;
          font-size: 0.95rem;
          font-weight: 650;
          color: #0f172a;
        }
        .pref-text p {
          margin: 0;
          font-size: 0.82rem;
          color: #64748b;
          line-height: 1.45;
        }

        /* Clean Switch */
        .switch {
          position: relative;
          display: inline-block;
          width: 48px;
          height: 26px;
          flex-shrink: 0;
        }
        .switch input {
          opacity: 0;
          width: 0;
          height: 0;
        }
        .slider {
          position: absolute;
          cursor: pointer;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background-color: #e2e8f0;
          transition: .25s cubic-bezier(0.4, 0, 0.2, 1);
          border-radius: 34px;
        }
        .slider:before {
          position: absolute;
          content: "";
          height: 20px;
          width: 20px;
          left: 3px;
          bottom: 3px;
          background-color: white;
          transition: .25s cubic-bezier(0.4, 0, 0.2, 1);
          border-radius: 50%;
          box-shadow: 0 2px 4px rgba(15, 23, 42, 0.15);
        }
        input:checked + .slider {
          background-color: #10b981;
        }
        input:checked + .slider:before {
          transform: translateX(22px);
        }

        /* Alert notifications */
        .alert-box {
          padding: 0.85rem 1.15rem;
          border-radius: 12px;
          font-size: 0.85rem;
          display: flex;
          align-items: center;
          gap: 0.65rem;
          margin-bottom: 1rem;
          line-height: 1.5;
        }
        .alert-box.success {
          background: #ecfdf5;
          color: #065f46;
          border: 1px solid #a7f3d0;
        }
        .alert-box.error {
          background: #fef2f2;
          color: #991b1b;
          border: 1px solid #fecaca;
        }

        /* ── Action Buttons ── */
        .btn-outline {
          padding: 0.55rem 1rem;
          border-radius: 10px;
          background: white;
          border: 1px solid #cbd5e1;
          color: #334155;
          font-size: 0.84rem;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          transition: all 0.18s ease;
          text-decoration: none;
        }
        .btn-outline:hover {
          background: #f8fafc;
          border-color: #94a3b8;
          color: #0f172a;
        }
        .btn-danger-outline {
          padding: 0.55rem 1rem;
          border-radius: 10px;
          background: white;
          border: 1px solid #fecaca;
          color: #dc2626;
          font-size: 0.84rem;
          font-weight: 600;
          cursor: pointer;
          display: inline-flex;
          align-items: center;
          gap: 0.45rem;
          transition: all 0.18s ease;
        }
        .btn-danger-outline:hover {
          background: #fef2f2;
          border-color: #f87171;
        }

        /* Mobile Adjustments */
        @media (max-width: 640px) {
          .settings-wrap {
            padding: 1rem 0.85rem 3rem;
          }
          .settings-card {
            border-radius: 16px;
            padding: 1.15rem 1rem;
          }
          .profile-row {
            flex-direction: column;
            align-items: flex-start;
            gap: 0.35rem;
          }
          .card-header {
            flex-direction: column;
            align-items: flex-start;
          }
          .pin-verify-form {
            flex-direction: column;
            align-items: stretch;
          }
          .pin-input {
            width: 100%;
          }
          .btn-enable-2fa {
            width: 100%;
            justify-content: center;
          }
          .btn-outline, .btn-danger-outline {
            width: 100%;
            justify-content: center;
          }
          .backup-codes-grid {
            grid-template-columns: 1fr 1fr;
          }
        }
      `}</style>

      <div className="settings-wrap">
        <div className="settings-container">
          
          {/* Header */}
          <div className="settings-header">
            <h1 className="settings-title">
              Account & Security
            </h1>
            <p className="settings-subtitle">
              Manage your profile, 2FA authenticator, cloud storage, and download preferences
            </p>
          </div>

          {/* Alert messages */}
          {setupSuccess && (
            <div className="alert-box success">
              <CheckCircle2 size={18} />
              <span>{setupSuccess}</span>
            </div>
          )}
          {setupError && (
            <div className="alert-box error">
              <ShieldAlert size={18} />
              <span>{setupError}</span>
            </div>
          )}

          {/* 1. Account Profile Card */}
          <div className="settings-card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-pill">
                  <User size={20} />
                </div>
                <div>
                  <h2 className="card-title">Profile Information</h2>
                  <p className="card-desc">Your verified account and access tier</p>
                </div>
              </div>

              {currentUser?.isAdmin && (
                <Link href="/admin" className="btn-outline">
                  <Shield size={14} color="#059669" />
                  <span>Admin Center</span>
                  <ChevronRight size={14} />
                </Link>
              )}
            </div>

            <div className="profile-row">
              <span className="profile-label">Email Address</span>
              <span className="profile-value">{currentUser?.email || (loadingUser ? 'Loading...' : 'Guest / Not Signed In')}</span>
            </div>

            <div className="profile-row">
              <span className="profile-label">Role & Privileges</span>
              <span className="profile-value">
                <span className={`role-badge ${currentUser?.role || 'user'}`}>
                  {currentUser?.role ? currentUser.role.replace('_', ' ') : (currentUser?.isAdmin ? 'ADMIN' : 'USER')}
                </span>
              </span>
            </div>

            <div className="profile-row">
              <span className="profile-label">Account Status</span>
              <span className="profile-value" style={{ color: '#059669' }}>
                <CheckCircle2 size={16} /> Active & Verified
              </span>
            </div>

            {/* Storage Quota */}
            <div className="storage-bar-wrap">
              <div className="storage-bar-label">
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <HardDrive size={15} color="#059669" /> Cloud Vault Storage
                </span>
                <span>{currentUser?.storageQuotaGb || 25} GB Included</span>
              </div>
              <div className="storage-track">
                <div className="storage-fill" style={{ width: '8%' }} />
              </div>
            </div>
          </div>

          {currentUser && <StorageProfile />}
          {/* 2. Two-Factor Authentication (2FA) */}
          <div className="settings-card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-pill" style={{ background: isTotpEnabled ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)', color: isTotpEnabled ? '#059669' : '#d97706' }}>
                  <ShieldCheck size={20} />
                </div>
                <div>
                  <h2 className="card-title">Two-Factor Authentication (2FA)</h2>
                  <p className="card-desc">Secure logins with Google Authenticator, Authy, or 1Password</p>
                </div>
              </div>

              <span className={`badge-2fa ${isTotpEnabled ? 'active' : 'inactive'}`}>
                {isTotpEnabled ? (
                  <>
                    <CheckCircle2 size={14} /> 2FA Active
                  </>
                ) : (
                  <>
                    <ShieldAlert size={14} /> Disabled (Optional)
                  </>
                )}
              </span>
            </div>

            {!isTotpEnabled ? (
              /* Setup 2FA Flow */
              <div className="twofa-setup-box">
                <div className="setup-steps">
                  <div className="step-row">
                    <div className="step-num">1</div>
                    <div className="step-content">
                      <h4>Scan QR code in Authenticator</h4>
                      <p>Open Google Authenticator, Authy, or 1Password on your phone and scan the code below:</p>
                      
                      {qrCodeUrl ? (
                        <div className="qr-wrapper">
                          <img src={qrCodeUrl} alt="2FA QR Code" style={{ width: 180, height: 180, display: 'block', borderRadius: 8 }} />
                        </div>
                      ) : (
                        <p style={{ color: '#94a3b8', fontStyle: 'italic', padding: '0.5rem 0' }}>Generating secure authenticator key...</p>
                      )}

                      {secretKey && (
                        <div style={{ marginTop: '0.75rem' }}>
                          <div style={{ fontSize: '0.78rem', color: '#64748b', marginBottom: '0.35rem' }}>Or enter secret key manually:</div>
                          <div className="secret-key-pill">
                            <span style={{ fontFamily: 'monospace', letterSpacing: '0.05em' }}>{secretKey}</span>
                            <button
                              type="button"
                              onClick={() => copyToClipboard(secretKey, 'key')}
                              className="btn-copy-secret"
                            >
                              {copiedKey ? <Check size={12} color="#059669" /> : <Copy size={12} />}
                              <span>{copiedKey ? 'Copied!' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="step-row">
                    <div className="step-num">2</div>
                    <div className="step-content">
                      <h4>Confirm 6-Digit Code</h4>
                      <p>Enter the 6-digit verification code from your authenticator app to finish activation:</p>
                      <form onSubmit={handleEnable2FA} className="pin-verify-form" autoComplete="off">
                        <input
                          type="text"
                          inputMode="numeric"
                          pattern="[0-9]*"
                          autoComplete="one-time-code"
                          name="two-factor-code"
                          id="two-factor-code"
                          maxLength={6}
                          placeholder="000000"
                          value={setupCode}
                          onChange={e => setSetupCode(e.target.value.replace(/\D/g, ''))}
                          className="pin-input"
                        />
                        <button
                          type="submit"
                          disabled={setupCode.length < 6 || twoFactorLoading}
                          className="btn-enable-2fa"
                        >
                          <Check size={16} />
                          <span>{twoFactorLoading ? 'Verifying...' : 'Enable 2FA'}</span>
                        </button>
                      </form>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* When 2FA is Active */
              <div>
                <p style={{ color: '#475569', fontSize: '0.9rem', lineHeight: 1.6, margin: '0 0 1.25rem 0' }}>
                  Two-factor authentication is active on your account. Every sign-in requires your 6-digit authenticator code or an emergency backup code.
                </p>

                {/* Emergency Backup Codes Section */}
                <div className="backup-codes-box">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
                    <div>
                      <h4 style={{ margin: '0 0 0.2rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                        Emergency Backup Codes
                      </h4>
                      <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748b' }}>
                        Use these 8-digit codes to sign in if you lose access to your phone or authenticator app.
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => setShowBackupCodes(!showBackupCodes)}
                        className="btn-outline"
                      >
                        {showBackupCodes ? <EyeOff size={14} /> : <Eye size={14} />}
                        <span>{showBackupCodes ? 'Hide Codes' : 'Show Codes'}</span>
                      </button>
                      {twoFactorData?.backupCodes && (
                        <button
                          type="button"
                          onClick={() => copyToClipboard(twoFactorData.backupCodes.join('\n'), 'backup')}
                          className="btn-outline"
                        >
                          {copiedBackupCodes ? <Check size={14} color="#059669" /> : <Copy size={14} />}
                          <span>{copiedBackupCodes ? 'Copied All!' : 'Copy All'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {showBackupCodes && twoFactorData?.backupCodes && (
                    <div className="backup-codes-grid">
                      {twoFactorData.backupCodes.map((code: string, i: number) => (
                        <div key={i} className="backup-code-item">
                          {code}
                        </div>
                      ))}
                    </div>
                  )}

                  <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={handleRegenerateBackupCodes}
                      disabled={twoFactorLoading}
                      className="btn-outline"
                      style={{ fontSize: '0.78rem' }}
                    >
                      <RotateCcw size={12} />
                      <span>Regenerate Codes</span>
                    </button>
                  </div>
                </div>

                {/* Disable 2FA button */}
                <div style={{ marginTop: '1.25rem', display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    onClick={handleDisable2FA}
                    disabled={twoFactorLoading}
                    className="btn-danger-outline"
                  >
                    <ShieldAlert size={14} />
                    <span>Disable Two-Factor Auth</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* 3. Preferences & Features Card */}
          <div className="settings-card">
            <div className="card-header">
              <div className="card-title-group">
                <div className="card-icon-pill">
                  <Sparkles size={20} />
                </div>
                <div>
                  <h2 className="card-title">Preferences & Downloads</h2>
                  <p className="card-desc">Personalize your media saving experience</p>
                </div>
              </div>
            </div>

            {!loadingUser && !currentUser?.isAdmin && <p className="card-desc">Watermark and image enhancement are managed by administrators.</p>}
            {preferenceMessage && <p role="status">{preferenceMessage}</p>}

            {/* Watermark toggle */}
            <div className="pref-toggle-row">
              <div className="pref-text">
                <h4>Watermark on Saved Videos</h4>
                <p>Add a subtle &quot;mediaload&quot; brand mark in the corner of downloaded clips</p>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={enableWatermark}
                  onChange={event => void saveDownloadPreference('enableWatermark', event.target.checked)}
                  disabled={!currentUser?.isAdmin || !preferencesLoaded || savingPref !== null}
                />
                <span className="slider" />
              </label>
            </div>

            {/* High-Fidelity Zoom Enhancement toggle */}
            <div className="pref-toggle-row">
              <div className="pref-text">
                <h4>High-Fidelity Image Zoom</h4>
                <p>Enable smooth pinch & click zoom on downloaded pictures and photo carousels</p>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={enableImageZoomEnhance}
                  onChange={event => void saveDownloadPreference('enableImageZoomEnhance', event.target.checked)}
                  disabled={!currentUser?.isAdmin || !preferencesLoaded || savingPref !== null}
                />
                <span className="slider" />
              </label>
            </div>

            {/* Completion notification */}
            <div className="pref-toggle-row">
              <div className="pref-text">
                <h4>Desktop Completion Alerts</h4>
                <p>Show a browser notification when a download finishes while the queue is open</p>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  checked={notifyComplete}
                  onChange={event => void toggleCompletionAlerts(event.target.checked)}
                />
                <span className="slider" />
              </label>
            </div>
          </div>

          {/* 4. Session & Sign Out */}
          <div className="settings-card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h3 style={{ margin: '0 0 0.25rem 0', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                Account Session
              </h3>
              <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748b' }}>
                Signed in securely with signed HMAC session token
              </p>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="btn-danger-outline"
              style={{ padding: '0.65rem 1.25rem' }}
            >
              <LogOut size={16} />
              <span>Sign Out</span>
            </button>
          </div>

        </div>
      </div>
    </>
  );
}
