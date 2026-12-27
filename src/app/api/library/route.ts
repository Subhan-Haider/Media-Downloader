import { guard, session, failure } from '@/lib/lootops';
import { NextResponse } from 'next/server';
import { readDB, cleanupOldMedia } from '@/lib/db';
import { notifyDiscord } from '@/lib/discord';


export async function GET(request: Request) {
  cleanupOldMedia();
  const db = readDB();

  const urlObj = new URL(request.url);
  const accessKey = urlObj.searchParams.get('accessKey');
  
  let user;
  try { user = await session(); } catch (error) { return failure(error); }
  const userEmail = user?.email;
  const isAdmin = user?.isAdmin;

  let filteredLibrary = db.library;
  if (!isAdmin) {
    if (accessKey) {
      const keyObj = db.accessKeys?.find(k => k.key === accessKey);
      if (!keyObj?.ownerEmail || keyObj.isActive === false) return NextResponse.json({error: 'Access denied'}, {status: 403});
      if (keyObj && keyObj.ownerEmail && keyObj.ownerEmail !== userEmail) {
        const isAllowed = keyObj.allowedEmails?.some(e => e.toLowerCase() === userEmail?.toLowerCase());
        if (!isAllowed) {
          return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
        }
      }
      filteredLibrary = db.library.filter(q => q.ownerKey === accessKey);
    } else {
      // Global library requested by non-admin
      filteredLibrary = db.library.filter(item => {
        if (!item.isPrivate && !item.ownerKey) return true;
        // If it is private, check if the user has access to its ownerKey space
        if (item.ownerKey) {
          const keyObj = db.accessKeys?.find(k => k.key === item.ownerKey);
          if (!keyObj) return false;
          if (!keyObj.ownerEmail || keyObj.isActive === false) return false;
          if (keyObj.ownerEmail.toLowerCase() === userEmail?.toLowerCase()) return true;
          const isAllowed = keyObj.allowedEmails?.some(e => e.toLowerCase() === userEmail?.toLowerCase());
          if (isAllowed) return true;
        }
        return false;
      });
    }
  }

  return NextResponse.json({ library: filteredLibrary });
}

export async function DELETE() {
  const denied = await guard(true);
  if (denied) return denied;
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
