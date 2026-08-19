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
  RefreshCw
} from 'lucide-react';
import Link from 'next/link';

export default function LoginPage() {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [currentUser, setCurrentUser] = useState<{ email: string | null; isAdmin: boolean } | null>(null);

  const [idToken, setIdToken] = useState<string | null>(null);
  const [totpState, setTotpState] = useState<'none' | 'setup' | 'verify'>('none');
  const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null);
  const [secretKey, setSecretKey] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [authMethod, setAuthMethod] = useState<'totp' | 'email'>('totp');
  const [emailCountdown, setEmailCountdown] = useState(0);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);
  const router = useRouter();

  // Check if already authenticated
  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch('/api/auth/me');
        if (res.ok) {
          const data = await res.json();
          if (data.isAdmin) {
            setCurrentUser({ email: data.email, isAdmin: true });
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setCheckingSession(false);
      }
    }
    checkAuth();
  }, []);

  // Email resend countdown timer
  useEffect(() => {
    if (emailCountdown > 0) {
      const timer = setTimeout(() => setEmailCountdown(c => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [emailCountdown]);

  const handleLogin = async () => {
    setLoading(true);
    setError(null);
    try {
      const user = await signInWithGoogle();
      const token = await user.getIdToken();
      setIdToken(token);

      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token }),
      });

      const data = await res.json();

      if (res.ok) {
        if (data.setupTotp) {
          setQrCodeUrl(data.qrCode);
          setSecretKey(data.secret);
          setTotpState('setup');
          setTimeout(() => inputRefs.current[0]?.focus(), 150);
        } else if (data.requiresTotp) {
          setTotpState('verify');
          setTimeout(() => inputRefs.current[0]?.focus(), 150);
        } else if (data.success) {
          router.push('/admin');
          router.refresh();
        }
      } else {
        setError(data.error || 'Failed to authenticate');
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || 'An error occurred during sign in');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyTotp = async (codeOverride?: string) => {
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
        body: JSON.stringify({ idToken, totpCode: code, authMethod }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        router.push('/admin');
        router.refresh();
      } else {
        setError(data.error || 'Invalid 2FA code');
        // Clear digits on error
        setDigits(['', '', '', '', '', '']);
        setTimeout(() => inputRefs.current[0]?.focus(), 100);
      }
    } catch (err: any) {
      setError('Failed to verify code');
    } finally {
      setLoading(false);
    }
  };

  const handleSendEmailOtp = async () => {
    if (emailCountdown > 0) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      });
      if (res.ok) {
        setAuthMethod('email');
        setTotpState('verify');
        setEmailCountdown(60);
        setDigits(['', '', '', '', '', '']);
        setTimeout(() => inputRefs.current[0]?.focus(), 150);
      } else {
        const data = await res.json();
        setError(data.error || 'Failed to send email verification');
      }
    } catch (err: any) {
      setError('An error occurred while sending email');
    } finally {
      setLoading(false);
    }
  };

  const handleDigitChange = (index: number, value: string) => {
    // Handle paste of 6 digits
    const cleaned = value.replace(/\D/g, '');
    if (cleaned.length > 1) {
      const nextDigits = [...digits];
      for (let i = 0; i < 6; i++) {
        nextDigits[i] = cleaned[i] || '';
      }
      setDigits(nextDigits);
      if (cleaned.length === 6) {
        handleVerifyTotp(cleaned);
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
      handleVerifyTotp(fullCode);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'Enter') {
      const code = digits.join('');
      if (code.length === 6) handleVerifyTotp(code);
    }
  };

  const handleCopySecret = () => {
    if (secretKey) {
      navigator.clipboard.writeText(secretKey);
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
    }
  };

  const resetToStart = () => {
    setTotpState('none');
    setError(null);
    setDigits(['', '', '', '', '', '']);
    setQrCodeUrl(null);
    setSecretKey(null);
    setAuthMethod('totp');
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

  return (
    <div style={{
      minHeight: 'calc(100vh - 120px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '2rem 1rem',
      position: 'relative',
      overflow: 'hidden'
    }}>
      {/* Dynamic Aura Orbs */}
      <div style={{
        position: 'absolute',
        top: '20%',
        left: '50%',
        transform: 'translateX(-50%)',
        width: '500px',
        height: '400px',
        background: 'radial-gradient(circle, rgba(99, 102, 241, 0.18) 0%, rgba(244, 63, 94, 0.12) 50%, transparent 80%)',
        filter: 'blur(50px)',
        pointerEvents: 'none',
        zIndex: 0
      }} />

      <div style={{
        position: 'relative',
        zIndex: 1,
        width: '100%',
        maxWidth: '460px',
        background: 'rgba(255, 255, 255, 0.85)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        borderRadius: '28px',
        border: '1px solid rgba(255, 255, 255, 0.6)',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(99, 102, 241, 0.08), 0 8px 24px -4px rgba(0, 0, 0, 0.04)',
        padding: '2.75rem 2.25rem',
        textAlign: 'center',
        transition: 'all 0.3s ease'
      }}>
        
        {/* Top Badge */}
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          padding: '6px 14px',
          borderRadius: '9999px',
          background: 'rgba(99, 102, 241, 0.1)',
          color: '#4f46e5',
          fontSize: '0.825rem',
          fontWeight: 600,
          marginBottom: '1.25rem',
          letterSpacing: '0.02em'
        }}>
          <Shield size={14} />
          <span>Admin Security Portal</span>
        </div>

        {/* Icon & Heading */}
        <div style={{ marginBottom: '1.5rem' }}>
          <div style={{
            width: '68px',
            height: '68px',
            margin: '0 auto 1.25rem auto',
            borderRadius: '22px',
            background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 12px 24px -6px rgba(79, 70, 229, 0.4)'
          }}>
            {totpState === 'none' ? <Lock size={32} /> : <ShieldCheck size={32} />}
          </div>

          <h1 style={{
            fontSize: '1.75rem',
            fontWeight: 800,
            letterSpacing: '-0.03em',
            color: '#0f172a',
            margin: '0 0 0.5rem 0',
            lineHeight: 1.2
          }}>
            {totpState === 'none' ? 'Admin Access' : 'Two-Step Verification'}
          </h1>
          
          <p style={{
            fontSize: '0.925rem',
            color: '#64748b',
            lineHeight: '1.5',
            margin: 0
          }}>
            {totpState === 'none'
              ? 'Sign in with your authorized Google administrator account'
              : totpState === 'setup'
                ? 'Scan the QR code with your Authenticator app and enter the 6-digit code'
                : authMethod === 'email'
                  ? 'Enter the 6-digit code sent to your email inbox'
                  : 'Enter the 6-digit code from your Authenticator app'}
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div style={{
            background: '#fef2f2',
            border: '1px solid #fee2e2',
            color: '#dc2626',
            padding: '0.85rem 1rem',
            borderRadius: '14px',
            marginBottom: '1.5rem',
            fontSize: '0.875rem',
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            textAlign: 'left'
          }}>
            <AlertCircle size={18} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        {/* Already logged in check */}
        {checkingSession ? (
          <div style={{ padding: '2rem 0', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
            <Loader2 className="animate-spin" size={18} />
            <span style={{ fontSize: '0.9rem' }}>Verifying session...</span>
          </div>
        ) : currentUser?.isAdmin && totpState === 'none' ? (
          <div style={{
            background: 'rgba(99, 102, 241, 0.05)',
            border: '1px solid rgba(99, 102, 241, 0.15)',
            borderRadius: '18px',
            padding: '1.5rem',
            marginBottom: '1.5rem',
            textAlign: 'left'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#10b981', fontWeight: 600, fontSize: '0.85rem', marginBottom: '0.5rem' }}>
              <Check size={16} /> Active Session Detected
            </div>
            <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#1e293b', marginBottom: '1rem', wordBreak: 'break-all' }}>
              {currentUser.email || 'Admin User'}
            </div>
            
            <div style={{ display: 'flex', gap: '0.75rem' }}>
              <Link
                href="/admin"
                style={{
                  flex: 1,
                  background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                  color: 'white',
                  padding: '0.75rem',
                  borderRadius: '12px',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  textAlign: 'center',
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)'
                }}
              >
                Dashboard <ArrowRight size={15} />
              </Link>
              <button
                onClick={handleLogout}
                style={{
                  background: '#f1f5f9',
                  color: '#475569',
                  border: 'none',
                  padding: '0.75rem 1rem',
                  borderRadius: '12px',
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  cursor: 'pointer'
                }}
              >
                Sign Out
              </button>
            </div>
          </div>
        ) : totpState === 'none' ? (
          <>
            <button
              onClick={handleLogin}
              disabled={loading}
              style={{
                background: '#ffffff',
                color: '#1e293b',
                border: '1px solid #e2e8f0',
                padding: '0.95rem 1.5rem',
                borderRadius: '16px',
                fontSize: '1rem',
                fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.75 : 1,
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '12px',
                boxShadow: '0 2px 6px rgba(0, 0, 0, 0.04), 0 10px 15px -3px rgba(0, 0, 0, 0.02)',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
              }}
              onMouseEnter={(e) => {
                if (!loading) {
                  e.currentTarget.style.transform = 'translateY(-1px)';
                  e.currentTarget.style.boxShadow = '0 6px 16px rgba(0, 0, 0, 0.08)';
                  e.currentTarget.style.borderColor = '#cbd5e1';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = '0 2px 6px rgba(0, 0, 0, 0.04)';
                e.currentTarget.style.borderColor = '#e2e8f0';
              }}
            >
              {loading ? (
                <Loader2 size={20} className="animate-spin" color="#4f46e5" />
              ) : (
                <svg viewBox="0 0 24 24" width="20" height="20" xmlns="http://www.w3.org/2000/svg">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
              )}
              <span>{loading ? 'Authenticating with Google...' : 'Continue with Google'}</span>
            </button>

            {/* Portal Navigation Options */}
            <div style={{
              marginTop: '2rem',
              paddingTop: '1.5rem',
              borderTop: '1px solid rgba(0, 0, 0, 0.06)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem'
            }}>
              <Link 
                href="/private"
                style={{
                  color: '#64748b',
                  fontSize: '0.875rem',
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  transition: 'color 0.2s'
                }}
                onMouseEnter={(e) => (e.currentTarget.style.color = '#4f46e5')}
                onMouseLeave={(e) => (e.currentTarget.style.color = '#64748b')}
              >
                <span>Have an invite key? Go to User Portal</span>
                <ArrowRight size={14} />
              </Link>
            </div>
          </>
        ) : (
          /* 2FA Setup / Verification View */
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.25rem', width: '100%' }}>
            
            {totpState === 'setup' && qrCodeUrl && authMethod === 'totp' && (
              <div style={{
                background: '#ffffff',
                padding: '1.25rem',
                borderRadius: '20px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.03)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                width: '100%'
              }}>
                <div style={{
                  padding: '8px',
                  background: '#ffffff',
                  borderRadius: '16px',
                  border: '1px solid #f1f5f9',
                  marginBottom: '1rem',
                  boxShadow: '0 2px 8px rgba(0, 0, 0, 0.02)'
                }}>
                  <img 
                    src={qrCodeUrl} 
                    alt="Authenticator QR Code" 
                    style={{ width: '175px', height: '175px', display: 'block', borderRadius: '8px' }} 
                  />
                </div>

                {secretKey && (
                  <div style={{ width: '100%' }}>
                    <div style={{ fontSize: '0.75rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 600, marginBottom: '4px' }}>
                      Manual Setup Key
                    </div>
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      padding: '8px 12px',
                      borderRadius: '10px',
                      fontSize: '0.825rem',
                      color: '#334155'
                    }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: 700, letterSpacing: '0.05em', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {secretKey}
                      </span>
                      <button
                        onClick={handleCopySecret}
                        style={{
                          background: copiedSecret ? '#ecfdf5' : '#eef2ff',
                          color: copiedSecret ? '#059669' : '#4f46e5',
                          border: 'none',
                          padding: '4px 8px',
                          borderRadius: '6px',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '4px',
                          transition: 'all 0.15s'
                        }}
                      >
                        {copiedSecret ? <Check size={12} /> : <Copy size={12} />}
                        <span>{copiedSecret ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {authMethod === 'email' && (
              <div style={{
                background: '#ecfdf5',
                border: '1px solid #d1fae5',
                color: '#065f46',
                padding: '0.9rem',
                borderRadius: '14px',
                width: '100%',
                fontSize: '0.875rem',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <Mail size={16} />
                <span>Verification code sent to your Google email.</span>
              </div>
            )}

            {/* 6-Box PIN Code Input */}
            <div style={{ width: '100%' }}>
              <div style={{
                display: 'flex',
                justifyContent: 'center',
                gap: '8px',
                marginBottom: '1.25rem'
              }}>
                {digits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => { inputRefs.current[idx] = el; }}
                    type="text"
                    inputMode="numeric"
                    maxLength={idx === 0 ? 6 : 1}
                    value={digit}
                    onChange={(e) => handleDigitChange(idx, e.target.value)}
                    onKeyDown={(e) => handleKeyDown(idx, e)}
                    style={{
                      width: '46px',
                      height: '56px',
                      fontSize: '1.5rem',
                      fontWeight: 700,
                      textAlign: 'center',
                      borderRadius: '14px',
                      border: digit ? '2px solid #6366f1' : '1px solid #cbd5e1',
                      background: digit ? '#f5f3ff' : '#f8fafc',
                      color: '#1e293b',
                      outline: 'none',
                      boxShadow: digit ? '0 0 0 3px rgba(99, 102, 241, 0.15)' : 'none',
                      transition: 'all 0.15s ease'
                    }}
                    onFocus={(e) => {
                      e.target.style.borderColor = '#6366f1';
                      e.target.style.boxShadow = '0 0 0 3px rgba(99, 102, 241, 0.2)';
                    }}
                    onBlur={(e) => {
                      if (!digit) {
                        e.target.style.borderColor = '#cbd5e1';
                        e.target.style.boxShadow = 'none';
                      }
                    }}
                  />
                ))}
              </div>

              <button
                onClick={() => handleVerifyTotp()}
                disabled={loading || digits.join('').length !== 6}
                style={{
                  background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                  color: 'white',
                  border: 'none',
                  padding: '0.95rem',
                  borderRadius: '16px',
                  fontSize: '1rem',
                  fontWeight: 600,
                  cursor: (loading || digits.join('').length !== 6) ? 'not-allowed' : 'pointer',
                  opacity: (loading || digits.join('').length !== 6) ? 0.6 : 1,
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 10px 20px -5px rgba(79, 70, 229, 0.4)',
                  transition: 'all 0.2s'
                }}
              >
                {loading ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />}
                <span>{loading ? 'Verifying...' : 'Verify Code'}</span>
              </button>
            </div>

            {/* Methods Switch & Back Button */}
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.65rem',
              width: '100%',
              marginTop: '0.5rem'
            }}>
              {authMethod === 'totp' ? (
                <button
                  onClick={handleSendEmailOtp}
                  disabled={loading || emailCountdown > 0}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: emailCountdown > 0 ? '#94a3b8' : '#4f46e5',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    cursor: (loading || emailCountdown > 0) ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '0.35rem'
                  }}
                >
                  <Mail size={15} />
                  <span>
                    {emailCountdown > 0 ? `Resend email code in ${emailCountdown}s` : 'Send verification code via email'}
                  </span>
                </button>
              ) : (
                <button
                  onClick={() => { setAuthMethod('totp'); setError(null); }}
                  disabled={loading}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#4f46e5',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    cursor: loading ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    padding: '0.35rem'
                  }}
                >
                  <Smartphone size={15} />
                  <span>Use Authenticator App instead</span>
                </button>
              )}

              <button
                onClick={resetToStart}
                disabled={loading}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#64748b',
                  fontSize: '0.85rem',
                  fontWeight: 500,
                  cursor: loading ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '5px',
                  padding: '0.35rem'
                }}
              >
                <ArrowLeft size={14} />
                <span>Back to Sign In</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
