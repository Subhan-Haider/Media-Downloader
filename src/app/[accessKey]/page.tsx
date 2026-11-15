'use client';

import { useState, useEffect, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Download, ShieldAlert, CheckCircle2, Loader2, Database, ShieldCheck, Copy, Check, ArrowLeft, KeyRound, Mail, Smartphone, Users, AlertCircle, X } from 'lucide-react';
import Link from 'next/link';
import { signInWithGoogle } from '@/lib/firebase';

export default function PersonalSpacePage() {
  const params = useParams();
  const router = useRouter();
  const accessKey = params.accessKey as string;

  const [authStatus, setAuthStatus] = useState<'loading' | 'unclaimed' | 'unauthorized' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [stats, setStats] = useState<{ name: string; usedGb: number; maxGb: number; ownerEmail?: string; allowedEmails?: string[]; currentUserEmail?: string } | null>(null);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteLoading, setInviteLoading] = useState(false);
  const [url, setUrl] = useState('');
  const [downloading, setDownloading] = useState(false);
  const [queue, setQueue] = useState<any[]>([]);
  const [library, setLibrary] = useState<any[]>([]);
  const [authLoading, setAuthLoading] = useState(false);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [totpState, setTotpState] = useState<'none' | 'setup' | 'verify'>('none');
  const [qrCodeUrl, setQrCodeUrl] = useState<string | null>(null);
  const [secretKey, setSecretKey] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [authMethod, setAuthMethod] = useState<'totp' | 'email'>('totp');
  const [emailCountdown, setEmailCountdown] = useState(0);

  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (emailCountdown > 0) {
      const timer = setTimeout(() => setEmailCountdown(c => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [emailCountdown]);

  const checkAccess = async () => {
    try {
      const res = await fetch('/api/access-key', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: accessKey })
      });
      const data = await res.json().catch(() => ({}));
      
      if (res.ok && data.valid) {
        if (data.claimed) {
          setStats(data);
          setAuthStatus('ready');
          fetchData();
        } else {
          setAuthStatus('unclaimed');
        }
      } else if (res.status === 403 && data.claimed) {
        setAuthStatus('unauthorized');
      } else {
        setErrorMsg(data.error || 'Invalid Access Key');
        setAuthStatus('error');
      }
    } catch (e) {
      setErrorMsg('Server Error');
      setAuthStatus('error');
    }
  };

  const handleInvite = async (action: 'add' | 'remove', email: string) => {
    setInviteLoading(true);
    try {
      const res = await fetch('/api/access-key/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: accessKey, email, action })
      });
      const data = await res.json();
      if (res.ok) {
        setStats(prev => prev ? { ...prev, allowedEmails: data.allowedEmails } : null);
        if (action === 'add') setInviteEmail('');
      } else {
        alert(data.error || 'Failed to update access');
      }
    } catch (e: any) {
      alert(`Error: ${e.message}`);
    } finally {
      setInviteLoading(false);
    }
  };


  useEffect(() => {
    if (accessKey) checkAccess();
  }, [accessKey]);

  const fetchData = async () => {
    try {
      const qRes = await fetch(`/api/queue?accessKey=${accessKey}`);
      const qData = await qRes.json();
      const rawQueue = qData.queue || [];
      // Only keep non-completed items in active queue
      setQueue(rawQueue.filter((item: any) => {
        const s = (item.status || '').toLowerCase();
        const p = (item.progress || '').toLowerCase();
        return s !== 'completed' && p !== 'completed' && !p.startsWith('completed');
      }));

      const lRes = await fetch(`/api/library?accessKey=${accessKey}`);
      const lData = await lRes.json();
      setLibrary(lData.library || []);
    } catch (e) {}
  };

  const handleCancelDownload = async (id: string) => {
    try {
      await fetch(`/api/queue?id=${id}`, { method: 'DELETE' });
      setQueue(prev => prev.filter(i => i.id !== id));
    } catch (e) {}
  };

  useEffect(() => {
    if (authStatus === 'ready') {
      const interval = setInterval(fetchData, 3000);
      return () => clearInterval(interval);
    }
  }, [authStatus]);

  const handleAuth = async () => {
    setAuthLoading(true);
    setErrorMsg(null);
    try {
      const user = await signInWithGoogle();
      const token = await user.getIdToken();
      setIdToken(token);

      const res = await fetch('/api/access-key/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken: token, accessKey }),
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
          checkAccess(); // Re-check to enter ready state
        }
      } else {
        setErrorMsg(data.error || 'Authentication failed');
        setAuthStatus('error');
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'An error occurred during sign in');
      setAuthStatus('error');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyTotp = async (codeOverride?: string) => {
    const code = codeOverride || digits.join('');
    if (!code || code.length !== 6) {
      setErrorMsg('Please enter all 6 digits');
      return;
    }
    setAuthLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/access-key/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken, accessKey, totpCode: code, authMethod }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        checkAccess();
      } else {
        setErrorMsg(data.error || 'Invalid 2FA code');
        setDigits(['', '', '', '', '', '']);
        setTimeout(() => inputRefs.current[0]?.focus(), 100);
      }
    } catch (err: any) {
      setErrorMsg('Failed to verify code');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSendEmailOtp = async () => {
    if (emailCountdown > 0) return;
    setAuthLoading(true);
    setErrorMsg(null);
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
        setErrorMsg(data.error || 'Failed to send email verification');
      }
    } catch (err: any) {
      setErrorMsg('An error occurred while sending email');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleDigitChange = (index: number, value: string) => {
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
    setErrorMsg(null);
    setDigits(['', '', '', '', '', '']);
    setQrCodeUrl(null);
    setSecretKey(null);
    setAuthMethod('totp');
    setAuthStatus('unclaimed');
  };

  const handleDownload = async () => {
    if (!url.trim().startsWith('http')) return;
    setDownloading(true);
    try {
      const res = await fetch('/api/queue', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, type: 'video', quality: 'best', isPrivate: true, accessKey })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to queue');
      setUrl('');
      fetchData();
    } catch (e: any) {
      alert(`Error: ${e.message}`);
    } finally {
      setDownloading(false);
    }
  };

  const handleLogout = async () => {
    // Clear session by destroying the cookie (requires API endpoint, or just delete client-side if possible)
    // Actually, Firebase session cookies are HTTP-only. We need to tell the server to clear it.
    // We can just redirect them to a logout route or clear the local accessKey.
    // For now, redirecting to home will require them to log in again if they come back.
    // Realistically we need an /api/auth/logout endpoint, but we can do a simple redirect for now.
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    router.push('/');
  };

  if (authStatus === 'loading') {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', color: 'var(--text-muted)' }}>
        <Loader2 className="animate-spin" size={48} />
      </div>
    );
  }

  if (authStatus === 'error') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', gap: '1.5rem' }}>
        <ShieldAlert size={64} color="var(--primary)" />
        <h1 style={{ margin: 0 }}>Access Denied</h1>
        <p style={{ color: 'var(--text-muted)' }}>{errorMsg}</p>
        <button onClick={checkAccess} style={{ padding: '0.8rem 2rem', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 600, cursor: 'pointer' }}>
          Try Again
        </button>
      </div>
    );
  }

  if (authStatus === 'unclaimed' || authStatus === 'unauthorized') {
    return (
      <div style={{
        minHeight: 'calc(100vh - 120px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '2rem 1rem',
        position: 'relative'
      }}>
        <div style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          maxWidth: '460px',
          background: 'rgba(255, 255, 255, 0.88)',
          backdropFilter: 'blur(20px)',
          WebkitBackdropFilter: 'blur(20px)',
          borderRadius: '28px',
          border: '1px solid rgba(255, 255, 255, 0.6)',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.08), 0 0 0 1px rgba(16, 185, 129, 0.08)',
          padding: '2.75rem 2.25rem',
          textAlign: 'center'
        }}>
          <div style={{
            width: '68px',
            height: '68px',
            margin: '0 auto 1.25rem auto',
            borderRadius: '22px',
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            color: 'white',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 12px 24px -6px rgba(16, 185, 129, 0.4)'
          }}>
            {totpState === 'none' ? <ShieldCheck size={32} /> : <ShieldCheck size={32} />}
          </div>

          <h1 style={{
            fontSize: '1.75rem',
            fontWeight: 800,
            letterSpacing: '-0.03em',
            color: '#0f172a',
            margin: '0 0 0.5rem 0'
          }}>
            {totpState === 'none' 
              ? (authStatus === 'unclaimed' ? 'Claim Your Space' : 'Private Space Access')
              : 'Two-Step Verification'}
          </h1>
          
          <p style={{
            fontSize: '0.925rem',
            color: '#64748b',
            lineHeight: '1.5',
            margin: '0 0 1.5rem 0'
          }}>
            {totpState === 'none' 
              ? (authStatus === 'unclaimed' 
                ? 'Sign in with Google to secure this space and tie your downloads to your account.' 
                : 'This space is private. Sign in with your Google account to access your library.')
              : (totpState === 'setup'
                ? 'Scan this QR code with your Authenticator app and enter the 6-digit code below.'
                : authMethod === 'email'
                  ? 'Enter the 6-digit code sent to your Google email inbox.'
                  : 'Enter the 6-digit code from your Authenticator app.')}
          </p>

          {errorMsg && (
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
              <ShieldAlert size={18} style={{ flexShrink: 0 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          {totpState === 'none' && (
            <button 
              onClick={handleAuth}
              disabled={authLoading}
              style={{
                background: '#ffffff',
                color: '#1e293b',
                border: '1px solid #e2e8f0',
                padding: '0.95rem 1.5rem',
                borderRadius: '16px',
                fontSize: '1rem',
                fontWeight: 600,
                cursor: authLoading ? 'not-allowed' : 'pointer',
                opacity: authLoading ? 0.75 : 1,
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '12px',
                boxShadow: '0 2px 6px rgba(0, 0, 0, 0.04)',
                transition: 'all 0.2s'
              }}
            >
              {authLoading ? (
                <Loader2 size={20} className="animate-spin" color="#10b981" />
              ) : (
                <svg viewBox="0 0 24 24" width="20" height="20" xmlns="http://www.w3.org/2000/svg">
                  <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                  <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                  <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                  <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                </svg>
              )}
              <span>{authLoading ? 'Authenticating with Google...' : 'Continue with Google'}</span>
            </button>
          )}

          {totpState !== 'none' && (
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: '1.25rem', alignItems: 'center' }}>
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
                    marginBottom: '1rem'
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
                            color: copiedSecret ? '#059669' : '#10b981',
                            border: 'none',
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px'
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
                        border: digit ? '2px solid #10b981' : '1px solid #cbd5e1',
                        background: digit ? '#ecfdf5' : '#f8fafc',
                        color: '#1e293b',
                        outline: 'none',
                        boxShadow: digit ? '0 0 0 3px rgba(16, 185, 129, 0.15)' : 'none',
                        transition: 'all 0.15s ease'
                      }}
                      onFocus={(e) => {
                        e.target.style.borderColor = '#10b981';
                        e.target.style.boxShadow = '0 0 0 3px rgba(16, 185, 129, 0.2)';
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
                  disabled={authLoading || digits.join('').length !== 6}
                  style={{
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    color: 'white',
                    border: 'none',
                    padding: '0.95rem',
                    borderRadius: '16px',
                    fontSize: '1rem',
                    fontWeight: 600,
                    cursor: (authLoading || digits.join('').length !== 6) ? 'not-allowed' : 'pointer',
                    opacity: (authLoading || digits.join('').length !== 6) ? 0.6 : 1,
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: '0 10px 20px -5px rgba(16, 185, 129, 0.4)',
                    transition: 'all 0.2s'
                  }}
                >
                  {authLoading ? <Loader2 size={18} className="animate-spin" /> : <ShieldCheck size={18} />}
                  <span>{authLoading ? 'Verifying...' : 'Verify & Enter Space'}</span>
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
                    disabled={authLoading || emailCountdown > 0}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: emailCountdown > 0 ? '#94a3b8' : '#059669',
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      cursor: (authLoading || emailCountdown > 0) ? 'not-allowed' : 'pointer',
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
                    onClick={() => { setAuthMethod('totp'); setErrorMsg(null); }}
                    disabled={authLoading}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#059669',
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      cursor: authLoading ? 'not-allowed' : 'pointer',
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
                  disabled={authLoading}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#64748b',
                    fontSize: '0.85rem',
                    fontWeight: 500,
                    cursor: authLoading ? 'not-allowed' : 'pointer',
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

  const usagePercent = Math.min((stats!.usedGb / stats!.maxGb) * 100, 100);

  return (
    <div style={{ maxWidth: '1000px', margin: '0 auto', padding: '3.75rem 1.5rem 5rem' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '3rem' }}>
        <div>
          <h1 style={{ fontSize: '2rem', margin: '0 0 0.5rem 0' }}>Welcome, {stats!.name}</h1>
          <p style={{ color: 'var(--text-muted)', margin: 0 }}>Your Personal Media Dashboard</p>
        </div>
        <button onClick={handleLogout} style={{ padding: '0.6rem 1.2rem', background: 'rgba(255,0,0,0.1)', color: 'red', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}>
          Logout
        </button>
      </div>

      {/* Usage Meter */}
      <div className="glass-panel" style={{ padding: '2rem', borderRadius: '16px', marginBottom: '2rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginBottom: '1rem' }}>
          <Database size={24} color="var(--primary)" />
          <h2 style={{ margin: 0, fontSize: '1.2rem' }}>Data Limit</h2>
          <div style={{ marginLeft: 'auto', fontWeight: 600 }}>
            {stats!.usedGb.toFixed(2)} GB <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>/ {stats!.maxGb.toFixed(2)} GB</span>
          </div>
        </div>
        <div style={{ width: '100%', height: '12px', background: 'rgba(0,0,0,0.05)', borderRadius: '6px', overflow: 'hidden' }}>
          <div style={{ height: '100%', background: 'var(--primary)', width: `${usagePercent}%`, transition: 'width 0.5s ease' }} />
        </div>
        {usagePercent >= 100 && (
          <p style={{ color: 'red', fontSize: '0.9rem', marginTop: '1rem' }}>You have reached your data limit. You can no longer download new media.</p>
        )}
      </div>

      {/* Downloader */}
      <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '16px', marginBottom: '3rem', display: 'flex', flexWrap: 'wrap', gap: '1rem' }}>
        <input 
          type="text" 
          placeholder="Paste URL to download (e.g., https://youtube.com/...)"
          value={url}
          onChange={e => setUrl(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && handleDownload()}
          disabled={usagePercent >= 100 || downloading}
          style={{ flex: '1 1 200px', minWidth: 0, padding: '1rem 1.5rem', borderRadius: '12px', border: '1px solid rgba(0,0,0,0.1)', background: 'rgba(255,255,255,0.8)', fontSize: '1rem' }}
        />
        <button 
          onClick={handleDownload}
          disabled={usagePercent >= 100 || downloading}
          style={{ flex: '1 1 auto', justifyContent: 'center', minHeight: '54px', padding: '0 2rem', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: '12px', fontWeight: 600, cursor: (usagePercent >= 100 || downloading) ? 'not-allowed' : 'pointer', opacity: (usagePercent >= 100 || downloading) ? 0.7 : 1, display: 'flex', alignItems: 'center', gap: '0.5rem', whiteSpace: 'nowrap' }}
        >
          {downloading ? <Loader2 className="animate-spin" size={20} /> : <Download size={20} />}
          Download
        </button>
      </div>

      {/* Media Lists */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: '2rem' }}>
        
        {/* Active Queue */}
        <div>
          {(() => {
            const activeQueue = queue.filter(item => {
              const s = (item.status || '').toLowerCase();
              const p = (item.progress || '').toLowerCase();
              return s !== 'completed' && p !== 'completed' && !p.startsWith('completed');
            });
            return (
              <>
                <h3 style={{ margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  Active Downloads <span style={{ background: 'var(--primary)', color: 'white', padding: '0.1rem 0.6rem', borderRadius: '100px', fontSize: '0.8rem' }}>{activeQueue.length}</span>
                </h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {activeQueue.length === 0 ? (
                    <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', borderRadius: '12px' }}>No active downloads.</div>
                  ) : activeQueue.map(item => (
                    <div key={item.id} className="glass-panel" style={{ padding: '1rem', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                      <div style={{ width: '48px', height: '48px', background: item.status === 'error' ? '#fef2f2' : 'rgba(0,0,0,0.05)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        {item.status === 'error' ? (
                          <AlertCircle size={24} color="#ef4444" />
                        ) : (item.status || '').toLowerCase() === 'completed' || (item.progress || '').toLowerCase().startsWith('completed') ? (
                          <CheckCircle2 size={24} color="#059669" />
                        ) : (
                          <Loader2 className="animate-spin" size={24} color="var(--primary)" />
                        )}
                      </div>
                      <div style={{ flex: 1, overflow: 'hidden' }}>
                        <div style={{ fontWeight: 600, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{item.title}</div>
                        <div style={{ fontSize: '0.85rem', color: item.status === 'error' ? '#ef4444' : 'var(--primary)', marginTop: '0.2rem' }}>
                          {item.error || item.progress || 'Downloading...'}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCancelDownload(item.id)}
                        title="Cancel or clear download"
                        style={{
                          background: 'rgba(0,0,0,0.04)',
                          border: 'none',
                          borderRadius: '8px',
                          padding: '6px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          color: 'var(--text-muted)'
                        }}
                      >
                        <X size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            );
          })()}
        </div>

        {/* Library */}
        <div>
          <h3 style={{ margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>Your Files <span style={{ background: 'rgba(0,0,0,0.1)', padding: '0.1rem 0.6rem', borderRadius: '100px', fontSize: '0.8rem' }}>{library.length}</span></h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {library.length === 0 ? (
              <div className="glass-panel" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', borderRadius: '12px' }}>Your library is empty.</div>
            ) : library.map(item => (
              <div key={item.id} className="glass-panel" style={{ padding: '1rem', borderRadius: '12px', display: 'flex', alignItems: 'center', gap: '1rem' }}>
                {item.thumbnail ? (
                  <img src={item.thumbnail} alt="" style={{ width: '80px', height: '45px', objectFit: 'cover', borderRadius: '6px' }} />
                ) : (
                  <div style={{ width: '80px', height: '45px', background: 'rgba(0,0,0,0.05)', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <CheckCircle2 size={20} color="#10b981" />
                  </div>
                )}
                <div style={{ flex: 1, overflow: 'hidden' }}>
                  <div style={{ fontWeight: 600, whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{item.title}</div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{item.filename}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Access Management (Owner Only) */}
        {stats?.ownerEmail && stats?.currentUserEmail && stats.ownerEmail.toLowerCase() === stats.currentUserEmail.toLowerCase() && (
          <div style={{ gridColumn: '1 / -1', marginTop: '1rem' }}>
            <h3 style={{ margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}><Users size={20} color="var(--primary)" /> Access Management</h3>
            <div className="glass-panel" style={{ padding: '1.5rem', borderRadius: '12px', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <p style={{ margin: 0, color: 'var(--text-muted)' }}>You are the owner of this space. You can invite other Google accounts to access it.</p>
              
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input 
                  type="email" 
                  placeholder="Enter Google email to invite..." 
                  value={inviteEmail}
                  onChange={e => setInviteEmail(e.target.value)}
                  style={{ flex: '1 1 200px', padding: '0.8rem 1rem', borderRadius: '8px', border: '1px solid rgba(0,0,0,0.1)', background: 'rgba(255,255,255,0.8)' }}
                />
                <button 
                  onClick={() => handleInvite('add', inviteEmail)}
                  disabled={inviteLoading || !inviteEmail}
                  style={{ padding: '0.8rem 1.5rem', background: 'var(--primary)', color: 'white', border: 'none', borderRadius: '8px', fontWeight: 600, cursor: (inviteLoading || !inviteEmail) ? 'not-allowed' : 'pointer', opacity: (inviteLoading || !inviteEmail) ? 0.7 : 1, whiteSpace: 'nowrap' }}
                >
                  {inviteLoading ? <Loader2 size={16} className="animate-spin" /> : 'Invite User'}
                </button>
              </div>

              {stats.allowedEmails && stats.allowedEmails.length > 0 && (
                <div style={{ marginTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-muted)' }}>Invited Users</div>
                  {stats.allowedEmails.map(email => (
                    <div key={email} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.8rem 1rem', background: 'rgba(0,0,0,0.03)', borderRadius: '8px' }}>
                      <span>{email}</span>
                      <button 
                        onClick={() => handleInvite('remove', email)}
                        disabled={inviteLoading}
                        style={{ background: 'none', border: 'none', color: 'red', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600 }}
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
