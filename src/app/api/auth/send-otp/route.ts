import { NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebaseAdmin';
import { getUserByEmail, saveUser } from '@/lib/db';
import { sendEmailOtp } from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const { email: rawEmail, idToken, purpose = 'login' } = await request.json();

    let targetEmail: string | null = null;

    if (idToken) {
      try {
        const decodedToken = await adminAuth.verifyIdToken(idToken);
        targetEmail = decodedToken.email?.trim().toLowerCase() || null;
      } catch (e) {
        return NextResponse.json({ error: 'Invalid Google token' }, { status: 400 });
      }
    } else if (rawEmail && typeof rawEmail === 'string' && rawEmail.includes('@')) {
      targetEmail = rawEmail.trim().toLowerCase();
    }

    if (!targetEmail) {
      return NextResponse.json({ error: 'Please enter a valid email address' }, { status: 400 });
    }

    // Check rate limit: if an unexpired code was requested within the last 60 seconds
    const existing = getUserByEmail(targetEmail);
    if (existing?.emailOtpExpires && existing.emailOtpExpires - Date.now() > 9 * 60 * 1000) {
      return NextResponse.json({ 
        error: 'A verification code was recently sent. Please wait 60 seconds before requesting another.' 
      }, { status: 429 });
    }

    // Generate random 6-digit number
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    const expires = Date.now() + 10 * 60 * 1000; // 10 minutes

    // Save user state with OTP
    saveUser({
      email: targetEmail,
      emailOtpCode: otpCode,
      emailOtpExpires: expires,
    });

    // Send email via SMTP
    const sent = await sendEmailOtp(targetEmail, otpCode, purpose as any);

    if (!sent && process.env.SMTP_ENABLED !== 'true') {
      // In local development or if SMTP is off, provide helpful feedback
      return NextResponse.json({ 
        success: true, 
        message: 'SMTP is disabled in development. Check server console for verification code.',
        devCode: otpCode 
      }, { status: 200 });
    }

    return NextResponse.json({ 
      success: true, 
      message: `Verification code sent to ${targetEmail}. Please check your inbox and spam folder.` 
    }, { status: 200 });

  } catch (error: any) {
    console.error('Send OTP error:', error);
    return NextResponse.json({ error: error.message || 'Failed to send OTP email' }, { status: 500 });
  }
}
