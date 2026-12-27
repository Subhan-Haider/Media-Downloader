import { session, failure } from '@/lib/lootops';
import { NextResponse } from 'next/server';
import { readDB } from '@/lib/db';

export async function POST(request: Request) {
  try {
    const { key } = await request.json();

    if (!key) {
      return NextResponse.json({ error: 'Key is required' }, { status: 400 });
    }

    const db = readDB();
    const keyObj = db.accessKeys?.find(k => k.key === key);

    if (!keyObj || keyObj.isActive === false) {
      return NextResponse.json({ error: 'Invalid key' }, { status: 404 });
    }

    // Check auth
    let user;
    try { user = await session(); } catch (error) { return failure(error); }
    const userEmail = user?.email;
    const isAdmin = user?.isAdmin;

    // If key is claimed, check if user matches ownerEmail, is in allowedEmails, or is admin
    if (keyObj.ownerEmail) {
      const isOwner = keyObj.ownerEmail === userEmail;
      const isAllowed = keyObj.allowedEmails?.includes(userEmail || '');
      if (!isAdmin && !isOwner && !isAllowed) {
        return NextResponse.json({ error: 'Unauthorized', claimed: true }, { status: 403 });
      }
    }

    return NextResponse.json({ 
      valid: true, 
      claimed: !!keyObj.ownerEmail,
      name: keyObj.name, 
      usedGb: keyObj.usedGb, 
      maxGb: keyObj.maxGb,
      ownerEmail: keyObj.ownerEmail,
      allowedEmails: keyObj.allowedEmails || [],
      currentUserEmail: userEmail
    });
  } catch (error) {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
