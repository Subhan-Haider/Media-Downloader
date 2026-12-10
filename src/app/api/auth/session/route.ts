import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { STORAGE_AUTH_ORIGIN, STORAGE_TOKEN_COOKIE } from '@/lib/storage-auth';
import { adminAuth } from '@/lib/firebaseAdmin';
import { getUserByEmail, saveUser, UserRecord } from '@/lib/db';
import {
  signSessionToken,
  generateTotpSecret,
  generateTotpQrCode,
  verifyTotpToken,
  generateBackupCodes,
  SESSION_MAX_AGE_SEC,
  SESSION_COOKIE_NAME
} from '@/lib/auth';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      idToken,
      email: inputEmail,
      password,
      emailOtpCode,
      totpCode,
      authMethod = 'totp',
      skip2FA,
    } = body;

    let userEmail: string | null = null;
    let storageToken: string | undefined;
    const passwordLogin = password !== undefined;

    // 1. Authenticate primary credential
    if (passwordLogin) {
      if (typeof inputEmail !== 'string' || !inputEmail.trim() ||
          typeof password !== 'string' || !password || skip2FA || idToken || emailOtpCode) {
        return NextResponse.json({ error: 'Enter your email and password to sign in.' }, { status: 400 });
      }

      try {
        const email = inputEmail.trim().toLowerCase();
        const login = await fetch(`${STORAGE_AUTH_ORIGIN}/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(10_000),
        });
        if (login.status === 429) {
          return NextResponse.json({ error: 'Too many sign-in attempts. Try again later.' }, { status: 429 });
        }
        if (login.status >= 500) throw new Error('Storage login unavailable');
        const credentials = login.ok ? await login.json() : null;
        if (credentials?.success !== true || typeof credentials.token !== 'string' || !credentials.token) {
          return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
        }

        const me = await fetch(`${STORAGE_AUTH_ORIGIN}/auth/me`, {
          headers: { Authorization: `Bearer ${credentials.token}` },
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(10_000),
        });
        if (!me.ok) throw new Error('Storage profile unavailable');
        const data = await me.json();
        const profile = data?.profile ?? data;
        if (typeof profile?.email !== 'string' || profile.email.trim().toLowerCase() !== email) {
          return NextResponse.json({ error: 'Could not verify your account email.' }, { status: 401 });
        }
        userEmail = email;
        storageToken = credentials.token;
      } catch {
        return NextResponse.json({ error: 'The sign-in service is unavailable. Try again shortly.' }, { status: 502 });
      }
    } else if (idToken) {
      // Firebase Google ID Token
      try {
        const decodedToken = await adminAuth.verifyIdToken(idToken);
        userEmail = decodedToken.email?.trim().toLowerCase() || null;
      } catch (e: any) {
        return NextResponse.json({ error: 'Invalid Google authentication token' }, { status: 401 });
      }
    } else if (inputEmail && emailOtpCode) {
      // Direct Email OTP Login
      const cleanEmail = inputEmail.trim().toLowerCase();
      const existingUser = getUserByEmail(cleanEmail);

      if (!existingUser) {
        return NextResponse.json({ error: 'No account found or OTP expired. Please request a new code.' }, { status: 400 });
      }

      if (!existingUser.emailOtpCode || !existingUser.emailOtpExpires) {
        return NextResponse.json({ error: 'No login code was requested for this email.' }, { status: 400 });
      }

      if (Date.now() > existingUser.emailOtpExpires) {
        return NextResponse.json({ error: 'Verification code has expired. Please request a new code.' }, { status: 400 });
      }

      if (existingUser.emailOtpCode.trim() !== emailOtpCode.trim()) {
        return NextResponse.json({ error: 'Invalid verification code. Please check and try again.' }, { status: 400 });
      }

      userEmail = cleanEmail;

      // Clear used login code
      saveUser({
        email: cleanEmail,
        emailOtpCode: undefined,
        emailOtpExpires: undefined,
      });
    } else {
      return NextResponse.json({ error: 'Please provide Google Sign-in or Email verification code' }, { status: 400 });
    }

    if (!userEmail) {
      return NextResponse.json({ error: 'Could not determine email address' }, { status: 400 });
    }

    const cleanUserEmail = userEmail.trim().toLowerCase();
    const isSuperAdmin = cleanUserEmail === 'setupg98@gmail.com';

    // 2. Fetch user record and enforce authorization
    let user = getUserByEmail(cleanUserEmail);

    if (!isSuperAdmin) {
      if (!user) {
        return NextResponse.json({
          error: 'Access denied: You are not authorized to access this service. Please contact an administrator to get access.'
        }, { status: 403 });
      }

      if (user.status === 'suspended') {
        return NextResponse.json({
          error: 'Your account has been suspended. Please contact administrator.'
        }, { status: 403 });
      }
    } else {
      // Super admin is always provisioned if missing
      if (!user) {
        user = saveUser({
          email: cleanUserEmail,
          role: 'super_admin',
          status: 'active',
          totpEnabled: false,
          totpRequired: false,
          createdAt: Date.now(),
          lastLoginAt: Date.now(),
        });
      }
    }

    const isHttps = request.headers.get('x-forwarded-proto') === 'https' || request.url.startsWith('https:');
    const cookieOptions = { httpOnly: true, secure: isHttps, path: '/', sameSite: 'lax' as const };
    const storageTokenHash = storageToken ? createHash('sha256').update(storageToken).digest('hex') : undefined;
    const setStorageCookie = (response: NextResponse) => {
      response.cookies.set(STORAGE_TOKEN_COOKIE, storageToken ?? '', {
        ...cookieOptions,
        maxAge: storageToken ? SESSION_MAX_AGE_SEC : 0,
      });
    };

    // Option: User chooses to disable / skip 2FA setup
    if (skip2FA) {
      user = saveUser({
        email: userEmail,
        totpEnabled: false,
        totpRequired: false,
      });
    }
    // 3. Two-Factor Authentication Check
    // Case A: 2FA is active and enabled
    else if (user.totpEnabled) {
      const hasEmailOtp = !passwordLogin || process.env.SMTP_ENABLED === 'true';
      // If code was not supplied yet, ask for it
      if (!totpCode) {
        return NextResponse.json({
          requires2FA: true,
          preferredMethod: !hasEmailOtp && user.preferred2FA === 'email' ? 'totp' : user.preferred2FA || 'totp',
          hasEmailOtp,
          email: user.email
        }, { status: 200 });
      }

      // Verify the 2FA code
      if (authMethod === 'backup') {
        const cleanBackup = totpCode.trim().toLowerCase();
        const codeIndex = (user.backupCodes || []).findIndex(c => c.toLowerCase() === cleanBackup);
        if (codeIndex === -1) {
          return NextResponse.json({ error: 'Invalid backup recovery code' }, { status: 400 });
        }
        // Burn used backup code
        const updatedCodes = [...(user.backupCodes || [])];
        updatedCodes.splice(codeIndex, 1);
        user = saveUser({ email: userEmail, backupCodes: updatedCodes });
      } else if (authMethod === 'email') {
        if (!hasEmailOtp) {
          return NextResponse.json({ error: 'Email verification is unavailable. Use your authenticator or a backup code.' }, { status: 400 });
        }
        if (!user.emailOtpCode || !user.emailOtpExpires) {
          return NextResponse.json({ error: 'No 2FA email code requested.' }, { status: 400 });
        }
        if (Date.now() > user.emailOtpExpires) {
          return NextResponse.json({ error: 'Email 2FA code has expired. Please request a new one.' }, { status: 400 });
        }
        if (user.emailOtpCode.trim() !== totpCode.trim()) {
          return NextResponse.json({ error: 'Invalid email 2FA code. Please try again.' }, { status: 400 });
        }
        // Clear used code
        user = saveUser({ email: userEmail, emailOtpCode: undefined, emailOtpExpires: undefined });
      } else {
        // Authenticator App (TOTP)
        if (!user.totpSecret) {
          return NextResponse.json({ error: 'TOTP secret not found on account' }, { status: 400 });
        }
        const isValid = await verifyTotpToken(user.totpSecret, totpCode);
        if (!isValid) {
          return NextResponse.json({ error: 'Invalid 6-digit Authenticator code. Ensure phone time is synced.' }, { status: 400 });
        }
      }
    }
    // Case B: 2FA is required by policy but not yet configured
    else if (user.totpRequired && !user.totpEnabled) {
      if (!totpCode) {
        // Generate or reuse pending secret
        let secret = user.totpSecret;
        if (!secret) {
          const generated = generateTotpSecret(user.email);
          secret = generated.secret;
          user = saveUser({ email: userEmail, totpSecret: secret });
        }
        const otpauth = `otpauth://totp/MediaLoad:${encodeURIComponent(user.email)}?secret=${secret}&issuer=MediaLoad`;
        const qrCode = await generateTotpQrCode(otpauth);

        return NextResponse.json({
          setup2FA: true,
          secret,
          qrCode,
          email: user.email,
        }, { status: 200 });
      }

      // Verify the code to complete initial setup
      if (!user.totpSecret) {
        return NextResponse.json({ error: 'Setup secret missing' }, { status: 400 });
      }
      const isValid = await verifyTotpToken(user.totpSecret, totpCode);
      if (!isValid) {
        return NextResponse.json({ error: 'Invalid code. Please enter the 6 digits shown in your authenticator app.' }, { status: 400 });
      }

      // 2FA is now verified and active!
      const backupCodes = generateBackupCodes(8);
      user = saveUser({
        email: userEmail,
        totpEnabled: true,
        backupCodes,
      });

      // Issue session and return backup codes to user
      const sessionToken = signSessionToken({
        storageTokenHash,
        email: user.email,
        role: user.role,
        userId: user.id,
        exp: Date.now() + SESSION_MAX_AGE_SEC * 1000,
      });

      const redirectUrl = (user.role === 'super_admin' || user.role === 'admin' || user.role === 'moderator') ? '/admin' : '/';
      const response = NextResponse.json({
        success: true,
        user: { email: user.email, role: user.role },
        backupCodes,
        redirectUrl
      }, { status: 200 });

      response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
        maxAge: SESSION_MAX_AGE_SEC,
        httpOnly: true,
        secure: isHttps,
        path: '/',
        sameSite: 'lax',
      });

      setStorageCookie(response);
      return response;
    }

    // 4. Update last login timestamp
    saveUser({
      email: userEmail,
      lastLoginAt: Date.now(),
    });

    // 5. Issue unified HMAC session token
    const sessionToken = signSessionToken({
      storageTokenHash,
      email: user.email,
      role: user.role,
      userId: user.id,
      exp: Date.now() + SESSION_MAX_AGE_SEC * 1000,
    });

    const isStaff = user.role === 'super_admin' || user.role === 'admin' || user.role === 'moderator';
    const redirectUrl = isStaff ? '/admin' : '/';

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        totpEnabled: !!user.totpEnabled,
      },
      redirectUrl,
    }, { status: 200 });

    response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
      maxAge: SESSION_MAX_AGE_SEC,
      httpOnly: true,
      secure: isHttps,
      path: '/',
      sameSite: 'lax',
    });

    setStorageCookie(response);
    return response;

  } catch (error: any) {
    console.error('Session POST error:', error);
    return NextResponse.json({ error: error.message || 'Authentication error' }, { status: 500 });
  }
}
