import { NextResponse } from 'next/server';
import { join } from 'path';
import fs from 'fs';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';
import { inspectInstagramCookies } from '@/lib/instagram-cookies';

const DATA_DIR = join(process.cwd(), 'data');

const ALLOWED_COOKIE_FILES: Record<string, string> = {
  instagram: 'instagram_cookies.txt',
  youtube: 'youtube_cookies.txt',
  tubitv: 'tubitv_cookies.txt',
  tiktok: 'tiktok_cookies.txt',
};

async function isAuthorized() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);
  return auth.authenticated && auth.isAdmin;
}

// GET: returns status of each cookie file (exists / size)
export async function GET() {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const status: Record<string, { exists: boolean; size: number; modified?: string; issue?: string }> = {};

  for (const [key, filename] of Object.entries(ALLOWED_COOKIE_FILES)) {
    const filePath = join(DATA_DIR, filename);
    if (fs.existsSync(filePath)) {
      const stat = fs.statSync(filePath);
      status[key] = { exists: true, size: stat.size, modified: stat.mtime.toISOString() };
      if (key === 'instagram') {
        status[key].issue = inspectInstagramCookies(fs.readFileSync(filePath, 'utf8')).error;
      }
    } else {
      status[key] = { exists: false, size: 0 };
    }
  }

  return NextResponse.json({ status });
}

// POST: upload a cookie file content
export async function POST(request: Request) {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { platform, content } = await request.json();

    if (typeof platform !== 'string' || !Object.hasOwn(ALLOWED_COOKIE_FILES, platform)) {
      return NextResponse.json({ error: 'Invalid platform. Choose Instagram, YouTube, TikTok, or Tubi TV.' }, { status: 400 });
    }

    if (!content || typeof content !== 'string') {
      return NextResponse.json({ error: 'Cookie content is required' }, { status: 400 });
    }

    // Basic validation: Netscape cookie file format
    let trimmed = content.trim();
    if (!trimmed.includes('\t')) {
      return NextResponse.json({ error: 'Invalid cookie format. Must be Netscape HTTP Cookie File format (tab-separated).' }, { status: 400 });
    }
    if (platform === 'instagram') {
      const result = inspectInstagramCookies(content);
      if (!result.content) return NextResponse.json({ error: result.error }, { status: 400 });
      trimmed = result.content;
    }

    // Ensure data directory exists
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    const filePath = join(DATA_DIR, ALLOWED_COOKIE_FILES[platform]);
    fs.writeFileSync(filePath, trimmed, 'utf-8');

    return NextResponse.json({ success: true, message: `${platform} cookies saved successfully.` });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Failed to save cookie file' }, { status: 500 });
  }
}

// DELETE: remove a cookie file
export async function DELETE(request: Request) {
  if (!(await isAuthorized())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { platform } = await request.json();

    if (typeof platform !== 'string' || !Object.hasOwn(ALLOWED_COOKIE_FILES, platform)) {
      return NextResponse.json({ error: 'Invalid platform' }, { status: 400 });
    }

    const filePath = join(DATA_DIR, ALLOWED_COOKIE_FILES[platform]);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    return NextResponse.json({ success: true, message: `${platform} cookies deleted.` });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Failed to delete cookie file' }, { status: 500 });
  }
}
