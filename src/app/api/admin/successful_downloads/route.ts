import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import { readDB } from '@/lib/db';

// Simple admin auth check
function checkAdmin(req: Request) {
  const token = req.headers.get('cookie')?.split('auth_token=')[1]?.split(';')[0];
  if (!token) return false;
  try {
    const db = readDB();
    const payload = JSON.parse(Buffer.from(token, 'base64').toString('utf8'));
    return db.whitelist?.some(a => a.email === payload.email && (a.role === 'full' || a.role === 'super')) || false;
  } catch (e) {
    return false;
  }
}

export async function GET(req: Request) {
  if (!checkAdmin(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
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

export async function DELETE(req: Request) {
  if (!checkAdmin(req)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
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
