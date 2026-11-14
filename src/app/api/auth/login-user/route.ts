import { NextResponse } from 'next/server';
import { adminAuth } from '@/lib/firebaseAdmin';
import { readDB, writeDB } from '@/lib/db';
import { generateSecret, verify, generateURI } from 'otplib';
import QRCode from 'qrcode';

export async function POST(request: Request) {
  try {
    const { idToken, totpCode, authMethod } = await request.json();

    if (!idToken) {
      return NextResponse.json({ error: 'Missing token' }, { status: 400 });
    }

    // Verify the ID token and get the decoded claims
    const decodedToken = await adminAuth.verifyIdToken(idToken);
    const userEmail = decodedToken.email;

    if (!userEmail) {
      return NextResponse.json({ error: 'No email associated with this account' }, { status: 400 });
    }

    const db = readDB();
    
    // Find if this email owns any space
    const userSpace = db.accessKeys?.find(k => k.ownerEmail === userEmail);

    if (!userSpace) {
      return NextResponse.json({ error: 'No private space found for this Google account. You need an invite link from the administrator to claim a space first.' }, { status: 404 });
    }

    let user = db.users?.find(u => u.email === userEmail);
    if (!user) {
      user = {
        id: 'usr_' + Math.random().toString(36).substring(2, 10),
        email: userEmail,
        role: 'user',
        totpEnabled: false,
        createdAt: Date.now(),
        status: 'active'
      };
      db.users = db.users || [];
      db.users.push(user);
      writeDB(db);
    }

    // If 2FA is NOT required or explicitly disabled, and not yet enabled, allow direct login
    if (!user.totpEnabled && user.totpRequired !== true && !totpCode) {
      const expiresIn = 60 * 60 * 24 * 5 * 1000;
      const sessionCookie = await adminAuth.createSessionCookie(idToken, { expiresIn });
      const response = NextResponse.json({ success: true, redirectUrl: `/${userSpace.key}`, spaceUrl: `/${userSpace.key}` }, { status: 200 });
      response.cookies.set('session', sessionCookie, { maxAge: expiresIn, httpOnly: true, secure: process.env.NODE_ENV === 'production', path: '/', sameSite: 'lax' });
      return response;
    }

    // If TOTP is already enabled and no code provided, ask for 6-digit code
    if (user.totpEnabled && !totpCode) {
      return NextResponse.json({ requiresTotp: true }, { status: 200 });
    }

    // If 2FA is required but not yet enabled, show setup with stable secret
    if (!user.totpEnabled && !totpCode) {
      const secret = user.totpSecret || generateSecret();
      const otpauth = generateURI({ issuer: 'MediaServer', label: userEmail, secret });
      const qrCode = await QRCode.toDataURL(otpauth);
      
      if (user.totpSecret !== secret) {
        user.totpSecret = secret;
        writeDB(db);
      }

      return NextResponse.json({ setupTotp: true, qrCode, secret }, { status: 200 });
    }

    // If totpCode IS provided, verify it
    if (totpCode) {
      if (authMethod === 'email') {
        if (!user.emailOtpCode || !user.emailOtpExpires) {
          return NextResponse.json({ error: 'No email code requested.' }, { status: 400 });
        }
        if (Date.now() > user.emailOtpExpires) {
          return NextResponse.json({ error: 'Email code has expired. Please request a new one.' }, { status: 400 });
        }
        if (user.emailOtpCode !== totpCode) {
          return NextResponse.json({ error: 'Invalid email code. Please try again.' }, { status: 400 });
        }
        
        delete user.emailOtpCode;
        delete user.emailOtpExpires;
        writeDB(db);
      } else {
        const result = await verify({ token: totpCode, secret: user.totpSecret!, epochTolerance: 60 });
        if (!result.valid) {
          return NextResponse.json({ error: 'Invalid 2FA code. Please try again.' }, { status: 400 });
        }

        if (!user.totpEnabled) {
          user.totpEnabled = true;
          writeDB(db);
        }
      }
    }

    // Create a session cookie valid for 5 days
    const expiresIn = 60 * 60 * 24 * 5 * 1000;
    const sessionCookie = await adminAuth.createSessionCookie(idToken, { expiresIn });

    const response = NextResponse.json({ success: true, redirectUrl: `/${userSpace.key}`, spaceUrl: `/${userSpace.key}` }, { status: 200 });

    // Set the cookie
    response.cookies.set('session', sessionCookie, {
      maxAge: expiresIn,
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      sameSite: 'lax',
    });

    return response;
  } catch (error: any) {
    console.error('User login error', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
