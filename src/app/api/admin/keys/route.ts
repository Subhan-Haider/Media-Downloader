import { NextResponse } from 'next/server';
import { readDB, writeDB } from '@/lib/db';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';

export async function GET() {
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);
  if (!auth.authenticated || !auth.isStaff) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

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
  const cookieStore = await cookies();
  const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  const auth = await verifySession(session);
  if (!auth.authenticated || !auth.isAdmin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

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
