import { requireUser, failure } from '@/lib/lootops';
import { NextResponse } from 'next/server';
import { readDB, writeDB } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { key, email, action } = await request.json();
    if (!key || !email || !action) return NextResponse.json({ error: 'Missing parameters' }, { status: 400 });

    const { email: userEmail } = await requireUser();

    const db = readDB();
    const keyObj = db.accessKeys?.find(k => k.key === key);

    if (!keyObj || keyObj.ownerEmail !== userEmail) {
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
    return failure(error);
  }
}
