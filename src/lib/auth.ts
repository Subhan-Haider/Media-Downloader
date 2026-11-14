import crypto from 'crypto';
import { adminAuth } from './firebaseAdmin';
import { readDB, writeDB, UserRecord, UserRole } from './db';
import { generateSecret, verify as otplibVerify, generateURI } from 'otplib';
import QRCode from 'qrcode';
import nodemailer from 'nodemailer';

const SESSION_SECRET = process.env.SESSION_SECRET || process.env.API_KEY || 'mediaload-ultra-secure-session-key-2026-v2';
const SESSION_COOKIE_NAME = 'session';
const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  email: string;
  role: UserRole;
  userId?: string;
  exp: number; // Unix timestamp in ms
  iat: number;
}

// ----------------------------------------------------
// Secure HMAC Signed Session Tokens
// ----------------------------------------------------

export function signSessionToken(payload: Omit<SessionPayload, 'iat'>): string {
  const fullPayload: SessionPayload = {
    ...payload,
    iat: Date.now(),
  };
  const payloadB64 = Buffer.from(JSON.stringify(fullPayload)).toString('base64url');
  const hmac = crypto.createHmac('sha256', SESSION_SECRET);
  hmac.update(payloadB64);
  const signature = hmac.digest('base64url');
  return `${payloadB64}.${signature}`;
}

export function parseSessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payloadB64, signature] = parts;
  const hmac = crypto.createHmac('sha256', SESSION_SECRET);
  hmac.update(payloadB64);
  const expectedSig = hmac.digest('base64url');

  try {
    const isSigValid = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig));
    if (!isSigValid) return null;

    const jsonStr = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const parsed: SessionPayload = JSON.parse(jsonStr);

    if (Date.now() > parsed.exp) {
      return null; // Expired
    }

    return parsed;
  } catch (e) {
    return null;
  }
}

// ----------------------------------------------------
// Unified Session Verification
// Supports both our HMAC token and Firebase session cookies
// ----------------------------------------------------

export interface AuthContext {
  authenticated: boolean;
  email: string | null;
  role: UserRole;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isStaff: boolean; // super_admin, admin, moderator
  user: UserRecord | null;
}

export async function verifySession(sessionCookie?: string | null): Promise<AuthContext> {
  const unauth: AuthContext = {
    authenticated: false,
    email: null,
    role: 'user',
    isAdmin: false,
    isSuperAdmin: false,
    isStaff: false,
    user: null,
  };

  if (!sessionCookie) return unauth;

  let resolvedEmail: string | null = null;

  // 1. Try our direct HMAC token
  const parsedHmac = parseSessionToken(sessionCookie);
  if (parsedHmac && parsedHmac.email) {
    resolvedEmail = parsedHmac.email.trim().toLowerCase();
  }

  // 2. If not HMAC, try Firebase session cookie
  if (!resolvedEmail && adminAuth && typeof adminAuth.verifySessionCookie === 'function') {
    try {
      const decoded = await adminAuth.verifySessionCookie(sessionCookie, false);
      if (decoded && decoded.email) {
        resolvedEmail = decoded.email.trim().toLowerCase();
      }
    } catch (e) {
      // Not a valid Firebase cookie either
    }
  }

  if (!resolvedEmail) return unauth;

  // 3. Resolve user and role from database
  const db = readDB();
  const dbUsers = db.users || [];
  let userRecord = dbUsers.find(u => u.email.toLowerCase() === resolvedEmail);

  // Check if email belongs to hardcoded/env default super admins
  const defaultSuperAdmins = [
    'setupg98@gmail.com',
    'setupg963@gmail.com',
    'subhansyed500@gmail.com',
  ];
  if (process.env.ADMIN_EMAIL) {
    process.env.ADMIN_EMAIL.split(',').forEach(e => {
      const t = e.trim().toLowerCase();
      if (t && !defaultSuperAdmins.includes(t)) defaultSuperAdmins.push(t);
    });
  }
  if (process.env.SMTP_USER) {
    const t = process.env.SMTP_USER.trim().toLowerCase();
    if (t && t.includes('@') && !defaultSuperAdmins.includes(t)) defaultSuperAdmins.push(t);
  }

  const isDefaultSuper = defaultSuperAdmins.some(a => a.toLowerCase() === resolvedEmail);

  // Auto-provision or update user record
  if (!userRecord) {
    userRecord = {
      id: 'usr_' + crypto.randomBytes(8).toString('hex'),
      email: resolvedEmail,
      role: isDefaultSuper ? 'super_admin' : 'user',
      totpEnabled: false,
      totpRequired: isDefaultSuper,
      createdAt: Date.now(),
      lastLoginAt: Date.now(),
      status: 'active',
    };
    db.users = db.users || [];
    db.users.push(userRecord);
    writeDB(db);
  } else {
    if (!userRecord.id) {
      userRecord.id = 'usr_' + crypto.randomBytes(8).toString('hex');
      writeDB(db);
    }
    if (isDefaultSuper && userRecord.role !== 'super_admin') {
      userRecord.role = 'super_admin';
      writeDB(db);
    }
  }

  // Suspended accounts cannot authenticate
  if (userRecord.status === 'suspended') {
    return unauth;
  }

  const role: UserRole = userRecord.role || (isDefaultSuper ? 'super_admin' : 'user');
  const isSuperAdmin = role === 'super_admin';
  const isAdmin = role === 'super_admin' || role === 'admin';
  const isStaff = isAdmin || role === 'moderator';

  return {
    authenticated: true,
    email: resolvedEmail,
    role,
    isAdmin,
    isSuperAdmin,
    isStaff,
    user: userRecord,
  };
}

// ----------------------------------------------------
// 2FA TOTP & Backup Codes Helpers
// ----------------------------------------------------

export function generateTotpSecret(email: string) {
  const secret = generateSecret();
  const otpauth = generateURI({
    issuer: 'MediaLoad',
    label: email,
    secret,
  });
  return { secret, otpauth };
}

export async function generateTotpQrCode(otpauth: string): Promise<string> {
  return await QRCode.toDataURL(otpauth, {
    margin: 2,
    width: 240,
    color: {
      dark: '#059669',
      light: '#ffffff'
    }
  });
}

export async function verifyTotpToken(secret: string, token: string): Promise<boolean> {
  try {
    const cleanToken = token.trim().replace(/\s+/g, '');
    const result = await otplibVerify({
      token: cleanToken,
      secret,
      epochTolerance: 60, // allow 1 minute clock drift
    });
    return result.valid;
  } catch (e) {
    return false;
  }
}

export function generateBackupCodes(count: number = 8): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    const part1 = crypto.randomBytes(2).toString('hex');
    const part2 = crypto.randomBytes(2).toString('hex');
    codes.push(`${part1}-${part2}`);
  }
  return codes;
}

// ----------------------------------------------------
// Email OTP Sender (SMTP)
// ----------------------------------------------------

export async function sendEmailOtp(toEmail: string, code: string, purpose: 'login' | '2fa' | 'setup' = 'login') {
  if (process.env.SMTP_ENABLED !== 'true') {
    console.warn(`[SMTP Disabled] Verification code for ${toEmail} is: ${code}`);
    return false;
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: parseInt(process.env.SMTP_PORT || '587'),
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const subject = purpose === '2fa' 
    ? 'Your MediaLoad Two-Factor Authentication Code'
    : purpose === 'setup'
    ? 'Verify Your Email to Setup 2FA - MediaLoad'
    : 'Your MediaLoad Login Verification Code';

  const titleText = purpose === '2fa' ? 'Two-Factor Verification' : 'Sign In Verification';

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="utf-8">
      <title>${subject}</title>
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
    </head>
    <body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
      <div style="max-width: 480px; margin: 0 auto; background-color: #ffffff; padding: 36px 32px; border-radius: 20px; box-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 0 0 1px #e2e8f0;">
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="display: inline-block; padding: 10px 18px; background: linear-gradient(135deg, #059669 0%, #10b981 100%); border-radius: 14px; color: #ffffff; font-weight: 800; font-size: 18px; letter-spacing: -0.02em;">
            MediaLoad
          </div>
        </div>

        <h2 style="font-size: 22px; font-weight: 800; color: #0f172a; margin: 0 0 12px 0; text-align: center; letter-spacing: -0.02em;">
          ${titleText}
        </h2>

        <p style="font-size: 15px; line-height: 1.6; color: #64748b; margin: 0 0 24px 0; text-align: center;">
          Use the 6-digit one-time code below to authenticate your MediaLoad account. This code is confidential and expires in 10 minutes.
        </p>

        <div style="background: #f0fdf4; border: 1.5px dashed #86efac; border-radius: 16px; padding: 20px; text-align: center; margin-bottom: 24px;">
          <span style="font-family: 'Courier New', monospace; font-size: 36px; font-weight: 800; letter-spacing: 8px; color: #065f46;">
            ${code}
          </span>
        </div>

        <p style="font-size: 13px; color: #94a3b8; line-height: 1.5; margin: 0; text-align: center;">
          If you did not request this verification code, please ignore this email or update your account security immediately.
        </p>

        <div style="margin-top: 32px; padding-top: 20px; border-top: 1px solid #f1f5f9; text-align: center; font-size: 12px; color: #94a3b8;">
          &copy; ${new Date().getFullYear()} MediaLoad Cloud. High-fidelity private media storage.
        </div>
      </div>
    </body>
    </html>
  `;

  await transporter.sendMail({
    from: `"MediaLoad Security" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to: toEmail,
    subject,
    text: `Your MediaLoad verification code is: ${code}\nThis code expires in 10 minutes.`,
    html,
  });

  return true;
}

export { SESSION_COOKIE_NAME, SESSION_MAX_AGE_SEC };
