import { NextResponse } from 'next/server';
import { join } from 'path';
import { stat } from 'fs/promises';
import { readDB, writeDB } from '@/lib/db';
import { exec } from 'child_process';
import { promisify } from 'util';
import { cookies } from 'next/headers';
import { adminAuth } from '@/lib/firebaseAdmin';

const execAsync = promisify(exec);

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const resolvedParams = await params;
    const id = resolvedParams.id;
    
    // Authorization check
    const cookieStore = await cookies();
    const session = cookieStore.get('session')?.value;
    if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const decodedToken = await adminAuth.verifySessionCookie(session);
    if (!decodedToken.email) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = readDB();
    const index = db.library.findIndex(i => i.id === id);
    if (index === -1) return new NextResponse('Not found', { status: 404 });

    const item = db.library[index];
    if (!item.filename.toLowerCase().endsWith('.part')) {
      return NextResponse.json({ error: 'Not a .part file' }, { status: 400 });
    }

    const oldFilename = item.filename;
    const newFilename = oldFilename.replace(/\.part$/i, '.mp4');
    
    const oldPath = join(process.cwd(), 'data', 'library', oldFilename);
    const newPath = join(process.cwd(), 'data', 'library', newFilename);

    try {
      await stat(oldPath);
    } catch {
      return NextResponse.json({ error: 'File not found on disk' }, { status: 404 });
    }

    // Remux using ffmpeg to ensure valid mp4 structure. We use -c copy for speed.
    const command = `ffmpeg -y -i "${oldPath}" -c copy "${newPath}"`;
    await execAsync(command);

    // Delete the old .part file
    const fs = require('fs');
    if (fs.existsSync(oldPath)) {
      try { fs.unlinkSync(oldPath); } catch(e) {}
    }

    // Update DB
    db.library[index].filename = newFilename;
    db.library[index].status = 'completed'; // Ensure status is completed
    writeDB(db);

    return NextResponse.json({ success: true, newFilename });
  } catch (error: any) {
    console.error('Conversion error:', error);
    return NextResponse.json({ error: error.message || 'Failed to convert file' }, { status: 500 });
  }
}
