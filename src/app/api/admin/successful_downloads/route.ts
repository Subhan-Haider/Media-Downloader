import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';

async function checkAdmin() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);
  return auth.authenticated && (auth.isAdmin || auth.isStaff);
}

export async function GET() {
  if (!(await checkAdmin())) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
  }

  try {
    const logPath = path.join(process.cwd(), 'data', 'successful_downloads.txt');
    if (!fs.existsSync(logPath)) {
      return NextResponse.json({ links: [] });
    }
    const content = fs.readFileSync(logPath, 'utf8');
    const links = content.split('\n').filter(Boolean);
    return NextResponse.json({ links: links.reverse() });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);
  if (!auth.authenticated || !auth.isAdmin) {
    return NextResponse.json({ error: 'Unauthorized: Admin access required' }, { status: 403 });
  }

  try {
    const logPath = path.join(process.cwd(), 'data', 'successful_downloads.txt');
    if (fs.existsSync(logPath)) {
      fs.unlinkSync(logPath);
    }
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
