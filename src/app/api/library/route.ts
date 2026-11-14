import { NextResponse } from 'next/server';
import { readDB, cleanupOldMedia } from '@/lib/db';
import { notifyDiscord } from '@/lib/discord';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';

export async function GET(request: Request) {
  cleanupOldMedia();
  const db = readDB();

  const urlObj = new URL(request.url);
  const accessKey = urlObj.searchParams.get('accessKey');
  
  let isAdmin = false;
  let userEmail: string | null = null;
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (session) {
      const auth = await verifySession(session);
      if (auth.authenticated) {
        isAdmin = auth.isAdmin;
        userEmail = auth.email;
      }
    }
  } catch (e) {}

  let filteredLibrary = db.library;
  if (!isAdmin) {
    if (accessKey) {
      const keyObj = db.accessKeys?.find(k => k.key === accessKey);
      // Secure it: if claimed, verify the userEmail matches
      if (keyObj && keyObj.ownerEmail && keyObj.ownerEmail.toLowerCase() !== userEmail?.toLowerCase()) {
        const isAllowed = keyObj.allowedEmails?.some(e => e.toLowerCase() === userEmail?.toLowerCase());
        if (!isAllowed) {
          return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
        }
      }
      filteredLibrary = db.library.filter(q => q.ownerKey === accessKey && !q.isPrivate);
    } else {
      // Library for non-admin: public items + user's own downloads
      filteredLibrary = db.library.filter(item => {
        // If the user downloaded this item, they can always see it in their library!
        if (userEmail && item.userEmail?.toLowerCase() === userEmail.toLowerCase()) {
          return true;
        }
        return !item.isPrivate && !item.ownerKey;
      });
    }
  }

  return NextResponse.json({ library: filteredLibrary, isAdmin, userEmail });
}

export async function DELETE() {
  const fs = require('fs');
  const path = require('path');
  const { readDB, writeDB } = require('@/lib/db');
  
  const db = readDB();
  const count = db.library.length;
  
  for (const item of db.library) {
    const filePath = path.join(process.cwd(), 'data', 'library', item.filename);
    if (fs.existsSync(filePath)) {
      try { fs.unlinkSync(filePath); } catch(e) {}
    }
  }
  
  db.library = [];
  writeDB(db);

  // 🔔 Discord: library cleared
  notifyDiscord({
    event: 'library_cleared',
    title: `All ${count} file${count !== 1 ? 's' : ''} permanently deleted`,
    url: '',
    id: 'library',
    fileSizeMB: 0,
  }).catch(() => {});
  
  return NextResponse.json({ success: true });
}
