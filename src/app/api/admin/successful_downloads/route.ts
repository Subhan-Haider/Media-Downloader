import { guard } from '@/lib/lootops';
import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
export async function GET(req: Request) {
  const denied = await guard(true);
  if (denied) return denied;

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
  const denied = await guard(true);
  if (denied) return denied;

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
