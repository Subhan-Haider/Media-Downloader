import { notificationEvents } from '@/lib/notificationEvents';
import { guard } from '@/lib/lootops';
import { NextResponse } from 'next/server';
import { readDB, writeDB } from '@/lib/db';

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  const db = readDB();
  return NextResponse.json({ preferences: db.notificationPreferences || {} });
}

export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  try {
    const { event, enabled } = await req.json();
    if ((!notificationEvents.includes(event) && event !== 'all') || typeof enabled !== 'boolean') {
      return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });
    }
    const db = readDB();
    if (!db.notificationPreferences) db.notificationPreferences = {};
    for (const key of event === 'all' ? notificationEvents : [event]) {
      db.notificationPreferences[key] = enabled;
    }
    writeDB(db);
    return NextResponse.json({ success: true, event, enabled });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
