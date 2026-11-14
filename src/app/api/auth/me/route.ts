import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  const headers = {
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0',
    'Pragma': 'no-cache',
    'Expires': '0',
  };

  if (!session) {
    return NextResponse.json({
      authenticated: false,
      isAdmin: false,
      isSuperAdmin: false,
      isStaff: false,
      role: null,
      email: null,
      user: null
    }, { headers });
  }

  const auth = await verifySession(session);

  if (!auth.authenticated || !auth.user) {
    return NextResponse.json({
      authenticated: false,
      isAdmin: false,
      isSuperAdmin: false,
      isStaff: false,
      role: null,
      email: null,
      user: null
    }, { headers });
  }

  return NextResponse.json({
    authenticated: true,
    email: auth.email,
    role: auth.role,
    isAdmin: auth.isAdmin,
    isSuperAdmin: auth.isSuperAdmin,
    isStaff: auth.isStaff,
    user: {
      id: auth.user.id,
      email: auth.user.email,
      name: auth.user.name,
      role: auth.user.role,
      totpEnabled: !!auth.user.totpEnabled,
      totpRequired: !!auth.user.totpRequired,
      preferred2FA: auth.user.preferred2FA || 'totp',
      createdAt: auth.user.createdAt,
      lastLoginAt: auth.user.lastLoginAt,
      storageQuotaGb: auth.user.storageQuotaGb,
      spaceKey: auth.user.spaceKey,
    }
  }, { headers });
}
