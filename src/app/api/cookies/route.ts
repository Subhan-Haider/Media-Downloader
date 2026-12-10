import { NextResponse } from 'next/server';
import fs from 'fs';
import { join } from 'path';
import { cookies as requestCookies } from 'next/headers';
import { SESSION_COOKIE_NAME, verifySession } from '@/lib/auth';
import { inspectInstagramCookies } from '@/lib/instagram-cookies';

export async function POST(request: Request) {
  try {
    const jar = await requestCookies();
    const auth = await verifySession(jar.get(SESSION_COOKIE_NAME)?.value);
    if (!auth.isAdmin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const { cookies, type } = await request.json();

    if (typeof cookies !== 'string' || !cookies.trim()) {
      return NextResponse.json({ error: 'Missing cookies string' }, { status: 400 });
    }
    const instagram = type === 'instagram' ? inspectInstagramCookies(cookies) : undefined;
    if (instagram && !instagram.content) {
      return NextResponse.json({ error: instagram.error }, { status: 400 });
    }

    const dataDir = join(/*turbopackIgnore: true*/ process.cwd(), 'data');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    const filename = type === 'instagram' 
      ? 'instagram_cookies.txt' 
      : type === 'tubitv' 
        ? 'tubitv_cookies.txt' 
        : type === 'tiktok' 
          ? 'tiktok_cookies.txt' 
          : type === 'facebook'
            ? 'facebook_cookies.txt'
            : 'youtube_cookies.txt';
    const cookiesPath = join(dataDir, filename);
    fs.writeFileSync(cookiesPath, instagram?.content ?? cookies, 'utf8');

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Error saving cookies:', error);
    return NextResponse.json({ error: error.message || 'Failed to save cookies' }, { status: 500 });
  }
}
