import { NextResponse } from 'next/server';
import { readDB, writeDB } from '@/lib/db';
import { cookies } from 'next/headers';
import { adminAuth } from '@/lib/firebaseAdmin';

export async function POST(request: Request) {
  try {
    const { key, email, action } = await request.json();
    if (!key || !email || !action) return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });

    const cookieStore = await cookies();
    const session = cookieStore.get('session')?.value;
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decodedToken = await adminAuth.verifySessionCookie(session);
    const userEmail = decodedToken.email;

    const db = readDB();
    const keyObj = db.accessKeys?.find(k => k.key === key);

    if (!keyObj || keyObj.ownerEmail?.toLowerCase() !== userEmail?.toLowerCase()) {
      return NextResponse.json({ error: 'Not authorized to manage this space' }, { status: 403 });
    }

    if (!keyObj.allowedEmails) keyObj.allowedEmails = [];

    if (action === 'add') {
      if (!keyObj.allowedEmails.includes(email)) {
        keyObj.allowedEmails.push(email);
      }
    } else if (action === 'remove') {
      keyObj.allowedEmails = keyObj.allowedEmails.filter(e => e !== email);
    }

    writeDB(db);
    return NextResponse.json({ success: true, allowedEmails: keyObj.allowedEmails });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
