import { guard } from '@/lib/lootops';
import { NextResponse } from 'next/server';
import { readDB, writeDB } from '@/lib/db';

export async function GET() {
  const denied = await guard();
  if (denied) return denied;
  try {
    const db = readDB();
    const keysWithStats = (db.accessKeys || []).map(k => {
      const downloadsCount = db.library.filter(m => m.ownerKey === k.key).length + 
                             db.queue.filter(m => m.ownerKey === k.key).length;
      return { ...k, downloadsCount };
    });
    return NextResponse.json({ keys: keysWithStats });
  } catch (error) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
}

export async function POST(request: Request) {
  const denied = await guard(true);
  if (denied) return denied;
  try {
    const { action, keyData, keyId } = await request.json();
    const db = readDB();

    if (!db.accessKeys) db.accessKeys = [];

    if (action === 'create') {
      db.accessKeys.push(keyData);
    } else if (action === 'delete') {
      db.accessKeys = db.accessKeys.filter(k => k.key !== keyId);
    } else if (action === 'update') {
      const idx = db.accessKeys.findIndex(k => k.key === keyId);
      if (idx !== -1) {
        db.accessKeys[idx] = { ...db.accessKeys[idx], ...keyData };
      }
    }

    writeDB(db);
    return NextResponse.json({ success: true, keys: db.accessKeys });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to manage keys' }, { status: 500 });
  }
}
