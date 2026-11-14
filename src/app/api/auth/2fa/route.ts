import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { 
  verifySession, 
  generateTotpSecret, 
  generateTotpQrCode, 
  verifyTotpToken, 
  generateBackupCodes, 
  SESSION_COOKIE_NAME 
} from '@/lib/auth';
import { getUserByEmail, saveUser } from '@/lib/db';

export async function GET() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);

  if (!auth.authenticated || !auth.user || !auth.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const user = getUserByEmail(auth.email);
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  // If TOTP is not enabled, generate a setup secret and QR code for this user
  let setupData: { secret: string; qrCode: string } | null = null;
  if (!user.totpEnabled) {
    let secret = user.totpSecret;
    if (!secret) {
      const generated = generateTotpSecret(user.email);
      secret = generated.secret;
      saveUser({ email: user.email, totpSecret: secret });
    }
    const otpauth = `otpauth://totp/MediaLoad:${encodeURIComponent(user.email)}?secret=${secret}&issuer=MediaLoad`;
    const qrCode = await generateTotpQrCode(otpauth);
    setupData = { secret, qrCode };
  }

  return NextResponse.json({
    totpEnabled: !!user.totpEnabled,
    totpRequired: !!user.totpRequired,
    preferred2FA: user.preferred2FA || 'totp',
    hasBackupCodes: (user.backupCodes || []).length > 0,
    remainingBackupCodesCount: (user.backupCodes || []).length,
    setupData,
  });
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);

  if (!auth.authenticated || !auth.user || !auth.email) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const user = getUserByEmail(auth.email);
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  const body = await request.json();
  const { action, code, preferredMethod } = body;

  if (action === 'verify_and_enable') {
    if (!code || typeof code !== 'string') {
      return NextResponse.json({ error: 'Please enter the 6-digit verification code' }, { status: 400 });
    }

    if (!user.totpSecret) {
      return NextResponse.json({ error: 'No 2FA setup in progress' }, { status: 400 });
    }

    const isValid = await verifyTotpToken(user.totpSecret, code);
    if (!isValid) {
      return NextResponse.json({ error: 'Invalid verification code. Check your authenticator app.' }, { status: 400 });
    }

    const backupCodes = generateBackupCodes(8);
    saveUser({
      email: user.email,
      totpEnabled: true,
      backupCodes,
    });

    return NextResponse.json({
      success: true,
      message: 'Two-factor authentication successfully enabled!',
      backupCodes,
    });
  }

  if (action === 'disable') {
    // If user is super admin and 2FA is strictly enforced, prevent disabling unless code is provided
    if (user.role === 'super_admin' && !code) {
      return NextResponse.json({ error: 'Enter your 6-digit authenticator code to confirm disabling 2FA' }, { status: 400 });
    }

    if (code && user.totpSecret) {
      const isValid = await verifyTotpToken(user.totpSecret, code);
      if (!isValid) {
        return NextResponse.json({ error: 'Invalid authenticator code' }, { status: 400 });
      }
    }

    saveUser({
      email: user.email,
      totpEnabled: false,
      totpSecret: undefined,
      backupCodes: [],
    });

    return NextResponse.json({
      success: true,
      message: 'Two-factor authentication has been disabled.',
    });
  }

  if (action === 'regenerate_backup_codes') {
    if (!user.totpEnabled) {
      return NextResponse.json({ error: '2FA must be enabled to generate backup codes' }, { status: 400 });
    }

    const backupCodes = generateBackupCodes(8);
    saveUser({
      email: user.email,
      backupCodes,
    });

    return NextResponse.json({
      success: true,
      backupCodes,
    });
  }

  if (action === 'set_preference') {
    if (preferredMethod !== 'totp' && preferredMethod !== 'email') {
      return NextResponse.json({ error: 'Invalid 2FA method' }, { status: 400 });
    }

    saveUser({
      email: user.email,
      preferred2FA: preferredMethod,
    });

    return NextResponse.json({
      success: true,
      message: `Preferred 2FA method set to ${preferredMethod === 'totp' ? 'Authenticator App' : 'Email OTP'}.`,
    });
  }

  return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
}
