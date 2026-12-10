import { NextResponse } from 'next/server';
import { STORAGE_TOKEN_COOKIE } from '@/lib/storage-auth';

export async function POST() {
  const response = NextResponse.json({ success: true }, { status: 200 });

  // Clear the session cookie
  response.cookies.set('session', '', {
    maxAge: -1,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    sameSite: 'lax',
  });
  response.cookies.delete(STORAGE_TOKEN_COOKIE);

  return response;
}
