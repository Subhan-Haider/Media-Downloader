'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { signInWithGoogle } from '@/lib/firebase';
import { 
  ShieldCheck, 
  Copy, 
  Check, 
  ArrowLeft, 
  KeyRound, 
  Mail, 
  Smartphone, 
  Loader2, 
  Sparkles, 
  AlertCircle,
  Lock,
  ArrowRight,
  Shield,
  RefreshCw,
  Zap,
  CheckCircle2,
  Download
} from 'lucide-react';
import Link from 'next/link';

export default function LoginPage() {
  const router = useRouter();

  // Initial Auth Check
  const [checkingSession, setCheckingSession] = useState(true);
  const [currentUser, setCurrentUser] = useState<{
    email: string | null;
    role: string | null;
    isAdmin: boolean;
    isSuperAdmin: boolean;
  } | null>(null);

  // Form State
  const [activeTab, setActiveTab] = useState<'password' | 'google' | 'email'>('password');
  const [emailInput, setEmailInput] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  // Email OTP Flow
  const [emailSent, setEmailSent] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  // 2FA Flow
  const [idToken, setIdToken] = useState<string | null>(null);
  const [authenticatedEmail, setAuthenticatedEmail] = useState<string | null>(null);
  const [step, setStep] = useState<'login' | 'verify_2fa' | 'setup_2fa' | 'show_backup_codes'>('login');
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [authMethod, setAuthMethod] = useState<'totp' | 'email' | 'backup'>('totp');
  const [emailFactorAvailable, setEmailFactorAvailable] = useState(true);
  const [backupCodeInput, setBackupCodeInput] = useState('');

  // 2FA Setup Data
  const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null);
  const [secretKey, setSecretKey] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [backupCodes, setBackupCodes] = useState<string[]>([]);
  const [copiedBackupCodes, setCopiedBackupCodes] = useState(false);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Check if session is already active
  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          if (data.authenticated && data.email) {
            setCurrentUser({
              email: data.email,
              role: data.role,
              isAdmin: data.isAdmin,
              isSuperAdmin: data.isSuperAdmin,
            });
          }
        }
      } catch (e) {
        console.error('Session check error', e);
      } finally {
        setCheckingSession(false);
      }
    }
    checkAuth();
  }, []);

  // Resend cooldown timer
  useEffect(() => {
    if (resendCooldown > 0) {
      const timer = setTimeout(() => setResendCooldown(c => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [resendCooldown]);

  // Google Sign-In Handler
  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    setInfoMessage(null);

    try {
      const user = await signInWithGoogle();
      const token = await user.getIdToken();
      setIdToken(token);
      setAuthenticatedEmail(user.email || null);

      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      });

      const data = await res.json();

      if (res.ok) {
        if (data.setup2FA) {
          setQrCodeUrl(data.qrCode);
          setSecretKey(data.secret);
          setStep('setup_2fa');
          setTimeout(() => inputRefs.current[0]?.focus(), 150);
        } else if (data.requires2FA) {
          setStep('verify_2fa');
          setAuthMethod(data.preferredMethod || 'totp');
          setTimeout(() => inputRefs.current[0]?.focus(), 150);
        } else if (data.success) {
          window.location.href = data.redirectUrl || '/';
        }
      } else {
        setError(data.error || 'Failed to authenticate');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'Google sign in was cancelled or encountered an error.');
    } finally {
      setLoading(false);
    }
  };

  // Send Email OTP Code
  const handleSendEmailOtp = async () => {
    if (!emailInput || !emailInput.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }
    if (resendCooldown > 0) return;

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput.trim(), purpose: 'login' }),
      });

      const data = await res.json();

      if (res.ok) {
        setEmailSent(true);
        setAuthenticatedEmail(emailInput.trim());
        setResendCooldown(60);
        setInfoMessage(data.message || `Verification code sent to ${emailInput.trim()}`);
        setDigits(['', '', '', '', '', '']);
        setTimeout(() => inputRefs.current[0]?.focus(), 150);
      } else {
        setError(data.error || 'Could not send verification email');
      }
    } catch (e) {
      setError('Network error while requesting verification code');
    } finally {
      setLoading(false);
    }
  };

  // Verify Email Login Code
  const handleVerifyEmailLogin = async (codeOverride?: string) => {
    const code = codeOverride || digits.join('');
    if (!code || code.length !== 6) {
      setError('Please enter all 6 digits');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: authenticatedEmail || emailInput.trim(),
          emailOtpCode: code,
        }),
      });

      const data = await res.json();

      if (res.ok) {
        if (data.setup2FA) {
          setQrCodeUrl(data.qrCode);
          setSecretKey(data.secret);
          setStep('setup_2fa');
          setDigits(['', '', '', '', '', '']);
          setTimeout(() => inputRefs.current[0]?.focus(), 150);
        } else if (data.requires2FA) {
          setStep('verify_2fa');
          setAuthMethod(data.preferredMethod || 'totp');
          setDigits(['', '', '', '', '', '']);
          setTimeout(() => inputRefs.current[0]?.focus(), 150);
        } else if (data.success) {
          window.location.href = data.redirectUrl || '/';
        }
      } else {
        setError(data.error || 'Invalid verification code');
        setDigits(['', '', '', '', '', '']);
        setTimeout(() => inputRefs.current[0]?.focus(), 100);
      }
    } catch (e) {
      setError('Failed to verify code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: emailInput }),
      });
      const data = await response.json();
      if (response.ok) setInfoMessage(data.message);
      else setError(data.error);
    } catch {
      setError('Could not request a reset. Try again shortly.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordLogin = async () => {
    setLoading(true);
    setError(null);
    setInfoMessage(null);
    try {
      const email = emailInput.trim().toLowerCase();
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Sign-in failed. Please try again.');
      } else if (data.requires2FA || data.setup2FA) {
        setAuthenticatedEmail(email);
        setIdToken(null);
        setEmailFactorAvailable(data.hasEmailOtp === true);
        setDigits(['', '', '', '', '', '']);
        setAuthMethod(data.preferredMethod === 'email' ? 'totp' : data.preferredMethod || 'totp');
        if (data.setup2FA) {
          setQrCodeUrl(data.qrCode);
          setSecretKey(data.secret);
        }
        setStep(data.setup2FA ? 'setup_2fa' : 'verify_2fa');
        if (!data.setup2FA && data.preferredMethod === 'email') {
          await handleSend2FAEmailOtp(email);
        }
      } else if (data.success) {
        setPassword('');
        window.location.href = data.redirectUrl || '/';
      }
    } catch {
      setError('Connection error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Verify 2FA (TOTP / Email / Backup)
  const handleVerify2FA = async (codeOverride?: string) => {
    const code = authMethod === 'backup' ? backupCodeInput.trim() : (codeOverride || digits.join(''));
    if (!code) {
      setError('Please enter your authentication code');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload: any = {
        totpCode: code,
        authMethod,
      };

      if (idToken) {
        payload.idToken = idToken;
      } else if (authenticatedEmail) {
        payload.email = authenticatedEmail;
        if (activeTab === 'password') payload.password = password;
      }

      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        setPassword('');
        if (data.backupCodes && data.backupCodes.length > 0) {
          setBackupCodes(data.backupCodes);
          setStep('show_backup_codes');
        } else {
          window.location.href = data.redirectUrl || '/';
        }
      } else {
        setError(data.error || 'Invalid 2FA code. Please try again.');
        if (authMethod !== 'backup') {
          setDigits(['', '', '', '', '', '']);
          setTimeout(() => inputRefs.current[0]?.focus(), 100);
        }
      }
    } catch (e) {
      setError('Verification error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Skip 2FA / Disable 2FA setup
  const handleSkip2FA = async () => {
    setLoading(true);
    setError(null);
    try {
      const payload: any = {
        skip2FA: true,
      };
      if (idToken) {
        payload.idToken = idToken;
      } else if (authenticatedEmail) {
        payload.email = authenticatedEmail;
      }

      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        window.location.href = data.redirectUrl || '/';
      } else {
        setError(data.error || 'Failed to complete sign in without 2FA');
      }
    } catch (e) {
      setError('Connection error. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  // Send 2FA Email Code (if user chooses email 2FA)
  const handleSend2FAEmailOtp = async (emailOverride?: string) => {
    if (resendCooldown > 0) return;
    setLoading(true);
    setError(null);

    try {
      const payload: any = { purpose: '2fa' };
      if (emailOverride) payload.email = emailOverride;
      else if (idToken) payload.idToken = idToken;
      else if (authenticatedEmail) payload.email = authenticatedEmail;

      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok) {
        setAuthMethod('email');
        setResendCooldown(60);
        setInfoMessage(data.message || 'Verification code sent to your email.');
        setDigits(['', '', '', '', '', '']);
        setTimeout(() => inputRefs.current[0]?.focus(), 100);
      } else {
        setError(data.error || 'Failed to send 2FA email');
      }
    } catch (e) {
      setError('Network error');
    } finally {
      setLoading(false);
    }
  };

  // Digit Input Handlers (auto-advance, backspace, paste)
  const handleDigitChange = (index: number, val: string) => {
    const cleaned = val.replace(/\D/g, '');

    // Handle full paste
    if (cleaned.length > 1) {
      const nextDigits = [...digits];
      for (let i = 0; i < 6; i++) {
        nextDigits[i] = cleaned[i] || '';
      }
      setDigits(nextDigits);

      if (cleaned.length === 6) {
        if (step === 'login' && emailSent) {
          handleVerifyEmailLogin(cleaned);
        } else if (step === 'verify_2fa' || step === 'setup_2fa') {
          handleVerify2FA(cleaned);
        }
      } else {
        const nextIdx = Math.min(cleaned.length, 5);
        inputRefs.current[nextIdx]?.focus();
      }
      return;
    }

    const nextDigits = [...digits];
    nextDigits[index] = cleaned;
    setDigits(nextDigits);

    if (cleaned && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }

    const fullCode = nextDigits.join('');
    if (fullCode.length === 6 && !nextDigits.includes('')) {
      if (step === 'login' && emailSent) {
        handleVerifyEmailLogin(fullCode);
      } else if (step === 'verify_2fa' || step === 'setup_2fa') {
        handleVerify2FA(fullCode);
      }
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'Enter') {
      const code = digits.join('');
      if (code.length === 6) {
        if (step === 'login' && emailSent) handleVerifyEmailLogin(code);
        else handleVerify2FA(code);
      }
    }
  };

  const handleCopySecret = () => {
    if (secretKey) {
      navigator.clipboard.writeText(secretKey);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    }
  };

  const handleCopyBackupCodes = () => {
    if (backupCodes.length > 0) {
      navigator.clipboard.writeText(backupCodes.join('\n'));
      setCopiedBackupCodes(true);
      setTimeout(() => setCopiedBackupCodes(false), 2000);
    }
  };

  const handleLogout = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      setCurrentUser(null);
      router.refresh();
    } catch (e) {
      console.error(e);
    }
  };

  const resetAll = () => {
    setPassword('');
    setEmailFactorAvailable(true);
    setStep('login');
    setEmailSent(false);
    setError(null);
    setInfoMessage(null);
    setDigits(['', '', '', '', '', '']);
    setIdToken(null);
    setAuthenticatedEmail(null);
    setAuthMethod('totp');
    setBackupCodeInput('');
  };

  if (checkingSession) {
    return (
      <div style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Loader2 size={32} className="animate-spin text-emerald-600" style={{ animation: 'spin 1s linear infinite' }} />
      </div>
    );
  }

  return (
    <div style={{
      minHeight: 'calc(100vh - 120px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '2rem 1rem',
      background: '#ffffff',
      fontFamily: 'inherit',
      position: 'relative'
    }}>
      
      {/* Background ambient light */}
      <div style={{
        position: 'absolute',
        top: '15%',
        left: '50%',
        transform: 'translateX(-50%)',
        width: '600px',
        height: '400px',
        background: 'radial-gradient(circle, rgba(16, 185, 129, 0.08) 0%, rgba(5, 150, 105, 0.03) 50%, transparent 80%)',
        pointerEvents: 'none',
        zIndex: 0
      }} />

      <div style={{
        position: 'relative',
        zIndex: 1,
        width: '100%',
        maxWidth: '460px',
        background: '#ffffff',
        borderRadius: '28px',
        border: '1px solid #e5e7eb',
        boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(16, 185, 129, 0.05)',
        padding: '2.5rem 2rem',
        textAlign: 'center',
        transition: 'all 0.3s ease'
      }}>

        {/* Brand Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px', marginBottom: '1.25rem' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(16, 185, 129, 0.3)'
          }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
          </div>
          <span style={{ fontSize: '1.5rem', fontWeight: 800, letterSpacing: '-0.03em', color: '#0f172a' }}>
            Media<span style={{ color: '#059669' }}>Load</span>
          </span>
        </div>

        {/* ALREADY LOGGED IN VIEW */}
        {currentUser ? (
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '9999px',
              background: '#ecfdf5',
              color: '#059669',
              fontSize: '0.85rem',
              fontWeight: 700,
              marginBottom: '1.25rem'
            }}>
              <CheckCircle2 size={16} />
              <span>Signed In</span>
            </div>

            <h1 style={{ fontSize: '1.5rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.5rem 0' }}>
              Welcome Back
            </h1>
            <p style={{ fontSize: '0.95rem', color: '#64748b', margin: '0 0 1.5rem 0', wordBreak: 'break-all' }}>
              {currentUser.email}
            </p>

            <div style={{ display: 'inline-block', padding: '4px 12px', borderRadius: '8px', background: '#f1f5f9', color: '#334155', fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '2rem' }}>
              Role: {currentUser.role?.replace('_', ' ') || 'User'}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {currentUser.isAdmin ? (
                <Link
                  href="/admin"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '0.85rem',
                    borderRadius: '14px',
                    background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                    color: 'white',
                    fontWeight: 700,
                    textDecoration: 'none',
                    boxShadow: '0 8px 18px rgba(16, 185, 129, 0.25)'
                  }}
                >
                  <Shield size={18} />
                  Open Admin Dashboard
                </Link>
              ) : (
                <Link
                  href="/"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    padding: '0.85rem',
                    borderRadius: '14px',
                    background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                    color: 'white',
                    fontWeight: 700,
                    textDecoration: 'none',
                    boxShadow: '0 8px 18px rgba(16, 185, 129, 0.25)'
                  }}
                >
                  <Download size={18} />
                  Go to Downloader
                </Link>
              )}

              <button
                onClick={handleLogout}
                style={{
                  padding: '0.8rem',
                  borderRadius: '14px',
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  color: '#ef4444',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.2s'
                }}
              >
                Sign Out
              </button>
            </div>
          </div>
        ) : step === 'login' ? (
          /* STEP 1: LOGIN (GOOGLE OR EMAIL) */
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 12px',
              borderRadius: '9999px',
              background: '#eef2ff',
              color: '#4f46e5',
              fontSize: '0.78rem',
              fontWeight: 700,
              marginBottom: '0.75rem'
            }}>
              <Lock size={12} />
              <span>Authorized Users Only</span>
            </div>
            <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.4rem 0', letterSpacing: '-0.02em' }}>
              Sign in to your account
            </h1>
            <p style={{ fontSize: '0.9rem', color: '#64748b', margin: '0 0 1.5rem 0' }}>
              Access your downloads, high-speed queue, and private vault.
            </p>

            {/* Login Tabs */}
            <div style={{
              display: 'flex',
              background: '#f1f5f9',
              padding: '4px',
              borderRadius: '14px',
              marginBottom: '1.5rem',
              gap: '4px'
            }}>
              <button
                type="button"
                disabled={loading}
                onClick={() => { setActiveTab('password'); setError(null); setInfoMessage(null); setEmailSent(false); }}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: 'none',
                  background: activeTab === 'password' ? '#ffffff' : 'transparent',
                  color: activeTab === 'password' ? '#0f172a' : '#64748b',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                }}
              >
                Password
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => { setActiveTab('google'); setPassword(''); setError(null); setInfoMessage(null); setEmailSent(false); }}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: 'none',
                  background: activeTab === 'google' ? '#ffffff' : 'transparent',
                  color: activeTab === 'google' ? '#0f172a' : '#64748b',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  boxShadow: activeTab === 'google' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                  transition: 'all 0.2s'
                }}
              >
                Google 1-Tap
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => { setActiveTab('email'); setPassword(''); setError(null); setInfoMessage(null); }}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  borderRadius: '10px',
                  border: 'none',
                  background: activeTab === 'email' ? '#ffffff' : 'transparent',
                  color: activeTab === 'email' ? '#0f172a' : '#64748b',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  boxShadow: activeTab === 'email' ? '0 2px 6px rgba(0,0,0,0.06)' : 'none',
                  transition: 'all 0.2s'
                }}
              >
                Email Code
              </button>
            </div>

            {/* Error & Info Alerts */}
            {error && (
              <div style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '8px',
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: '0.85rem',
                marginBottom: '1.25rem',
                textAlign: 'left'
              }}>
                <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
                <div style={{ flex: 1 }}>
                  <div>{error}</div>
                  {error.toLowerCase().includes('authorized') && (
                    <div style={{ marginTop: '6px' }}>
                      <a 
                        href="https://support.subhanh.com/" 
                        target="_blank" 
                        rel="noopener noreferrer" 
                        style={{ color: '#b91c1c', fontWeight: 700, textDecoration: 'underline', fontSize: '0.8rem' }}
                      >
                        Request access via Support &rarr;
                      </a>
                    </div>
                  )}
                </div>
              </div>
            )}

            {infoMessage && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                color: '#15803d',
                fontSize: '0.85rem',
                marginBottom: '1.25rem',
                textAlign: 'left'
              }}>
                <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                <span>{infoMessage}</span>
              </div>
            )}

            {activeTab === 'password' ? (
              <form onSubmit={(event) => { event.preventDefault(); void handlePasswordLogin(); }}
                style={{ display: 'grid', gap: '0.9rem', textAlign: 'left', color: '#334155' }}>
                <label style={{ display: 'grid', gap: '6px', fontSize: '0.85rem', fontWeight: 600 }}>
                  Email address
                  <input type="email" autoComplete="username" required disabled={loading} value={emailInput}
                    onChange={(event) => setEmailInput(event.target.value)}
                    style={{ padding: '0.85rem 1rem', border: '1.5px solid #e2e8f0', borderRadius: '14px', color: '#0f172a' }} />
                </label>
                <label style={{ display: 'grid', gap: '6px', fontSize: '0.85rem', fontWeight: 600 }}>
                  Password
                  <input type="password" autoComplete="current-password" required disabled={loading} value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    style={{ padding: '0.85rem 1rem', border: '1.5px solid #e2e8f0', borderRadius: '14px', color: '#0f172a' }} />
                </label>
                <button type="submit" disabled={loading}
                  style={{ padding: '0.85rem', border: 'none', borderRadius: '14px', background: '#047857', color: 'white', fontWeight: 700 }}>
                  {loading ? 'Signing in…' : 'Sign in'}
                </button>
                <button type="button" disabled={loading} onClick={() => void handlePasswordReset()}
                  style={{ justifySelf: 'start', border: 0, background: 'transparent', color: '#047857', fontWeight: 600, cursor: 'pointer' }}>
                  Forgot password?
                </button>
              </form>
            ) : activeTab === 'google' ? (
              /* Google Sign In Button */
              <div>
                <button
                  type="button"
                  onClick={handleGoogleLogin}
                  disabled={loading}
                  style={{
                    width: '100%',
                    padding: '0.9rem 1.25rem',
                    borderRadius: '16px',
                    border: '1.5px solid #e2e8f0',
                    background: '#ffffff',
                    color: '#0f172a',
                    fontWeight: 700,
                    fontSize: '0.95rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '12px',
                    cursor: loading ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.04)',
                    transition: 'all 0.2s',
                    opacity: loading ? 0.7 : 1
                  }}
                >
                  {loading ? (
                    <Loader2 size={20} className="animate-spin text-emerald-600" />
                  ) : (
                    <svg width="20" height="20" viewBox="0 0 24 24">
                      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"/>
                      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24Z"/>
                      <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15Z"/>
                      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98Z"/>
                    </svg>
                  )}
                  <span>Continue with Google</span>
                </button>

                <div style={{ marginTop: '1.5rem', display: 'flex', alignItems: 'center', gap: '8px', justifyContent: 'center', color: '#94a3b8', fontSize: '0.8rem' }}>
                  <ShieldCheck size={14} color="#10b981" />
                  <span>Instant 1-click verification & 2FA protection</span>
                </div>
              </div>
            ) : (
              /* Email OTP Sign In Form */
              <div>
                {!emailSent ? (
                  <form onSubmit={(e) => { e.preventDefault(); handleSendEmailOtp(); }}>
                    <div style={{ marginBottom: '1rem', textAlign: 'left' }}>
                      <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '6px' }}>
                        Email Address
                      </label>
                      <div style={{ position: 'relative' }}>
                        <Mail size={18} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                        <input
                          type="email"
                          placeholder="you@example.com"
                          value={emailInput}
                          onChange={(e) => setEmailInput(e.target.value)}
                          required
                          style={{
                            width: '100%',
                            padding: '0.85rem 1rem 0.85rem 2.6rem',
                            borderRadius: '14px',
                            border: '1.5px solid #e2e8f0',
                            fontSize: '0.95rem',
                            outline: 'none',
                            color: '#0f172a',
                            boxSizing: 'border-box'
                          }}
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={loading || !emailInput}
                      style={{
                        width: '100%',
                        padding: '0.85rem',
                        borderRadius: '14px',
                        background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                        color: 'white',
                        fontWeight: 700,
                        fontSize: '0.95rem',
                        border: 'none',
                        cursor: loading ? 'not-allowed' : 'pointer',
                        boxShadow: '0 8px 18px rgba(16, 185, 129, 0.25)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        opacity: loading ? 0.7 : 1
                      }}
                    >
                      {loading ? <Loader2 size={18} className="animate-spin" /> : <Zap size={18} />}
                      <span>Send Verification Code</span>
                    </button>
                  </form>
                ) : (
                  <div>
                    <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1.25rem' }}>
                      Enter the 6-digit code sent to <strong>{authenticatedEmail}</strong>
                    </p>

                    {/* 6 Digit Input Boxes */}
                    <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginBottom: '1.5rem' }}>
                      {digits.map((digit, i) => (
                        <input
                          key={i}
                          ref={(el) => { inputRefs.current[i] = el; }}
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={digit}
                          onChange={(e) => handleDigitChange(i, e.target.value)}
                          onKeyDown={(e) => handleKeyDown(i, e)}
                          style={{
                            width: '46px',
                            height: '52px',
                            borderRadius: '12px',
                            border: digit ? '2px solid #059669' : '1.5px solid #e2e8f0',
                            textAlign: 'center',
                            fontSize: '1.35rem',
                            fontWeight: 800,
                            color: '#0f172a',
                            background: digit ? '#f0fdf4' : '#ffffff',
                            outline: 'none',
                            boxShadow: digit ? '0 2px 8px rgba(16, 185, 129, 0.15)' : 'none',
                            transition: 'all 0.15s'
                          }}
                        />
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleVerifyEmailLogin()}
                      disabled={loading || digits.join('').length !== 6}
                      style={{
                        width: '100%',
                        padding: '0.85rem',
                        borderRadius: '14px',
                        background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                        color: 'white',
                        fontWeight: 700,
                        fontSize: '0.95rem',
                        border: 'none',
                        cursor: loading ? 'not-allowed' : 'pointer',
                        boxShadow: '0 8px 18px rgba(16, 185, 129, 0.25)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '8px',
                        marginBottom: '1rem'
                      }}
                    >
                      {loading ? <Loader2 size={18} className="animate-spin" /> : <ArrowRight size={18} />}
                      <span>Verify & Continue</span>
                    </button>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.825rem' }}>
                      <button
                        type="button"
                        onClick={() => setEmailSent(false)}
                        style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer' }}
                      >
                        Change Email
                      </button>
                      <button
                        type="button"
                        onClick={handleSendEmailOtp}
                        disabled={resendCooldown > 0}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: resendCooldown > 0 ? '#94a3b8' : '#059669',
                          fontWeight: 600,
                          cursor: resendCooldown > 0 ? 'default' : 'pointer'
                        }}
                      >
                        {resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Access Key & Support Portal Links */}
            <div style={{
              marginTop: '1.75rem',
              paddingTop: '1.25rem',
              borderTop: '1px solid #f1f5f9',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem',
              textAlign: 'center'
            }}>
              <div style={{ fontSize: '0.85rem', color: '#64748b' }}>
                Have an Access Key or Private Space?{' '}
                <Link
                  href="/private"
                  style={{
                    color: '#059669',
                    fontWeight: 700,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}
                >
                  <KeyRound size={13} />
                  <span>Enter Private Portal &rarr;</span>
                </Link>
              </div>

              <div style={{ fontSize: '0.8rem', color: '#94a3b8' }}>
                Need account authorization?{' '}
                <a
                  href="https://support.subhanh.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    color: '#4f46e5',
                    fontWeight: 600,
                    textDecoration: 'none'
                  }}
                >
                  Contact Support &rarr;
                </a>
              </div>
            </div>
          </div>
        ) : step === 'verify_2fa' ? (
          /* STEP 2: VERIFY 2FA */
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '9999px',
              background: '#ecfdf5',
              color: '#059669',
              fontSize: '0.825rem',
              fontWeight: 700,
              marginBottom: '1.25rem'
            }}>
              <Shield size={14} />
              <span>Two-Factor Authentication</span>
            </div>

            <h1 style={{ fontSize: '1.45rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.4rem 0' }}>
              Security Verification
            </h1>
            <p style={{ fontSize: '0.9rem', color: '#64748b', margin: '0 0 1.5rem 0' }}>
              {authMethod === 'backup'
                ? 'Enter one of your 8-character emergency backup recovery codes.'
                : authMethod === 'email'
                ? `Enter the 6-digit code sent to ${authenticatedEmail}.`
                : 'Open your Authenticator app (Google Authenticator, Authy, or 1Password) and enter the 6-digit code.'}
            </p>

            {error && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: '0.85rem',
                marginBottom: '1.25rem',
                textAlign: 'left'
              }}>
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            {infoMessage && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '0.75rem 1rem',
                borderRadius: '12px',
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                color: '#15803d',
                fontSize: '0.85rem',
                marginBottom: '1.25rem',
                textAlign: 'left'
              }}>
                <CheckCircle2 size={16} style={{ flexShrink: 0 }} />
                <span>{infoMessage}</span>
              </div>
            )}

            {authMethod === 'backup' ? (
              <div style={{ marginBottom: '1.5rem' }}>
                <input
                  type="text"
                  placeholder="e.g. a1b2-c3d4"
                  value={backupCodeInput}
                  onChange={(e) => setBackupCodeInput(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.85rem 1rem',
                    borderRadius: '14px',
                    border: '1.5px solid #e2e8f0',
                    fontSize: '1.1rem',
                    fontWeight: 700,
                    textAlign: 'center',
                    letterSpacing: '0.1em',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>
            ) : (
              /* 6-Digit Verification Boxes */
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginBottom: '1.5rem' }}>
                {digits.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => { inputRefs.current[i] = el; }}
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleDigitChange(i, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(i, e)}
                    style={{
                      width: '46px',
                      height: '52px',
                      borderRadius: '12px',
                      border: digit ? '2px solid #059669' : '1.5px solid #e2e8f0',
                      textAlign: 'center',
                      fontSize: '1.35rem',
                      fontWeight: 800,
                      color: '#0f172a',
                      background: digit ? '#f0fdf4' : '#ffffff',
                      outline: 'none',
                      transition: 'all 0.15s'
                    }}
                  />
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => handleVerify2FA()}
              disabled={loading || (authMethod === 'backup' ? !backupCodeInput : digits.join('').length !== 6)}
              style={{
                width: '100%',
                padding: '0.85rem',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                color: 'white',
                fontWeight: 700,
                fontSize: '0.95rem',
                border: 'none',
                cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: '0 8px 18px rgba(16, 185, 129, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                marginBottom: '1.25rem'
              }}
            >
              {loading ? <Loader2 size={18} className="animate-spin" /> : <Lock size={18} />}
              <span>Verify Code</span>
            </button>

            {/* Alternative 2FA options */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '0.85rem' }}>
              {emailFactorAvailable && authMethod !== 'backup' && (
                <button
                  type="button"
                  disabled={loading || resendCooldown > 0}
                  onClick={() => void handleSend2FAEmailOtp()}
                  style={{ background: 'transparent', border: 'none', color: '#059669', fontWeight: 600, cursor: 'pointer' }}
                >
                  {authMethod === 'email' ? 'Resend email code' : 'Send code to email instead'}
                </button>
              )}

              {authMethod !== 'backup' ? (
                <button
                  type="button"
                  onClick={() => { setAuthMethod('backup'); setError(null); }}
                  style={{ background: 'transparent', border: 'none', color: '#64748b', cursor: 'pointer' }}
                >
                  Use emergency backup recovery code
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => { setAuthMethod('totp'); setError(null); }}
                  style={{ background: 'transparent', border: 'none', color: '#059669', fontWeight: 600, cursor: 'pointer' }}
                >
                  Use Authenticator app code instead
                </button>
              )}

              <button
                type="button"
                onClick={resetAll}
                style={{ background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer', marginTop: '4px' }}
              >
                Back to Sign In
              </button>
            </div>
          </div>
        ) : step === 'setup_2fa' ? (
          /* STEP 3: SETUP 2FA (FIRST TIME SETUP) */
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '9999px',
              background: '#ecfdf5',
              color: '#059669',
              fontSize: '0.825rem',
              fontWeight: 700,
              marginBottom: '1rem'
            }}>
              <Shield size={14} />
              <span>2FA Setup Required</span>
            </div>

            <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.35rem 0' }}>
              Set up Authenticator App
            </h1>
            <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '0 0 1.25rem 0' }}>
              Scan the QR code below using Google Authenticator, Authy, or Apple Passwords.
            </p>

            {/* QR Code Frame */}
            {qrCodeUrl && (
              <div style={{
                display: 'inline-block',
                padding: '12px',
                borderRadius: '16px',
                background: '#ffffff',
                border: '1.5px solid #e2e8f0',
                boxShadow: '0 4px 14px rgba(0,0,0,0.06)',
                marginBottom: '1rem'
              }}>
                <img src={qrCodeUrl} alt="2FA QR Code" width={180} height={180} style={{ display: 'block', borderRadius: '8px' }} />
              </div>
            )}

            {/* Manual Secret Key */}
            {secretKey && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 12px',
                borderRadius: '10px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                marginBottom: '1.25rem',
                fontSize: '0.8rem',
                fontFamily: 'monospace'
              }}>
                <span style={{ color: '#334155', letterSpacing: '0.05em' }}>{secretKey}</span>
                <button
                  type="button"
                  onClick={handleCopySecret}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: copiedSecret ? '#ecfdf5' : 'transparent',
                    border: 'none',
                    color: copiedSecret ? '#059669' : '#64748b',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: '4px 8px',
                    borderRadius: '6px'
                  }}
                >
                  {copiedSecret ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            )}

            <p style={{ fontSize: '0.85rem', color: '#0f172a', fontWeight: 600, marginBottom: '0.75rem' }}>
              Enter the 6-digit code from your app to activate:
            </p>

            {/* 6 Digit Input Boxes */}
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', marginBottom: '1.25rem' }}>
              {digits.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => { inputRefs.current[i] = el; }}
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={digit}
                  onChange={(e) => handleDigitChange(i, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(i, e)}
                  style={{
                    width: '44px',
                    height: '50px',
                    borderRadius: '12px',
                    border: digit ? '2px solid #059669' : '1.5px solid #e2e8f0',
                    textAlign: 'center',
                    fontSize: '1.35rem',
                    fontWeight: 800,
                    color: '#0f172a',
                    outline: 'none',
                    transition: 'all 0.15s'
                  }}
                />
              ))}
            </div>

            {error && (
              <div style={{ color: '#ef4444', fontSize: '0.85rem', marginBottom: '1rem' }}>
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={() => handleVerify2FA()}
              disabled={loading || digits.join('').length !== 6}
              style={{
                width: '100%',
                padding: '0.85rem',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                color: 'white',
                fontWeight: 700,
                fontSize: '0.95rem',
                border: 'none',
                cursor: loading ? 'not-allowed' : 'pointer',
                boxShadow: '0 8px 18px rgba(16, 185, 129, 0.25)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px'
              }}
            >
              {loading ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />}
              <span>Verify & Activate 2FA</span>
            </button>

            <button
              type="button"
              onClick={activeTab === 'password' ? resetAll : handleSkip2FA}
              disabled={loading}
              style={{
                width: '100%',
                marginTop: '0.75rem',
                padding: '0.75rem',
                borderRadius: '14px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                color: '#64748b',
                fontWeight: 600,
                fontSize: '0.88rem',
                cursor: loading ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                transition: 'all 0.15s'
              }}
              onMouseEnter={e => { e.currentTarget.style.background = '#f1f5f9'; e.currentTarget.style.color = '#0f172a'; }}
              onMouseLeave={e => { e.currentTarget.style.background = '#f8fafc'; e.currentTarget.style.color = '#64748b'; }}
            >
              <span>{activeTab === 'password' ? 'Back to sign in' : 'Skip for now (I don’t need 2FA)'}</span>
            </button>
          </div>
        ) : (
          /* STEP 4: BACKUP CODES DISPLAY (SAVED SAFELY) */
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '9999px',
              background: '#ecfdf5',
              color: '#059669',
              fontSize: '0.85rem',
              fontWeight: 700,
              marginBottom: '1rem'
            }}>
              <CheckCircle2 size={16} />
              <span>2FA Activated!</span>
            </div>

            <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.4rem 0' }}>
              Save Your Backup Codes
            </h1>
            <p style={{ fontSize: '0.85rem', color: '#64748b', margin: '0 0 1.25rem 0' }}>
              Save these one-time codes in a safe place. If you ever lose access to your authenticator app, each code can be used once to log in.
            </p>

            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '8px',
              padding: '1rem',
              borderRadius: '16px',
              background: '#f8fafc',
              border: '1.5px solid #e2e8f0',
              fontFamily: 'monospace',
              fontSize: '0.9rem',
              fontWeight: 700,
              color: '#0f172a',
              marginBottom: '1.25rem'
            }}>
              {backupCodes.map((code, idx) => (
                <div key={idx} style={{ padding: '4px', background: '#ffffff', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                  {code}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '8px', marginBottom: '1.5rem' }}>
              <button
                type="button"
                onClick={handleCopyBackupCodes}
                style={{
                  flex: 1,
                  padding: '0.75rem',
                  borderRadius: '12px',
                  background: copiedBackupCodes ? '#ecfdf5' : '#ffffff',
                  border: '1.5px solid ' + (copiedBackupCodes ? '#10b981' : '#e2e8f0'),
                  color: copiedBackupCodes ? '#059669' : '#0f172a',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  cursor: 'pointer'
                }}
              >
                {copiedBackupCodes ? <Check size={16} /> : <Copy size={16} />}
                <span>{copiedBackupCodes ? 'Copied to Clipboard' : 'Copy All Codes'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => { window.location.href = '/'; }}
              style={{
                width: '100%',
                padding: '0.85rem',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #059669 0%, #10b981 100%)',
                color: 'white',
                fontWeight: 700,
                fontSize: '0.95rem',
                border: 'none',
                cursor: 'pointer',
                boxShadow: '0 8px 18px rgba(16, 185, 129, 0.25)'
              }}
            >
              Continue to Application
            </button>
          </div>
        )}

      </div>

    </div>
  );
}
