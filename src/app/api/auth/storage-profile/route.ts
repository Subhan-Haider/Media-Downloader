import { createHash } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { parseSessionToken, SESSION_COOKIE_NAME, verifySession } from '@/lib/auth';
import { STORAGE_AUTH_ORIGIN, STORAGE_TOKEN_COOKIE } from '@/lib/storage-auth';

async function profile(request?: Request) {
  const jar = await cookies();
  const session = jar.get(SESSION_COOKIE_NAME)?.value;
  const token = jar.get(STORAGE_TOKEN_COOKIE)?.value;
  const auth = await verifySession(session);
  if (!auth.authenticated) {
    return NextResponse.json({ error: 'Sign in to view your profile.' }, { status: 401 });
  }
  if (!token || !session || parseSessionToken(session)?.storageTokenHash !== createHash('sha256').update(token).digest('hex')) {
    return NextResponse.json({ error: 'Sign in with your password to manage your storage profile.' }, { status: 403 });
  }

  let body: string | undefined;
  if (request) {
    const fields = await request.json().catch(() => null);
    if (typeof fields?.name !== 'string' || typeof fields?.avatar !== 'string' ||
        fields.name.length > 120 || fields.avatar.length > 2048 ||
        (fields.avatar && !URL.canParse(fields.avatar)) ||
        (fields.avatar && new URL(fields.avatar).protocol !== 'https:') ||
        (fields.metadata !== undefined && (!fields.metadata || typeof fields.metadata !== 'object' || Array.isArray(fields.metadata)))) {
      return NextResponse.json({ error: 'Enter a valid name, HTTPS avatar URL, and metadata object.' }, { status: 400 });
    }
    body = JSON.stringify({ name: fields.name.trim(), avatar: fields.avatar, metadata: fields.metadata });
  }

  try {
    const upstream = await fetch(`${STORAGE_AUTH_ORIGIN}/auth/me`, {
      method: request ? 'PUT' : 'GET',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    const result = upstream.status === 204 ? null : await upstream.json().catch(() => null);
    if (!upstream.ok || result?.success === false || (!request && !result)) {
      const expired = upstream.status === 401 || upstream.status === 403;
      return NextResponse.json(
        { error: expired ? 'Your storage session expired. Sign in again.' : 'The storage service could not process your profile.' },
        { status: expired ? 401 : 502 },
      );
    }
    return NextResponse.json(request ? { success: true } : { profile: result.profile ?? result }, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch {
    return NextResponse.json({ error: 'The storage service is unavailable.' }, { status: 502 });
  }
}

export async function GET() {
  return profile();
}

export async function PUT(request: Request) {
  return profile(request);
}
