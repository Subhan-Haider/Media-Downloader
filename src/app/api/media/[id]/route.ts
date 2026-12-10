import { NextResponse } from 'next/server';
import { join } from 'path';
import { stat, createReadStream } from 'fs';
import { isMediaRestricted, readDB, writeDB } from '@/lib/db';
import { promisify } from 'util';
import { notifyDiscord, getIp, getCountry, getUserAgent } from '@/lib/discord';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';

const statAsync = promisify(stat);

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const resolvedParams = await params;
  const id = resolvedParams.id;
  
  const db = readDB();
  const item = db.library.find(i => i.id === id);
  if (!item) {
    // 🔔 Discord: dead share link
    notifyDiscord({
      event: 'media_not_found',
      title: `File ID \`${id}\` not found`,
      url: request.url,
      id,
      visitorIp: getIp(request),
      visitorCountry: getCountry(request),
      visitorDevice: getUserAgent(request),
    }).catch(() => {});
    return new NextResponse('Not found', { status: 404 });
  }

  const restricted = isMediaRestricted(item);
  if (restricted) {
    let isAuthorized = false;
    try {
      const cookieStore = await cookies();
      const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      if (session) {
        const auth = await verifySession(session);
        if (auth.authenticated) {
          if (auth.isAdmin) isAuthorized = true;
          else if (auth.email && item.userEmail && auth.email.toLowerCase() === item.userEmail.toLowerCase()) {
            isAuthorized = true;
          }
        }
      }
    } catch (_) {}

    if (!isAuthorized) {
      return new NextResponse('Unauthorized: Only the user who downloaded this video can access or view it.', { status: 403 });
    }
  }

  const url = new URL(request.url);
  const isDownload = url.searchParams.get('download') === 'true';
  const isEnhance = url.searchParams.get('enhance') === 'true';
  
  let targetFilePath = join(process.cwd(), 'data', 'library', item.filename);
  const fileExtension = item.filename.split('.').pop()?.toLowerCase() || 'mp4';
  const ext = `.${fileExtension}`;
  const isImageFile = ['.jpg', '.jpeg', '.png', '.webp', '.avif'].includes(ext);

  if (isEnhance && isImageFile && db.settings?.enableImageZoomEnhance !== false) {
    const fs = require('fs');
    const enhancedPath = join(process.cwd(), 'data', 'library', `.enhanced_${item.filename}`);
    if (!fs.existsSync(enhancedPath)) {
      try {
        const { promisify } = require('util');
        const execAsync = promisify(require('child_process').exec);
        const pyBin = process.platform === 'win32' ? 'python' : 'python3';
        const helperPath = join(process.cwd(), 'image_enhancer.py');
        await execAsync(`"${pyBin}" "${helperPath}" "${targetFilePath}" "${enhancedPath}" 2.0`);
      } catch (err) {
        console.error('Enhancement generation failed:', err);
      }
    }
    if (fs.existsSync(enhancedPath)) {
      targetFilePath = enhancedPath;
    }
  }

  try {
    const fileStat = await statAsync(targetFilePath);
    const rangeHeader = request.headers.get('range');
    
    let start = 0;
    let end = fileStat.size - 1;
    let isPartial = false;

    if (rangeHeader && rangeHeader.startsWith('bytes=')) {
      const parts = rangeHeader.replace(/bytes=/, '').split('-');
      const parsedStart = parseInt(parts[0], 10);
      const parsedEnd = parts[1] ? parseInt(parts[1], 10) : end;
      
      if (!isNaN(parsedStart) && parsedStart <= end) {
        start = parsedStart;
        end = Math.min(parsedEnd, end);
        isPartial = true;
      }
    }

    const chunkSize = end - start + 1;
    const stream = createReadStream(targetFilePath, isPartial ? { start, end } : undefined);
    
    const readableStream = new ReadableStream({
      start(controller) {
        stream.on('data', chunk => controller.enqueue(chunk));
        stream.on('end', () => controller.close());
        stream.on('error', err => controller.error(err));
      },
      cancel() {
        stream.destroy();
      }
    });

    const safeTitle = item.title.replace(/[^a-zA-Z0-9 \-_]/g, '').trim() || 'media';

    // 🔔 Discord: visitor notification
    const visitorIp = getIp(request);
    const visitorCountry = getCountry(request);
    const visitorDevice = getUserAgent(request);
    const referer = request.headers.get('referer') || undefined;
    const mediaType = ext === '.mp3' ? 'audio' : ['.jpg','.jpeg','.png','.webp','.avif','.gif'].includes(ext) ? 'image' : 'video';

    if (isDownload) {
      notifyDiscord({
        event: 'file_download',
        title: item.title,
        url: request.url,
        id: item.id,
        type: mediaType,
        thumbnail: item.thumbnail,
        visitorIp,
        visitorCountry,
        visitorDevice,
        referer,
      }).catch(() => {});
    } else {
      notifyDiscord({
        event: 'media_streamed',
        title: item.title,
        url: request.url,
        id: item.id,
        type: mediaType,
        thumbnail: item.thumbnail,
        visitorIp,
        visitorCountry,
        visitorDevice,
        referer,
      }).catch(() => {});
    }
    
    let contentType = 'video/mp4';
    if (ext === '.mp3') contentType = 'audio/mpeg';
    else if (['.jpg', '.jpeg'].includes(ext)) contentType = 'image/jpeg';
    else if (ext === '.png') contentType = 'image/png';
    else if (ext === '.webp') contentType = 'image/webp';
    else if (ext === '.avif') contentType = 'image/avif';
    else if (ext === '.gif') contentType = 'image/gif';
    else if (ext === '.webm') contentType = 'video/webm';
    else if (ext === '.mkv') contentType = 'video/x-matroska';
    else if (ext === '.mov') contentType = 'video/quicktime';
    else if (ext === '.ogv') contentType = 'video/ogg';
    else if (ext === '.ts') contentType = 'video/mp2t';
    else if (ext === '.flv') contentType = 'video/x-flv';
    else if (ext === '.3gp') contentType = 'video/3gpp';

    const responseHeaders: Record<string, string> = {
      'Content-Type': contentType,
      'Content-Length': chunkSize.toString(),
      'Accept-Ranges': 'bytes',
      'Cache-Control': restricted ? 'private, no-store' : 'public, max-age=0, must-revalidate',
      ...(isDownload && { 'Content-Disposition': `attachment; filename="${safeTitle}${ext}"` })
    };

    if (isPartial) {
      responseHeaders['Content-Range'] = `bytes ${start}-${end}/${fileStat.size}`;
      return new NextResponse(readableStream as any, {
        status: 206,
        headers: responseHeaders,
      });
    }

    return new NextResponse(readableStream as any, {
      status: 200,
      headers: responseHeaders,
    });
  } catch(e) {
    return new NextResponse('File not found on disk', { status: 404 });
  }
}

export async function DELETE(request: Request, context: any) {
  const params = await context.params;
  const id = params.id;
  
  const db = readDB();
  const index = db.library.findIndex(i => i.id === id);
  if (index === -1) return new NextResponse('Not found', { status: 404 });

  const item = db.library[index];
  const filePath = join(process.cwd(), 'data', 'library', item.filename);

  // 🔔 Discord: file deleted notification
  notifyDiscord({
    event: 'file_deleted',
    title: item.title,
    url: '',
    id: item.id,
    type: item.filename.endsWith('.mp3') ? 'audio' : 'image'.match(/\.(jpg|png|webp)$/) ? 'image' : 'video',
    thumbnail: item.thumbnail,
  }).catch(() => {});

  // Remove from DB
  db.library.splice(index, 1);
  const { writeDB } = require('@/lib/db');
  writeDB(db);

  // Delete file
  const fs = require('fs');
  if (fs.existsSync(filePath)) {
    try { fs.unlinkSync(filePath); } catch(e) {}
  }

  return NextResponse.json({ success: true });
}

export async function PATCH(request: Request, context: any) {
  try {
    const params = await context.params;
    const id = params.id;
    
    const cookieStore = await cookies();
    const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const auth = await verifySession(session);
    if (!auth.authenticated) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { isPrivate } = await request.json();
    if (typeof isPrivate !== 'boolean') return NextResponse.json({ error: 'Invalid payload' }, { status: 400 });

    const db = readDB();
    const index = db.library.findIndex(i => i.id === id);
    if (index === -1) return new NextResponse('Not found', { status: 404 });

    const targetItem = db.library[index];
    const isOwner = auth.email && targetItem.userEmail && auth.email.toLowerCase() === targetItem.userEmail.toLowerCase();
    if (!auth.isAdmin && !isOwner) {
      return NextResponse.json({ error: 'Unauthorized: Only admin or the item owner can change privacy' }, { status: 403 });
    }

    db.library[index].isPrivate = isPrivate;
    writeDB(db);

    return NextResponse.json({ success: true, isPrivate });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to update privacy' }, { status: 500 });
  }
}
