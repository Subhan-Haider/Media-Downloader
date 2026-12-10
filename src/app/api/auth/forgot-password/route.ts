import { NextResponse } from 'next/server';
import { STORAGE_AUTH_ORIGIN } from '@/lib/storage-auth';

export async function POST(request: Request) {
  const data = await request.json().catch(() => null);
  const email = typeof data?.email === 'string' ? data.email.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  }
  try {
    const upstream = await fetch(`${STORAGE_AUTH_ORIGIN}/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (upstream.status === 429) {
      return NextResponse.json({ error: 'Too many requests. Try again later.' }, { status: 429 });
    }
    if (!upstream.ok && ![400, 404, 422].includes(upstream.status)) throw new Error('Reset unavailable');
    return NextResponse.json({ message: 'If an account exists for that email, look for a password reset link in your inbox.' });
  } catch {
    return NextResponse.json({ error: 'Password reset is unavailable. Try again shortly.' }, { status: 502 });
  }
}
