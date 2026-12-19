import { NextResponse } from 'next/server';
import { addToQueue, updateQueueItem, moveToLibrary, readDB, writeDB, clearErrorsFromQueue, clearAllQueue, cleanupOldMedia, getAdmins, addFailedDownload } from '@/lib/db';
import { addLog } from '@/lib/logs';
import youtubedl from 'youtube-dl-exec';
import { join } from 'path';
import { randomBytes } from 'crypto';
import fs from 'fs';
import os from 'os';
import { spawn } from 'child_process';
import { notifyDiscord, getIp } from '@/lib/discord';
import { cookies } from 'next/headers';
import { adminAuth } from '@/lib/firebaseAdmin';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';
import { inspectInstagramCookies } from '@/lib/instagram-cookies';
import { getPublicStory, instagramStoryUrl, lookupInstagramStory, lookupPublicStoryPhoto, resolvePhotoRequest } from '@/lib/instagram-story';

const ffmpegPathGlobal = join(process.cwd(), 'node_modules', 'ffmpeg-static', 'ffmpeg' + (os.platform() === 'win32' ? '.exe' : ''));

function applyWatermarkPromise(filePath: string, id: string): Promise<void> {
  return new Promise((resolve) => {
    const db = readDB();
    if (db.settings?.enableWatermark === false) {
      return resolve();
    }

    const isVideo = filePath.endsWith('.mp4') || filePath.endsWith('.mkv') || filePath.endsWith('.webm');
    if (!isVideo) return resolve(); // Watermark is only applicable to video clips, never slow down photos

    const logoPath = join(process.cwd(), 'public', 'watermark.png');
    if (!fs.existsSync(logoPath) || !fs.existsSync(ffmpegPathGlobal)) return resolve();

    const position = db.settings?.watermarkPosition || 'bottom-right';
    const opacity = db.settings?.watermarkOpacity !== undefined ? db.settings.watermarkOpacity : 1.0;
    const size = db.settings?.watermarkSize || 120;

    let overlayCoord = 'W-w-(W*0.03):H-h-(H*0.03)'; // bottom-right
    if (position === 'bottom-left') overlayCoord = '(W*0.03):H-h-(H*0.03)';
    else if (position === 'top-right') overlayCoord = 'W-w-(W*0.03):(H*0.03)';
    else if (position === 'top-left') overlayCoord = '(W*0.03):(H*0.03)';
    else if (position === 'center') overlayCoord = '(W-w)/2:(H-h)/2';

    updateQueueItem(id, { progress: 'Applying Watermark...' });
    const ext = filePath.split('.').pop();
    const watermarkTemp = filePath.replace(`.${ext}`, `.watermark.${ext}`);

    const watermarkArgs = [
      '-i', filePath,
      '-i', logoPath,
      '-filter_complex', `[1:v]scale=-1:${size},format=rgba,colorchannelmixer=aa=${opacity}[logo];[0:v][logo]overlay=${overlayCoord}`,
      '-c:a', 'copy', '-c:v', 'libx264', '-preset', 'ultrafast',
      '-y',
      watermarkTemp
    ];

    const wmProcess = spawn(ffmpegPathGlobal, watermarkArgs, { detached: true, stdio: 'ignore' });

    wmProcess.on('error', (err) => {
      console.error('FFmpeg Spawn Error:', err);
      updateQueueItem(id, { progress: `Watermark Failed: ${err.message}` });
    });

    wmProcess.on('close', (wmCode: number) => {
      if (wmCode === 0 && fs.existsSync(watermarkTemp)) {
        try {
          fs.unlinkSync(filePath);
          fs.renameSync(watermarkTemp, filePath);
          addLog(`Watermark applied successfully for ${id}`, 'info');
        } catch (e: any) {
          addLog(`File rename error after watermark: ${e.message}`, 'error');
        }
      } else {
        addLog(`Watermark process failed or temp file missing. Code: ${wmCode}`, 'error');
      }
      resolve();
    });
  });
}

/**
 * Download an HLS (.m3u8) playlist using ffmpeg directly.
 * Handles token-protected streams by forwarding arbitrary HTTP headers.
 * Updates queue progress using ffmpeg's time= output.
 */
function downloadHlsWithFfmpeg(
  id: string,
  hlsUrl: string,
  outputPath: string,
  headers: Record<string, string>,
  ffmpegPath: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    // Guard: ffmpeg binary must exist
    if (!fs.existsSync(ffmpegPath)) {
      return reject(new Error(`ffmpeg binary not found at: ${ffmpegPath}`));
    }

    // Build the HTTP headers block ffmpeg expects: "Key: Value\r\n" per header
    const defaultHeaders: Record<string, string> = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
      ...headers,
    };
    const headersBlock = Object.entries(defaultHeaders)
      .map(([k, v]) => `${k}: ${v}`)
      .join('\r\n') + '\r\n';

    updateQueueItem(id, { progress: 'Starting HLS download...' });

    const args = [
      '-hide_banner',
      '-loglevel', 'warning',
      // Allow all protocols needed for HLS (crypto = AES-encrypted segments)
      '-allowed_extensions', 'ALL',
      '-protocol_whitelist', 'file,http,https,tcp,tls,crypto',
      // Reconnect on dropped connections (common with token-protected CDNs)
      '-reconnect', '1',
      '-reconnect_streamed', '1',
      '-reconnect_delay_max', '5',
      '-headers', headersBlock,
      '-i', hlsUrl,
      '-c', 'copy',
      '-bsf:a', 'aac_adtstoasc',
      '-movflags', '+faststart',
      '-y',
      outputPath
    ];

    addLog(`[HLS] ffmpeg args for ${id}: ${args.slice(0, 4).join(' ')} -i <url> ...`, 'info');

    const proc = spawn(ffmpegPath, args, { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    activeProcesses[id] = proc;
    proc.unref();

    // Track total duration for percent calculation
    let totalSeconds = 0;
    // Accumulate stderr to include in error messages
    let lastStderr = '';

    const parseFfmpegTime = (t: string): number => {
      const parts = t.split(':').map(Number);
      if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
      if (parts.length === 2) return parts[0] * 60 + parts[1];
      return parts[0] || 0;
    };

    proc.stderr.on('data', (data: Buffer) => {
      const text = data.toString();
      // Keep a rolling window of the last 800 chars for error reporting
      lastStderr = (lastStderr + text).slice(-800);

      // Extract total duration from ffmpeg's stream info: "Duration: HH:MM:SS.ms"
      if (!totalSeconds) {
        const durMatch = text.match(/Duration:\s*(\d+:\d+:[\d.]+)/);
        if (durMatch) totalSeconds = parseFfmpegTime(durMatch[1]);
      }

      // Parse current time position: "time=HH:MM:SS.ms"
      const timeMatch = text.match(/time=(\d+:\d+:[\d.]+)/);
      if (timeMatch) {
        const elapsed = parseFfmpegTime(timeMatch[1]);
        if (totalSeconds > 0) {
          const pct = Math.min(99, Math.round((elapsed / totalSeconds) * 100));
          updateQueueItem(id, { progress: `Downloading HLS stream ${pct}%...` });
        } else {
          updateQueueItem(id, { progress: `Downloading HLS stream (${timeMatch[1]} elapsed)...` });
        }
      }

      // Log auth errors immediately
      if (/401|403|forbidden|unauthorized/i.test(text)) {
        addLog(`[HLS] Auth error for ${id}: ${text.trim().slice(0, 200)}`, 'error');
      }
    });

    proc.stdout.on('data', () => { }); // drain stdout

    proc.on('error', (err: Error) => {
      delete activeProcesses[id];
      reject(new Error(`ffmpeg spawn error: ${err.message}`));
    });

    proc.on('close', (code: number) => {
      delete activeProcesses[id];
      if (code === 0 && fs.existsSync(outputPath)) {
        resolve();
      } else {
        const detail = lastStderr.trim().split('\n').pop()?.trim() || `exit code ${code}`;
        addLog(`[HLS] ffmpeg failed for ${id} (code ${code}): ${lastStderr.slice(-300)}`, 'error');
        reject(new Error(`ffmpeg failed (code ${code}): ${detail}`));
      }
    });
  });
}

// Map to track active download subprocesses
const activeProcesses: Record<string, ReturnType<typeof spawn>> = {};

export async function GET(request: Request) {
  cleanupOldMedia(); // Auto-delete files based on settings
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
  } catch (e) { }

  let filteredQueue = db.queue;
  if (accessKey) {
    const keyObj = db.accessKeys?.find(k => k.key === accessKey);
    // Secure it: if claimed, verify the userEmail matches
    if (!isAdmin && keyObj && keyObj.ownerEmail && keyObj.ownerEmail.toLowerCase() !== userEmail?.toLowerCase()) {
      const isAllowed = keyObj.allowedEmails?.some(e => e.toLowerCase() === userEmail?.toLowerCase());
      if (!isAllowed) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
      }
    }
    // In accessKey spaces, only active (non-completed) items belong in the queue
    filteredQueue = db.queue.filter(q => q.ownerKey === accessKey && q.status !== 'completed' && q.progress !== 'Completed');
  } else {
    // When viewing general queue:
    // If admin: show own queue items, system queue items, or non-private items
    // If regular user: strictly show only their own items
    filteredQueue = db.queue.filter(item => {
      const isOwner = userEmail && item.userEmail?.toLowerCase() === userEmail.toLowerCase();
      if (!isAdmin) {
        return !!isOwner;
      }
      if (isOwner) return true;
      if (!item.userEmail) return true;
      if (!item.ownerKey) return true;
      return false;
    });
  }

  return NextResponse.json({ queue: filteredQueue });
}

export async function DELETE(request: Request) {
  const urlObj = new URL(request.url);
  const id = urlObj.searchParams.get('id');
  const action = urlObj.searchParams.get('action');

  if (action === 'kill_all') {
    // Kill all active processes
    for (const pid in activeProcesses) {
      try {
        activeProcesses[pid].kill();
        delete activeProcesses[pid];
      } catch (e) { }
    }
    clearAllQueue();
    addLog('Admin cleared the entire queue and killed all processes.', 'warn');
    return NextResponse.json({ success: true });
  }

  if (id) {
    const db = readDB();
    const item = db.queue.find(i => i.id === id);
    updateQueueItem(id, { status: 'error', error: 'Cancelled by user', progress: 'Cancelled' });

    // Kill the process if it's running
    if (activeProcesses[id]) {
      try {
        activeProcesses[id].kill();
        delete activeProcesses[id];
        addLog(`Killed active download process for ${id}`, 'warn');
      } catch (e) { }
    }

    // 🔔 Discord: Cancelled notification
    notifyDiscord({ event: 'cancelled', title: item?.title || 'Unknown', url: item?.url || '', id, type: item?.filename?.endsWith('.mp3') ? 'audio' : 'video' }).catch(() => { });
    return NextResponse.json({ success: true });
  }

  clearErrorsFromQueue();
  return NextResponse.json({ success: true });
}

export async function PATCH(request: Request) {
  // Admin-only: rename a queue/library item title + physical file on disk
  try {
    let isAdmin = false;
    try {
      const cookieStore = await cookies();
      const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      if (session) {
        const auth = await verifySession(session);
        if (auth.authenticated && auth.isAdmin) {
          isAdmin = true;
        }
      }
    } catch (e) { }

    if (!isAdmin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
    }

    const { id, title } = await request.json();
    if (!id || typeof title !== 'string' || !title.trim()) {
      return NextResponse.json({ error: 'id and title are required' }, { status: 400 });
    }

    const newTitle = title.trim();

    // Sanitize into a safe filename (keep letters, digits, spaces, hyphens, underscores, dots)
    const safeBase = newTitle.replace(/[^a-zA-Z0-9 \-_.()]/g, '').trim() || id;

    const db = readDB();

    // Find the item in queue or library to get the current filename/extension
    const queueItem = db.queue.find(i => i.id === id);
    const libraryItem = db.library.find(i => i.id === id);
    const anyItem = queueItem || libraryItem;

    let newFilename: string | undefined;

    if (anyItem?.filename) {
      const ext = anyItem.filename.split('.').pop() || 'mp4';
      newFilename = `${safeBase}.${ext}`;

      const libraryDir = join(process.cwd(), 'data', 'library');
      const oldPath = join(libraryDir, anyItem.filename);
      const newPath = join(libraryDir, newFilename);

      // Rename the physical file if it exists
      if (fs.existsSync(oldPath) && oldPath !== newPath) {
        try {
          fs.renameSync(oldPath, newPath);
          addLog(`Admin renamed file on disk: ${anyItem.filename} → ${newFilename}`, 'info');
        } catch (fsErr: any) {
          addLog(`Failed to rename file on disk for ${id}: ${fsErr.message}`, 'error');
          // Don't abort - still update the title in DB
          newFilename = anyItem.filename; // keep old filename if rename failed
        }
      }
    }

    // Update queue entry
    if (queueItem) {
      const updates: Partial<typeof queueItem> = { title: newTitle };
      if (newFilename) updates.filename = newFilename;
      updateQueueItem(id, updates);
    }

    // Update library entry
    if (libraryItem) {
      const libIndex = db.library.findIndex(i => i.id === id);
      if (libIndex !== -1) {
        db.library[libIndex].title = newTitle;
        if (newFilename) db.library[libIndex].filename = newFilename;
        writeDB(db);
      }
    }

    addLog(`Admin renamed item ${id} to "${newTitle}"${newFilename ? ` (file: ${newFilename})` : ''}`, 'info');
    return NextResponse.json({ success: true, newFilename });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { quality = '1080', embedSubs, browserAuth, isPrivate, accessKey,
      hlsHeaders, hlsReferer, hlsUserAgent } = body;
    if (typeof body.url !== 'string' || !body.url.trim()) {
      return NextResponse.json({ error: 'URL is required' }, { status: 400 });
    }
    const download = resolvePhotoRequest(body.url.trim(), body.type);
    if (!download) {
      return NextResponse.json({ error: 'Paste a link to one Instagram Story with its numeric ID.' }, { status: 400 });
    }
    const { url, type } = download;

    const db = readDB();

    let isAdmin = false;
    let isSuperAdmin = false;
    let userEmail: string | null = null;
    try {
      const cookieStore = await cookies();
      const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
      if (session) {
        const auth = await verifySession(session);
        if (auth.authenticated) {
          isAdmin = auth.isAdmin;
          isSuperAdmin = auth.isSuperAdmin;
          userEmail = auth.email;
        }
      }
    } catch (e) { }

    if (!isSuperAdmin && db.settings?.bannedIps?.includes(getIp(request))) {
      return NextResponse.json({ error: 'Your IP has been banned.' }, { status: 403 });
    }

    let matchedKey: string | undefined = undefined;
    if (accessKey) {
      const keyObj = db.accessKeys?.find(k => k.key === accessKey);
      if (keyObj) {
        if (!isAdmin) {
          if (keyObj.isActive === false) {
            return NextResponse.json({ error: 'Access key is disabled' }, { status: 403 });
          }

          // Verify claim
          if (keyObj.ownerEmail && keyObj.ownerEmail.toLowerCase() !== userEmail?.toLowerCase()) {
            const isAllowed = keyObj.allowedEmails?.some(e => e.toLowerCase() === userEmail?.toLowerCase());
            if (!isAllowed) {
              return NextResponse.json({ error: 'Unauthorized to use this space' }, { status: 403 });
            }
          }

          if (keyObj.usedGb >= keyObj.maxGb) {
            return NextResponse.json({ error: 'Access key limit reached' }, { status: 403 });
          }
        }
        matchedKey = accessKey;
      } else if (!isAdmin && !userEmail) {
        return NextResponse.json({ error: 'Invalid access key' }, { status: 403 });
      }
    } else if (db.accessKeys && db.accessKeys.length > 0 && !isAdmin && !userEmail) {
      return NextResponse.json({ error: 'Access key is required' }, { status: 403 });
    }

    const id = randomBytes(8).toString('hex');
    const isAudio = type === 'audio';
    const isImage = type === 'image' || type === 'story-photo' || type === 'story-photo-session';
    const containerExt = isAudio ? 'mp3' : isImage ? 'jpg' : 'mp4';
    const privateDownload = !!matchedKey || isPrivate === true;

    const item = {
      id,
      url,
      title: type === 'story-photo' || type === 'story-photo-session'
        ? `${type === 'story-photo' ? 'Public Story photo' : 'Saved-session Story'} · @${new URL(url).pathname.split('/')[2]}`
        : 'Fetching metadata...',
      filename: `${id}.${containerExt}`,
      status: 'queued' as const,
      addedAt: Date.now(),
      isPrivate: privateDownload,
      ownerKey: matchedKey,
      userEmail: userEmail || undefined
    };

    addToQueue(item);

    // 🔔 Discord: Queued notification
    notifyDiscord({ event: 'queued', title: item.title, url, id, type, quality }).catch(() => { });

    // 🔔 Discord: Platform-specific notifications
    const lUrl = url.toLowerCase();
    if (lUrl.includes('youtube.com') || lUrl.includes('youtu.be')) {
      notifyDiscord({ event: 'youtube_queued', title: url, url, id, type, quality }).catch(() => { });
    } else if (lUrl.includes('instagram.com')) {
      notifyDiscord({ event: 'instagram_queued', title: url, url, id, type }).catch(() => { });
    } else if (lUrl.includes('tiktok.com')) {
      notifyDiscord({ event: 'tiktok_queued', title: url, url, id, type }).catch(() => { });
    } else if (lUrl.includes('twitter.com') || lUrl.includes('x.com')) {
      notifyDiscord({ event: 'twitter_queued', title: url, url, id, type }).catch(() => { });
    } else if (lUrl.includes('reddit.com') || lUrl.includes('redd.it')) {
      notifyDiscord({ event: 'reddit_queued', title: url, url, id, type }).catch(() => { });
    } else if (lUrl.includes('soundcloud.com')) {
      notifyDiscord({ event: 'soundcloud_queued', title: url, url, id, type }).catch(() => { });
    } else if (lUrl.includes('facebook.com') || lUrl.includes('fb.watch')) {
      notifyDiscord({ event: 'facebook_queued', title: url, url, id, type }).catch(() => { });
    } else if (lUrl.includes('tubitv.com')) {
      notifyDiscord({ event: 'tubitv_queued', title: url, url, id, type }).catch(() => { });
    } else if (url.match(/\.(jpg|jpeg|png|webp|gif|avif)(\?.*)?$/i)) {
      notifyDiscord({ event: 'direct_image_queued', title: url, url, id, type }).catch(() => { });
    }

    // Kick off background download
    startDownload(id, url, type, quality, embedSubs, browserAuth, matchedKey, isAdmin ? null : db.settings?.maxFileSizeMB, privateDownload, hlsHeaders, hlsReferer, hlsUserAgent, userEmail).catch(err => {
      console.error('Background download failed:', err);
      if (readDB().queue.some(item => item.id === id && (item.status === 'queued' || item.status === 'downloading'))) {
        const error = 'The download worker stopped before completing this file.';
        updateQueueItem(id, { status: 'error', error });
        addFailedDownload({ id, url, title: item.title, error, type, quality, isPrivate: privateDownload, ownerKey: matchedKey, userEmail: userEmail || undefined });
      }
    });

    return NextResponse.json({ success: true, id });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

// Helper: download a direct image URL to the library folder and move to library
async function downloadImageUrl(id: string, imageUrl: string, userAgent: string = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', requireImage = false) {
  const { updateQueueItem, moveToLibrary } = require('@/lib/db');
  const fs = require('fs');
  const { join } = require('path');

  updateQueueItem(id, { progress: 'Downloading image...' });

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000); // 30 seconds timeout

    const response = await fetch(imageUrl, {
      headers: { 'User-Agent': userAgent },
      credentials: 'omit',
      signal: controller.signal
    });

    clearTimeout(timeout);

    if (!response.ok) {
      throw new Error(`Failed to fetch image: ${response.status} ${response.statusText}`);
    }

    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (requireImage && !/^image\/(jpeg|png|webp|avif|gif)\b/.test(contentType)) {
      throw new Error('Instagram did not return an image.');
    }
    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const head = buffer.subarray(0, 64).toString('utf8').trimStart().toLowerCase();
    if (contentType.includes('text/html') || head.startsWith('<!doctype') || head.startsWith('<html')) {
      throw new Error('Source returned a web page instead of an image (it may require login)');
    }
    // Facebook can serve a JPEG from a URL ending in .png.
    const mimeExt = contentType.match(/^image\/(jpeg|png|webp|avif|gif)\b/)?.[1];
    const urlExt = new URL(imageUrl).pathname.match(/\.(jpe?g|png|webp|avif|gif|bmp|heic|heif)$/i)?.[1];
    const ext = contentType.startsWith('video/mp4') ? 'mp4' : contentType.startsWith('video/webm') ? 'webm' : mimeExt === 'jpeg' ? 'jpg' : mimeExt || urlExt || 'jpg';
    const finalPath = join(process.cwd(), 'data', 'library', `${id}.${ext}`);
    fs.mkdirSync(join(process.cwd(), 'data', 'library'), { recursive: true });
    fs.writeFileSync(finalPath, buffer);

    await applyWatermarkPromise(finalPath, id);

    updateQueueItem(id, { filename: `${id}.${ext}`, status: 'completed', progress: 'Completed' });
    moveToLibrary(id);
    return true;
  } catch (err: any) {
    console.error(`Failed to download image ${imageUrl}:`, err);
    updateQueueItem(id, { status: 'error', error: `Failed to download image: ${err.message}` });
    return false;
  }
}

async function startDownload(
  id: string,
  url: string,
  type: string,
  quality: string,
  embedSubs: boolean,
  browserAuth?: string,
  matchedKey?: string,
  maxFileSizeMB?: number | null,
  isPrivate: boolean = false,
  hlsHeaders?: Record<string, string>,
  hlsReferer?: string,
  hlsUserAgent?: string,
  userEmail?: string | null
) {
  let isAudio = type === 'audio';
  let isImage = type === 'image' || type === 'story-photo' || type === 'story-photo-session';
  let containerExt = isAudio ? 'mp3' : isImage ? 'jpg' : 'mp4';
  const outputPath = join(process.cwd(), 'data', 'library', `${id}.%(ext)s`);
  const os = require('os');
  const platform = os.platform();
  const arch = os.arch();
  const ffmpegPath = join(process.cwd(), 'node_modules', 'ffmpeg-static', 'ffmpeg' + (platform === 'win32' ? '.exe' : ''));

  updateQueueItem(id, { status: 'downloading', progress: 'Fetching metadata...' });
  // 🔔 Discord: Started notification
  notifyDiscord({ event: 'started', title: 'Fetching metadata...', url, id, type }).catch(() => { });

  // 🔔 Discord: browser auth used
  if (browserAuth && browserAuth !== 'none') {
    notifyDiscord({ event: 'browser_auth_used', title: `Auth via ${browserAuth} browser`, url, id, browserName: browserAuth }).catch(() => { });
  }

  const failItem = (errMsg: string, title?: string) => {
    updateQueueItem(id, { status: 'error', progress: 'Failed', error: errMsg });
    addFailedDownload({
      id,
      url,
      title: title || 'Failed Media',
      error: errMsg,
      type,
      quality,
      isPrivate: !!isPrivate,
      ownerKey: matchedKey,
      userEmail: userEmail || undefined
    });
  };

  // Keep public photo jobs independent of session files, Python and yt-dlp.
  if (type === 'story-photo') {
    const link = instagramStoryUrl(new URL(url));
    if (!link) {
      failItem('Paste a link to one Instagram Story with its numeric ID.', 'Public Story photo');
      return;
    }
    const [, , username, storyId] = new URL(link).pathname.split('/');
    const title = `Public Story photo · @${username} · ${storyId}`;
    updateQueueItem(id, { title, progress: 'Checking public Instagram Story...' });
    const story = await getPublicStory(link);
    let photo = 'error' in story || story.video ? undefined : story.thumbnail;
    if (!photo) {
      updateQueueItem(id, { progress: 'Looking for the matching public Story photo...' });
      try {
        photo = await lookupPublicStoryPhoto(link);
      } catch {
        failItem('The public Story photo lookup is unavailable. Try again later.', title);
        return;
      }
    }
    if (!photo) {
      failItem('No public photo matched this Story ID. It may be a video, private or expired.', title);
      return;
    }
    updateQueueItem(id, { thumbnail: photo });
    if (!(await downloadImageUrl(id, photo, undefined, true))) {
      failItem('The matching Story photo could not be downloaded. Try again later.', title);
    }
    return;
  }

  // --- HLS Stream Special Handling ---
  // Intercept .m3u8 URLs before yt-dlp so we can forward auth tokens via ffmpeg -headers
  const isHlsUrl = /\.m3u8(\?|$|#)/i.test(url) || url.includes('/hls/') || url.includes('/playlist.m3u8');
  if (isHlsUrl && !isAudio) {
    updateQueueItem(id, { status: 'downloading', progress: 'Preparing HLS download...' });

    // Auto-extract auth tokens from URL query params (token=, auth=, Authorization=, etc.)
    const collectedHeaders: Record<string, string> = {};
    try {
      const urlObj = new URL(url);
      const tokenParam = urlObj.searchParams.get('token') || urlObj.searchParams.get('auth') || urlObj.searchParams.get('Authorization');
      if (tokenParam) collectedHeaders['Authorization'] = tokenParam.startsWith('Bearer ') ? tokenParam : `Bearer ${tokenParam}`;
      const refererParam = urlObj.searchParams.get('referer') || urlObj.searchParams.get('Referer');
      if (refererParam) collectedHeaders['Referer'] = refererParam;
    } catch (_) { }

    // Merge caller-supplied headers (highest priority)
    if (hlsHeaders) Object.assign(collectedHeaders, hlsHeaders);
    if (hlsReferer) collectedHeaders['Referer'] = hlsReferer;
    if (hlsUserAgent) collectedHeaders['User-Agent'] = hlsUserAgent;

    const finalPath = join(process.cwd(), 'data', 'library', `${id}.mp4`);
    fs.mkdirSync(join(process.cwd(), 'data', 'library'), { recursive: true });

    try {
      await downloadHlsWithFfmpeg(id, url, finalPath, collectedHeaders, ffmpegPath);
      await applyWatermarkPromise(finalPath, id);
      updateQueueItem(id, {
        title: 'HLS Stream Download',
        filename: `${id}.mp4`,
        status: 'completed',
        progress: 'Completed'
      });
      moveToLibrary(id);
      notifyDiscord({ event: 'completed', title: 'HLS Stream Download', url, id, type: 'video' }).catch(() => { });
    } catch (hlsErr: any) {
      addLog(`[HLS] ffmpeg attempt failed for ${id}: ${hlsErr.message}`, 'error');
      updateQueueItem(id, { progress: 'ffmpeg failed, trying yt-dlp fallback...' });

      // Fallback: yt-dlp with --no-check-formats so it treats raw m3u8 as a direct HLS stream
      // (--hls-prefer-native and --hls-use-mpegts trigger the [generic] extractor for plain .m3u8 URLs)
      const ytDlpPath = require('youtube-dl-exec/src/constants').YOUTUBE_DL_PATH;
      const hlsFallbackArgs = [
        url,
        '-o', join(process.cwd(), 'data', 'library', `${id}.%(ext)s`),
        '--no-warnings', '--no-check-certificates',
        '--ffmpeg-location', ffmpegPath,
        '--no-check-formats',          // skip format probing - lets yt-dlp download raw m3u8 directly
        '--merge-output-format', 'mp4',
        '--concurrent-fragments', '4',
        '--add-header', `User-Agent:${collectedHeaders['User-Agent'] || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}`,
      ];
      if (collectedHeaders['Referer']) hlsFallbackArgs.push('--add-header', `Referer:${collectedHeaders['Referer']}`);
      if (collectedHeaders['Authorization']) hlsFallbackArgs.push('--add-header', `Authorization:${collectedHeaders['Authorization']}`);
      // Pass cookies only if the file exists for known platforms
      const genCookiesPath = join(process.cwd(), 'data', 'youtube_cookies.txt');
      if (fs.existsSync(genCookiesPath)) hlsFallbackArgs.push('--cookies', genCookiesPath);

      const { spawn: spawnFallback } = require('child_process');
      const hlsFallbackProc = spawnFallback(ytDlpPath, hlsFallbackArgs, { detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
      activeProcesses[id] = hlsFallbackProc;
      hlsFallbackProc.unref();

      let ytdlpStderr = '';
      hlsFallbackProc.stderr?.on('data', (d: Buffer) => {
        const t = d.toString();
        ytdlpStderr = (ytdlpStderr + t).slice(-600);
        // HLS segment progress from yt-dlp stderr
        const fragMatch = t.match(/fragment\s+(\d+)\s+of\s+(\d+)/i);
        if (fragMatch) {
          const pct = Math.round((+fragMatch[1] / +fragMatch[2]) * 100);
          updateQueueItem(id, { progress: `Downloading HLS segment ${fragMatch[1]}/${fragMatch[2]} (${pct}%)...` });
        }
      });

      hlsFallbackProc.stdout.on('data', (d: Buffer) => {
        const t = d.toString();
        const m = t.match(/\[download\]\s+([\d\.]+%) /);
        if (m) updateQueueItem(id, { progress: `Downloading ${m[1]}...` });
        const fragM = t.match(/\[download\].*fragment\s+(\d+)\s+of\s+(\d+)/i);
        if (fragM) {
          const pct = Math.round((+fragM[1] / +fragM[2]) * 100);
          updateQueueItem(id, { progress: `Downloading HLS segment ${fragM[1]}/${fragM[2]} (${pct}%)...` });
        }
      });

      hlsFallbackProc.on('close', (code: number) => {
        delete activeProcesses[id];
        const fp = join(process.cwd(), 'data', 'library', `${id}.mp4`);
        const fpTs = join(process.cwd(), 'data', 'library', `${id}.ts`);
        const outputExists = fs.existsSync(fp) || fs.existsSync(fpTs);
        if (code === 0 || outputExists) {
          const resolvedPath = fs.existsSync(fp) ? fp : fpTs;
          applyWatermarkPromise(resolvedPath, id).then(() => { moveToLibrary(id); });
          updateQueueItem(id, { title: 'HLS Stream Download', filename: `${id}.mp4`, status: 'completed', progress: 'Completed' });
        } else {
          const lastLine = ytdlpStderr.trim().split('\n').pop()?.trim() || '';
          const errMsg = lastLine
            ? `HLS download failed: ${lastLine.slice(0, 200)}`
            : `HLS download failed (ffmpeg code 1 + yt-dlp code ${code}). Check if the stream URL is still valid or requires additional headers.`;
          addLog(`[HLS] yt-dlp fallback failed for ${id} (code ${code}): ${ytdlpStderr.slice(-300)}`, 'error');
          failItem(errMsg);
        }
      });
    }
    return;
  }

  // --- Direct Image URL Special Handling ---
  if (url.match(/\.(jpg|jpeg|png|webp|gif|avif)(\?.*)?$/i) || url.includes('preview.redd.it') || url.includes('i.redd.it')) {
    updateQueueItem(id, { progress: 'Downloading image directly...' });
    try {
      await downloadImageUrl(id, url);
      updateQueueItem(id, {
        title: 'Direct Image Download',
        thumbnail: url,
        status: 'completed',
        progress: 'Completed'
      });
      return; // Stop execution, handled natively
    } catch (e: any) {
      failItem('Failed to download direct image.');
      return;
    }
  }

  const mediaUrl = new URL(url);
  const isInstagram = /^(?:[a-z0-9-]+\.)*instagram\.com$/i.test(mediaUrl.hostname);
  const isInstagramStory = isInstagram && mediaUrl.pathname.startsWith('/stories/');
  const storyLink = instagramStoryUrl(mediaUrl);
  let publicStoryVideo: string | undefined;
  let publicStoryError: string | undefined;
  if (storyLink) {
    updateQueueItem(id, { progress: 'Checking public Instagram Story...' });
    const story = await getPublicStory(storyLink);
    if ('error' in story) {
      publicStoryError = story.error;
    } else {
      updateQueueItem(id, { title: story.title, thumbnail: story.thumbnail });
      if (isImage && story.thumbnail) {
        if (!(await downloadImageUrl(id, story.thumbnail, undefined, true))) {
          failItem('The public Story image could not be downloaded.', story.title);
        }
        return;
      }
      if (!isImage) publicStoryVideo = story.video;
      publicStoryError = isImage ? 'No public Story image was found.' : 'No public video was found. Try downloading the Story as an image.';
    }
  }
  const isTikTok = url.includes('tiktok.com');
  const isYouTube = url.includes('youtube.com') || url.includes('youtu.be');
  const isTubiTV = url.includes('tubitv.com');
  // Instagram no longer supports --username/--password; use a cookies.txt file instead
  const igCookiesPath = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'instagram_cookies.txt');
  const instagramCookiesExist = !publicStoryVideo && fs.existsSync(igCookiesPath);
  let storyCookieIssue: string | undefined;
  let storyCookies: string | undefined;
  if (isInstagramStory && instagramCookiesExist) {
    try {
      const inspected = inspectInstagramCookies(fs.readFileSync(igCookiesPath, 'utf8'));
      storyCookieIssue = inspected.error;
      storyCookies = inspected.content;
    } catch {
      storyCookieIssue = 'The server could not read the Instagram cookie file.';
    }
  }
  const hasCookies = instagramCookiesExist && !storyCookieIssue;
  const ytCookiesPath = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'youtube_cookies.txt');
  const hasYtCookies = require('fs').existsSync(ytCookiesPath);
  const tubiCookiesPath = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'tubitv_cookies.txt');
  const hasTubiCookies = require('fs').existsSync(tubiCookiesPath);
  const ttCookiesPath = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'tiktok_cookies.txt');
  const hasTtCookies = require('fs').existsSync(ttCookiesPath);

  const storyAccessError = hasCookies || (browserAuth && browserAuth !== 'none')
    ? 'Instagram could not provide this Story. Check that the link still opens for the saved account.'
    : 'Instagram did not return public Story media for this link.';

  const explainStoryError = (details: string) => {
    if (/HTTP Error 429|too many requests|rate.limit/i.test(details)) {
      return 'Instagram is limiting requests from the download server. Wait before retrying.';
    }
    if (/HTTP Error 404|story (?:has )?expired|story not found/i.test(details)) {
      return 'Instagram could not find this story. It may have expired or been removed.';
    }
    if (/no video formats|there is no video|does not contain (?:a )?video/i.test(details)) {
      return 'Instagram returned no video. Try downloading this Story as an image.';
    }
    if (/login_required|login required|log in to/i.test(details)) {
      return 'Instagram requested sign-in. Refresh the Instagram session in Cookie Manager.';
    }
    if (/this content is unreachable|--cookies-from-browser/i.test(details)) {
      return 'Instagram did not return a playable video. For a photo, choose Download public Story photo.';
    }
    if (/private|not available/i.test(details)) {
      return storyAccessError;
    }
    return undefined;
  };

  if (isInstagramStory && !publicStoryVideo && !hasCookies && (!browserAuth || browserAuth === 'none' || isImage)) {
    failItem(publicStoryError || storyCookieIssue || storyAccessError, 'Instagram Story');
    return;
  }

  if (isInstagramStory && isImage) {
    if (!storyLink || type !== 'story-photo-session') {
      failItem('Paste a link to one Instagram Story with its numeric Story ID.', 'Instagram Story');
      return;
    }
    const result = await lookupInstagramStory(storyLink, igCookiesPath);
    if ('error' in result) {
      failItem(result.error, 'Instagram Story');
      return;
    }
    updateQueueItem(id, { title: result.title, thumbnail: result.thumbnail, progress: 'Downloading Instagram Story image...' });
    if (!(await downloadImageUrl(id, result.thumbnail, undefined, true))) {
      failItem('Instagram returned a Story image, but the image could not be downloaded.', 'Instagram Story');
    }
    return;
  }

  // --- TikTok photo post / carousel special handling ---
  if (isTikTok) {
    try {
      const { getTikTokMedia } = await import('@/lib/tiktok');
      const ttData = await getTikTokMedia(url);

      if (ttData.success && (ttData.isPhoto || isImage || type === 'image' || ttData.images.length > 0)) {
        if (ttData.images && ttData.images.length > 0) {
          updateQueueItem(id, { progress: 'Downloading TikTok photos...' });
          const postTitle = ttData.title || 'TikTok Photos';
          const totalPhotos = ttData.images.length;

          updateQueueItem(id, {
            title: totalPhotos > 1 ? `${postTitle} (1/${totalPhotos})` : postTitle,
            thumbnail: ttData.thumbnail || ttData.images[0]
          });

          for (let i = 0; i < totalPhotos; i++) {
            const imgUrl = ttData.images[i];
            if (i === 0) {
              await downloadImageUrl(id, imgUrl);
            } else {
              const extraId = randomBytes(8).toString('hex');
              const urlObj2 = new URL(imgUrl);
              const extMatch = urlObj2.pathname.match(/\.([^.]+)$/);
              const ext = extMatch ? extMatch[1] : 'jpg';
              addToQueue({
                id: extraId,
                url,
                title: `${postTitle} (${i + 1}/${totalPhotos})`,
                filename: `${extraId}.${ext}`,
                status: 'downloading',
                addedAt: Date.now(),
                isPrivate: !!isPrivate,
                ownerKey: matchedKey,
                userEmail: userEmail || undefined,
                progress: `Downloading photo ${i + 1}/${totalPhotos}...`,
              });
              await downloadImageUrl(extraId, imgUrl);
            }
          }
          return; // Stop execution, all TikTok photos downloaded!
        }
      }
    } catch (ttErr) {
      console.warn('TikTok special photo handling failed, trying yt-dlp...', ttErr);
    }
  }

  // --- Instagram image post special handling ---
  if (isInstagram && !isInstagramStory && !isAudio) {
    let fallbackToImageScraper = false;
    // yt-dlp can report only the first item of a mixed or photo carousel.
    // Probe posts independently of its video detection.
    let postMedia: { images?: string[]; title?: string; is_video?: boolean } | undefined;
    const postCode = mediaUrl.pathname.match(/^\/p\/([A-Za-z0-9_-]+)\/?$/)?.[1];
    if (postCode) {
      try {
        const { execFile } = await import('node:child_process');
        const { promisify } = await import('node:util');
        const args = [join(process.cwd(), 'instaloader_helper.py'), postCode];
        if (hasCookies) args.push(igCookiesPath);
        const { stdout } = await promisify(execFile)(process.platform === 'win32' ? 'python' : 'python3', args, { timeout: 90000, maxBuffer: 4 * 1024 * 1024 });
        const result = JSON.parse(stdout);
        if (result.success && Array.isArray(result.images)) postMedia = result;
      } catch (error) {
        console.warn('Instagram post probe failed', error);
      }
    }

    try {
      const metaOptions: any = { dumpJson: true, noWarnings: true, noCheckCertificates: true };
      if (hasCookies) metaOptions.cookies = igCookiesPath;
      else if (browserAuth && browserAuth !== 'none') metaOptions.cookiesFromBrowser = browserAuth;

      const info = await youtubedl(url, metaOptions) as any;

      const realTitle = info.title || info.description || info.fulltitle || 'Instagram Post';
      const realThumbnail = info.thumbnail || (info.thumbnails?.length > 0 ? info.thumbnails[0].url : undefined);
      updateQueueItem(id, {
        title: realTitle.length > 100 ? realTitle.substring(0, 100) + '...' : realTitle,
        thumbnail: realThumbnail,
        duration: String(info.duration || '')
      });

      const hasVideo = info.formats?.some((f: any) => f.vcodec && f.vcodec !== 'none' && f.vcodec !== 'mhtml');
      if (!hasVideo || isImage || type === 'image') {
        isImage = true;
        fallbackToImageScraper = true; // Use instaloader for high-res images/carousels
      }
    } catch (e: any) {
      const errMsg: string = e?.message || e?.stderr || String(e);
      // If it explicitly failed because no video, OR the user explicitly requested an image, always use our scraper
      if (errMsg.toLowerCase().includes('no video') || errMsg.toLowerCase().includes('no video in this post') || isImage || type === 'image') {
        isImage = true;
        fallbackToImageScraper = true;
      } else {
        console.warn(`Failed to fetch Instagram metadata for ${id}: ${errMsg}`);
      }
    }

    if (postMedia?.images && postMedia.images.length > 1) {
      isImage = true;
      fallbackToImageScraper = true;
    }
    if (fallbackToImageScraper) {
      updateQueueItem(id, { progress: 'Fetching Instagram images...' });
      let allImageUrls: string[] = postMedia?.images || [];

      // 1. Try Instaloader helper first - handles all carousel images + private posts with cookies
      let helperError: string | null = null;
      let helperTitle: string | null = postMedia?.title || null;
      if (allImageUrls.length === 0) try {
        const { promisify } = require('util');
        const execAsync = promisify(require('child_process').exec);
        const urlObj = new URL(url);
        const pathParts = urlObj.pathname.split('/').filter(Boolean);
        const shortcodeIndex = pathParts.indexOf('p') > -1 ? pathParts.indexOf('p') + 1 : pathParts.indexOf('reel') > -1 ? pathParts.indexOf('reel') + 1 : 0;
        const shortcode = pathParts[shortcodeIndex];

        if (shortcode) {
          const helperPath = join(/*turbopackIgnore: true*/ process.cwd(), 'instaloader_helper.py');
          const pyBin = process.platform === 'win32' ? 'python' : 'python3';
          const cmd = hasCookies ? `"${pyBin}" "${helperPath}" "${shortcode}" "${igCookiesPath}"` : `"${pyBin}" "${helperPath}" "${shortcode}"`;
          try {
            const { stdout } = await execAsync(cmd);
            if (stdout && stdout.trim()) {
              const result = JSON.parse(stdout.trim());
              if (result.success && result.images && result.images.length > 0) {
                allImageUrls = result.images;
                if (result.title) helperTitle = result.title;
              } else if (result.error) {
                helperError = result.error;
              }
            }
          } catch (execErr: any) {
            if (execErr.stdout && execErr.stdout.trim()) {
              try {
                const res = JSON.parse(execErr.stdout.trim());
                if (res.error) helperError = res.error;
              } catch (_) { }
            }
            console.error("Instaloader helper failed:", execErr.message || execErr);
          }
        }
      } catch (e) {
        console.error("Instaloader helper execution setup failed:", e);
      }

      // 2. Embed page fallback (handles full carousels & single images without auth)
      if (allImageUrls.length === 0) {
        try {
          const urlObj = new URL(url);
          const embedUrl = `https://www.instagram.com${urlObj.pathname.replace(/\/$/, '')}/embed/`;
          const response = await fetch(embedUrl, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36' }
          });
          const pageHtml = await response.text();
          const unescaped = pageHtml
            .replaceAll('\\\\"', '"')
            .replaceAll('\\"', '"')
            .replaceAll('\\\\/', '/')
            .replaceAll('\\/', '/');

          // Check for edge_sidecar_to_children (multi-image/video carousels)
          const sidecarPos = unescaped.indexOf('edge_sidecar_to_children');
          if (sidecarPos !== -1) {
            const sidecarChunk = unescaped.substring(sidecarPos, sidecarPos + 50000);
            const nodeSections = sidecarChunk.split(/"node"\s*:/).slice(1);
            for (const section of nodeSections) {
              const vidMatch = section.match(/"video_url"\s*:\s*"([^"]+)"/);
              const imgMatch = section.match(/"display_url"\s*:\s*"([^"]+)"/);
              if (vidMatch) {
                allImageUrls.push(vidMatch[1].replace(/\\u0026/g, '&').replace(/&amp;/g, '&'));
              } else if (imgMatch) {
                allImageUrls.push(imgMatch[1].replace(/\\u0026/g, '&').replace(/&amp;/g, '&'));
              }
            }
          }

          // Single post fallback if not a sidecar
          if (allImageUrls.length === 0) {
            const singleImgMatch = unescaped.match(/"display_url"\s*:\s*"([^"]+)"/);
            if (singleImgMatch) {
              allImageUrls.push(singleImgMatch[1].replace(/\\u0026/g, '&').replace(/&amp;/g, '&'));
            } else {
              const embedImgMatch = pageHtml.match(/class="EmbeddedMediaImage"[^>]+src="([^"]+)"/i) || pageHtml.match(/EmbeddedMediaImage[^>]+src="([^"]+)"/i);
              if (embedImgMatch) {
                allImageUrls.push(embedImgMatch[1].replace(/&amp;/g, '&'));
              }
            }
          }
        } catch (e) {
          console.error("Instagram embed fallback failed:", e);
        }
      }

      // 3. yt-dlp thumbnail fallback for single posts
      if (allImageUrls.length === 0) {
        try {
          const { promisify } = require('util');
          const execAsync = promisify(require('child_process').exec);
          const ytDlpBin = require('youtube-dl-exec/src/constants').YOUTUBE_DL_PATH;
          let cmd = `"${ytDlpBin}" --print thumbnail --skip-download --no-warnings`;
          if (hasCookies) cmd += ` --cookies "${igCookiesPath}"`;
          else if (browserAuth && browserAuth !== 'none') cmd += ` --cookies-from-browser ${browserAuth}`;
          cmd += ` "${url}"`;
          const { stdout } = await execAsync(cmd);
          if (stdout && stdout.trim()) {
            const urls = stdout.trim().split('\n').map((l: string) => l.trim()).filter((l: string) => l.startsWith('http'));
            if (urls.length > 0) allImageUrls = urls;
          }
        } catch (e) {
          console.error("yt-dlp thumbnail fallback failed:", e);
        }
      }

      if (allImageUrls.length === 0) {
        const failureReason = helperError || (hasCookies
          ? 'Could not fetch Instagram post media. The cookies provided may be expired or lack permissions to view this content.'
          : 'Could not fetch Instagram image. The post might be a private carousel or require login. Please upload your instagram_cookies.txt in the Admin / Settings panel under Cookie Manager.');
        failItem(failureReason);
        return;
      }

      // Download all images - first image uses the original queue ID, extras get new IDs
      const postTitle = helperTitle || `Instagram Post`;
      updateQueueItem(id, { title: allImageUrls.length > 1 ? `${postTitle} (1/${allImageUrls.length})` : postTitle });

      for (let i = 0; i < allImageUrls.length; i++) {
        const imgUrl = allImageUrls[i];
        if (i === 0) {
          // Reuse the original queue entry for the first image
          await downloadImageUrl(id, imgUrl);
        } else {
          // Create a new queue entry for each additional image
          const extraId = randomBytes(8).toString('hex');
          const urlObj2 = new URL(imgUrl);
          const extMatch = urlObj2.pathname.match(/\.([^.]+)$/);
          const ext = extMatch ? extMatch[1] : 'jpg';
          addToQueue({
            id: extraId,
            url,
            title: `${postTitle} (${i + 1}/${allImageUrls.length})`,
            filename: `${extraId}.${ext}`,
            status: 'downloading',
            addedAt: Date.now(),
            isPrivate: !!isPrivate,
            ownerKey: matchedKey,
            userEmail: userEmail || undefined,
            progress: `Downloading image ${i + 1}/${allImageUrls.length}...`,
          });
          await downloadImageUrl(extraId, imgUrl);
        }
      }

      return; // Stop execution; all images handled
    }
  } else if (!isInstagramStory) {
    // Story downloads obtain metadata with the job's session below.
    try {
      const metaOptions: any = {
        dumpJson: true,
        noWarnings: true,
        ignoreErrors: true,
        noCheckCertificates: true,
        jsRuntimes: `node:${process.execPath}`
      };
      let ytCookiesOpt = join(process.cwd(), 'data', 'youtube_cookies.txt');

      if (browserAuth && browserAuth !== 'none') {
        metaOptions.cookiesFromBrowser = browserAuth;
      }
      let info: any;
      try {
        info = await youtubedl(url, metaOptions) as any;
      } catch (e: any) {
        if (isYouTube && hasYtCookies) {
          metaOptions.cookies = ytCookiesOpt;
          info = await youtubedl(url, metaOptions) as any;
        } else {
          throw e;
        }
      }

      if (isYouTube && (!info.formats || info.formats.length === 0) && !metaOptions.cookies && hasYtCookies) {
        metaOptions.cookies = ytCookiesOpt;
        info = await youtubedl(url, metaOptions) as any;
      }

      if (!isAudio && !isImage && info.formats) {
        const hasVideo = info.formats.some((f: any) => f.vcodec && f.vcodec !== 'none' && f.vcodec !== 'mhtml');
        if (!hasVideo) isImage = true;
      }

      const realTitle = info.title || info.description || info.fulltitle || 'Unknown Video';
      const realThumbnail = info.thumbnail || (info.thumbnails?.length > 0 ? info.thumbnails[0].url : undefined);
      updateQueueItem(id, {
        title: realTitle.length > 100 ? realTitle.substring(0, 100) + '...' : realTitle,
        thumbnail: realThumbnail,
        duration: String(info.duration || '')
      });

      // AUTO-DETECT AUDIO-ONLY STREAMS (e.g. SoundCloud, podcasts)
      if (!isAudio && !isImage && info.formats) {
        // If NO format has a video codec, it's strictly audio
        const hasVideo = info.formats.some((f: any) => f.vcodec !== 'none' && f.video_ext !== 'none');
        if (!hasVideo) {
          isAudio = true;
          containerExt = 'mp3';
          updateQueueItem(id, { filename: `${id}.mp3` });
          console.log(`Auto-detected audio-only stream for ${id}, switching to MP3`);
        }
      }
    } catch (e: any) {
      const errMsg: string = e?.message || e?.stderr || String(e);

      if ((url.includes('twitter.com') || url.includes('x.com')) && (errMsg.toLowerCase().includes('no video') || type === 'image')) {
        updateQueueItem(id, { progress: 'Fetching Twitter image...' });
        try {
          const urlObj = new URL(url);
          const pathParts = urlObj.pathname.split('/');
          const statusIndex = pathParts.indexOf('status');
          if (statusIndex !== -1 && pathParts.length > statusIndex + 1) {
            const tweetId = pathParts[statusIndex + 1].split('?')[0];
            const res = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&token=1`);
            if (res.ok) {
              const data = await res.json();
              if (data && data.photos && data.photos.length > 0) {
                const imageUrl = data.photos[0].url;
                await downloadImageUrl(id, imageUrl);
                updateQueueItem(id, {
                  title: data.text ? data.text.substring(0, 100) + '...' : 'Twitter Image',
                  thumbnail: imageUrl
                });
                return; // Stop execution, image downloaded successfully
              }
            }
          }
        } catch (err) {
          console.error("Twitter image fallback failed:", err);
        }
        failItem('Could not fetch image from this Tweet.');
        return;
      }

      if (url.includes('reddit.com') && (errMsg.toLowerCase().includes('no video') || errMsg.includes('429') || type === 'image')) {
        updateQueueItem(id, { progress: 'Fetching Reddit image...' });
        try {
          const redirectRes = await fetch(url, { method: 'HEAD' });
          const finalUrlObj = new URL(redirectRes.url);
          const embedUrl = 'https://embed.reddit.com' + finalUrlObj.pathname;
          const res = await fetch(embedUrl);
          if (res.ok) {
            const html = await res.text();
            const match = html.match(/https:\/\/(preview|i)\.redd\.it\/[a-zA-Z0-9_-]+\.(?:jpg|png|webp|gif)(?:\?[^"'\s\\]+)?/);
            if (match) {
              const imageUrl = match[0].replace(/&amp;/g, '&');
              await downloadImageUrl(id, imageUrl);
              updateQueueItem(id, {
                title: 'Reddit Image',
                thumbnail: imageUrl
              });
              return;
            }
          }
        } catch (err) {
          console.error("Reddit image fallback failed:", err);
        }
        failItem('Could not fetch image from this Reddit post.');
        return;
      }

      if (url.includes('tiktok.com')) {
        updateQueueItem(id, { progress: 'Extracting TikTok photos/media...' });
        try {
          const { getTikTokMedia } = await import('@/lib/tiktok');
          const ttData = await getTikTokMedia(url);
          if (ttData.success) {
            if (ttData.images && ttData.images.length > 0) {
              const postTitle = ttData.title || 'TikTok Photos';
              const totalPhotos = ttData.images.length;
              updateQueueItem(id, {
                title: totalPhotos > 1 ? `${postTitle} (1/${totalPhotos})` : postTitle,
                thumbnail: ttData.thumbnail || ttData.images[0]
              });
              for (let i = 0; i < totalPhotos; i++) {
                const imgUrl = ttData.images[i];
                if (i === 0) {
                  await downloadImageUrl(id, imgUrl);
                } else {
                  const extraId = randomBytes(8).toString('hex');
                  const urlObj2 = new URL(imgUrl);
                  const extMatch = urlObj2.pathname.match(/\.([^.]+)$/);
                  const ext = extMatch ? extMatch[1] : 'jpg';
                  addToQueue({
                    id: extraId,
                    url,
                    title: `${postTitle} (${i + 1}/${totalPhotos})`,
                    filename: `${extraId}.${ext}`,
                    status: 'downloading',
                    addedAt: Date.now(),
                    isPrivate: !!isPrivate,
                    ownerKey: matchedKey,
                    userEmail: userEmail || undefined,
                    progress: `Downloading photo ${i + 1}/${totalPhotos}...`,
                  });
                  await downloadImageUrl(extraId, imgUrl);
                }
              }
              return;
            } else if (ttData.videoUrl && !isAudio) {
              const fs = require('fs');
              const finalPath = join(process.cwd(), 'data', 'library', `${id}.mp4`);
              const vRes = await fetch(ttData.videoUrl, {
                headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
              });
              if (vRes.ok) {
                const buffer = Buffer.from(await vRes.arrayBuffer());
                fs.mkdirSync(join(process.cwd(), 'data', 'library'), { recursive: true });
                fs.writeFileSync(finalPath, buffer);
                await applyWatermarkPromise(finalPath, id);
                updateQueueItem(id, { filename: `${id}.mp4`, title: ttData.title, thumbnail: ttData.thumbnail, status: 'completed', progress: 'Completed' });
                moveToLibrary(id);
                return;
              }
            }
          }
        } catch (err) {
          console.error('TikTok fallback error:', err);
        }
      }

      if (url.includes('boyfriendtv.com')) {
        updateQueueItem(id, { progress: 'Fetching BoyFriendTV media...' });
        try {
          const { getBoyFriendTVMedia } = await import('@/lib/boyfriendtv');
          const bfData = await getBoyFriendTVMedia(url);

          if (bfData.success && bfData.videoUrl) {
            updateQueueItem(id, { progress: 'Downloading BoyFriendTV video...' });

            // Try downloading with yt-dlp first using the extracted HLS stream URL
            const { default: ytdlExec } = await import('youtube-dl-exec');
            const fs = require('fs');
            const finalPath = join(process.cwd(), 'data', 'library', `${id}.mp4`);

            await (ytdlExec as any)(bfData.videoUrl, {
              o: finalPath,
              noWarnings: true,
              noCheckCertificates: true,
              ffmpegLocation: ffmpegPath,
            });

            if (fs.existsSync(finalPath)) {
              await applyWatermarkPromise(finalPath, id);
              updateQueueItem(id, { filename: `${id}.mp4`, title: bfData.title, thumbnail: bfData.thumbnail, status: 'completed', progress: 'Completed' });
              moveToLibrary(id);
              return;
            }
          }
        } catch (err) {
          console.error('BoyFriendTV fallback error:', err);
        }
      }

      if ((url.includes('facebook.com') || url.includes('fb.watch'))) {
        updateQueueItem(id, { progress: 'Fetching Facebook media...' });
        try {
          const { getFacebookMedia } = await import('@/lib/facebook');
          const fbData = await getFacebookMedia(url);

          if (fbData.success) {
            if (fbData.videoUrl && !isImage && type !== 'image') {
              updateQueueItem(id, { progress: 'Downloading Facebook video...' });
              const fs = require('fs');
              const finalPath = join(process.cwd(), 'data', 'library', `${id}.mp4`);

              try {
                const vRes = await fetch(fbData.videoUrl, {
                  headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
                });
                if (vRes.ok) {
                  const buffer = Buffer.from(await vRes.arrayBuffer());
                  fs.mkdirSync(join(process.cwd(), 'data', 'library'), { recursive: true });
                  fs.writeFileSync(finalPath, buffer);
                  await applyWatermarkPromise(finalPath, id);
                  updateQueueItem(id, { filename: `${id}.mp4`, title: fbData.title, thumbnail: fbData.thumbnail, status: 'completed', progress: 'Completed' });
                  moveToLibrary(id);
                  return;
                }
              } catch (fetchErr) {
                console.warn('Direct Facebook video fetch failed, trying yt-dlp on video URL...', fetchErr);
              }

              // Fallback to yt-dlp on the direct video URL
              const { default: ytdlExec } = await import('youtube-dl-exec');
              await (ytdlExec as any)(fbData.videoUrl, {
                o: finalPath,
                noWarnings: true,
                noCheckCertificates: true,
                ffmpegLocation: ffmpegPath,
              });
              if (fs.existsSync(finalPath)) {
                updateQueueItem(id, { filename: `${id}.mp4`, title: fbData.title, status: 'completed', progress: 'Completed' });
                moveToLibrary(id);
                return;
              }
            }

            // Multi-image support (albums): iterate all discovered image URLs
            const allFbImages = fbData.imageUrls && fbData.imageUrls.length > 0
              ? fbData.imageUrls
              : fbData.imageUrl
                ? [fbData.imageUrl]
                : [];

            if (allFbImages.length > 0) {
              const postTitle = fbData.title || 'Facebook Post';
              updateQueueItem(id, {
                title: allFbImages.length > 1 ? `${postTitle} (1/${allFbImages.length})` : postTitle,
                thumbnail: fbData.thumbnail || allFbImages[0],
                progress: `Downloading Facebook image${allFbImages.length > 1 ? 's' : ''}...`,
              });

              const fbUA = 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)';
              for (let i = 0; i < allFbImages.length; i++) {
                const imgUrl = allFbImages[i];
                if (i === 0) {
                  // Re-use the original queue entry for the first image
                  await downloadImageUrl(id, imgUrl, fbUA);
                } else {
                  // New queue entry for each additional image
                  const extraId = randomBytes(8).toString('hex');
                  const urlObj2 = new URL(imgUrl);
                  const extMatch = urlObj2.pathname.match(/\.([^.]+)$/);
                  const ext = extMatch ? extMatch[1] : 'jpg';
                  addToQueue({
                    id: extraId,
                    url,
                    title: `${postTitle} (${i + 1}/${allFbImages.length})`,
                    filename: `${extraId}.${ext}`,
                    status: 'downloading',
                    addedAt: Date.now(),
                    isPrivate: !!isPrivate,
                    ownerKey: matchedKey,
                    userEmail: userEmail || undefined,
                    progress: `Downloading image ${i + 1}/${allFbImages.length}...`,
                  });
                  await downloadImageUrl(extraId, imgUrl, fbUA);
                }
              }
              return;
            }
          }

          // Fallback: Let yt-dlp try the original URL directly
          updateQueueItem(id, { progress: 'Trying yt-dlp on Facebook URL...' });
          const { default: ytdlExec } = await import('youtube-dl-exec');
          const s3Path = join(process.cwd(), 'data', 'library', `${id}.%(ext)s`);
          await (ytdlExec as any)(url, {
            o: s3Path,
            noWarnings: true,
            noCheckCertificates: true,
            ffmpegLocation: ffmpegPath,
          });
          moveToLibrary(id);
          updateQueueItem(id, { title: 'Facebook Media', status: 'completed', progress: 'Completed' });
          return;
        } catch (err) {
          console.error('All Facebook strategies failed:', err);
        }
        failItem('Could not download Facebook media. Check that the post is accessible or try a direct photo or video link.');
        return;
      }


      console.warn(`Failed to fetch metadata for ${id}, continuing anyway...`);
    }
  }

  const formatString = isAudio
    ? 'bestaudio/best'
    : isImage
      ? null  // No format selector for images - yt-dlp handles them natively
      : 'bestvideo+bestaudio/best';

  const options: any = {
    o: outputPath,
    ffmpegLocation: ffmpegPath,
    noWarnings: true,
    noCheckCertificates: true,
  };

  if (formatString) {
    options.f = formatString;
  }

  if (isAudio) {
    options.extractAudio = true;
    options.audioFormat = 'mp3';
  } else if (!isImage) {
    options.mergeOutputFormat = containerExt;
  }

  if (embedSubs) {
    options.writeAutoSubs = true;
    options.embedSubs = true;
  }

  // Ensure output directory exists before writing
  fs.mkdirSync(join(process.cwd(), 'data', 'library'), { recursive: true });

  updateQueueItem(id, { progress: 'Starting download...' });

  const { spawn } = require('child_process');
  const ytDlpPath = require('youtube-dl-exec/src/constants').YOUTUBE_DL_PATH;

  // Build base headers to forward (Referer, User-Agent) when caller supplies them
  const forwardReferer = hlsReferer || '';
  const forwardUserAgent = hlsUserAgent || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

  const args = [
    publicStoryVideo ?? url,
    '-o', outputPath,
    '--no-warnings',
    '--no-check-certificates',
    '--write-info-json',
    '--concurrent-fragments', '10',
    '--js-runtimes', `node:${process.execPath}`,
    ...(publicStoryVideo ? ['--ignore-config'] : ['--impersonate', 'firefox']),
    '--add-header', `User-Agent:${forwardUserAgent}`,
  ];

  // Forward Referer if provided (important for token-protected streams)
  if (!publicStoryVideo && forwardReferer) {
    args.push('--add-header', `Referer:${forwardReferer}`);
  }

  // Forward Authorization header if provided
  if (!publicStoryVideo && hlsHeaders?.['Authorization']) {
    args.push('--add-header', `Authorization:${hlsHeaders['Authorization']}`);
  }

  const db = readDB();
  if (db.settings?.proxyUrl) {
    args.push('--proxy', db.settings.proxyUrl);
  }

  if (fs.existsSync(ffmpegPath)) {
    args.push('--ffmpeg-location', ffmpegPath);
  };

  // Only pass format selector for video/audio - not for image posts
  if (formatString) {
    args.splice(1, 0, '-f', formatString);
  }

  if (quality !== 'best' && !isAudio && !isImage) {
    args.push('-S', `res:${quality},ext:mp4:m4a`);
  } else if (!isAudio && !isImage) {
    args.push('-S', 'ext:mp4:m4a');
  }

  if (isAudio) {
    args.push('--extract-audio', '--audio-format', 'mp3');
  }

  if (embedSubs && !isAudio && !isImage) {
    args.push('--write-auto-subs', '--embed-subs');
  }

  // We only pass cookies if they exist. For YouTube, we prioritize fetching without cookies if possible, 
  // but during actual download we might need them if the video is age restricted.
  let ytCookiesOpt = join(process.cwd(), 'data', 'youtube_cookies.txt');
  let storyCookieDir: string | undefined;
  const removeStoryCookies = () => {
    if (storyCookieDir) {
      try {
        fs.rmSync(storyCookieDir, { recursive: true, force: true });
      } catch {
        addLog(`Could not clean up temporary Instagram cookies for ${id}`, 'error');
      }
    }
  };

  if (publicStoryVideo) {
    args.push('--no-cookies', '--no-cookies-from-browser');
  } else if (storyCookies) {
    try {
      // yt-dlp can write cookies back to its input file when it exits.
      storyCookieDir = fs.mkdtempSync(join(os.tmpdir(), 'mediaload-instagram-'));
      const jobCookiesPath = join(storyCookieDir, 'cookies.txt');
      fs.writeFileSync(jobCookiesPath, storyCookies, { mode: 0o600 });
      args.push('--cookies', jobCookiesPath);
    } catch {
      removeStoryCookies();
      failItem('The download server could not prepare the Instagram session.', 'Instagram Story');
      return;
    }
  } else if (isInstagram && hasCookies) {
    args.push('--cookies', igCookiesPath);
  } else if (isYouTube && hasYtCookies) {
    // If we have YouTube cookies, we pass them during download to ensure it succeeds for 18+ videos
    args.push('--cookies', ytCookiesOpt);
  } else if (isTubiTV && hasTubiCookies) {
    // Pass TubiTV cookies for authenticated content
    let tubiCookiesOpt = join(process.cwd(), 'data', 'tubitv_cookies.txt');
    args.push('--cookies', tubiCookiesOpt);
  } else if (isTikTok && hasTtCookies) {
    args.push('--cookies', ttCookiesPath);
  } else if (browserAuth && browserAuth !== 'none') {
    args.push('--cookies-from-browser', browserAuth);
  }

  if (maxFileSizeMB) {
    args.push('--max-filesize', `${maxFileSizeMB}m`);
  }

  const subprocess = spawn(ytDlpPath, args, {
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });

  subprocess.once('close', removeStoryCookies);
  activeProcesses[id] = subprocess;

  subprocess.unref(); // allow the parent to exit independently

  let lastError = '';
  subprocess.once('error', (error: Error) => {
    lastError = `Could not start the download tool: ${error.message}`;
  });
  let stderrTail = '';
  let subtitleRateLimited = false;

  subprocess.stderr.on('data', (data: Buffer) => {
    const text = data.toString();
    stderrTail = (stderrTail + text).slice(-8192);
    subtitleRateLimited ||= /unable to download (?:video )?subtitles[^\r\n]*(?:\b429\b|too many requests)/i.test(stderrTail);
    if (/error|max-filesize/i.test(text)) {
      lastError = text;
    }
    // 🔔 Discord: rate limit detected
    if (text.includes('429') || text.toLowerCase().includes('rate limit') || text.toLowerCase().includes('too many requests')) {
      notifyDiscord({ event: 'rate_limit_error', title: 'Rate limit hit', url, id, errorMessage: text.substring(0, 300) }).catch(() => { });
    }
    // HLS segment progress via yt-dlp stderr (e.g. "[hlsnative] Downloading m3u8 manifest")
    if (text.includes('[hlsnative]') || text.includes('fragment')) {
      const fragMatch = text.match(/fragment\s+(\d+)\s+of\s+(\d+)/i);
      if (fragMatch) {
        const pct = Math.round((+fragMatch[1] / +fragMatch[2]) * 100);
        updateQueueItem(id, { progress: `Downloading HLS segment ${fragMatch[1]}/${fragMatch[2]} (${pct}%)...` });
      }
    }
  });

  subprocess.stdout.on('data', (data: Buffer) => {
    const text = data.toString();
    if (/max-filesize/i.test(text)) lastError = text;
    // HLS fragment progress (yt-dlp stdout: "[download] fragment X of Y")
    const fragMatch = text.match(/\[download\].*fragment\s+(\d+)\s+of\s+(\d+)/i);
    if (fragMatch) {
      const pct = Math.round((+fragMatch[1] / +fragMatch[2]) * 100);
      updateQueueItem(id, { progress: `Downloading HLS segment ${fragMatch[1]}/${fragMatch[2]} (${pct}%)...` });
    }
    const match = text.match(/\[download\]\s+([\d\.]+%) /);
    if (match) {
      updateQueueItem(id, { progress: `Downloading ${match[1]}...` });
    } else if (text.includes('Writing video metadata as JSON to:')) {
      const infoJsonPath = join(process.cwd(), 'data', 'library', `${id}.info.json`);
      if (require('fs').existsSync(infoJsonPath)) {
        try {
          const infoData = JSON.parse(require('fs').readFileSync(infoJsonPath, 'utf8'));
          const realTitle = infoData.title || infoData.fulltitle || 'Unknown Video';
          const realThumbnail = infoData.thumbnail || (infoData.thumbnails?.length > 0 ? infoData.thumbnails[0].url : undefined);
          const db = readDB();
          const currentItem = db.queue.find((q: any) => q.id === id);
          if (currentItem && currentItem.title === 'Fetching metadata...') {
            updateQueueItem(id, {
              title: realTitle.length > 100 ? realTitle.substring(0, 100) + '...' : realTitle,
              thumbnail: realThumbnail,
              duration: String(infoData.duration || '')
            });
          }
        } catch (e) { }
      }
    } else if (text.includes('Merging formats into')) {
      updateQueueItem(id, { progress: 'Merging Video & Audio...' });
      // 🔔 Discord: merging started
      notifyDiscord({ event: 'merging_started', title: 'Merging video and audio...', url, id, type: 'video' }).catch(() => { });
    } else if (text.includes('Extracting audio')) {
      updateQueueItem(id, { progress: 'Converting to MP3...' });
      // 🔔 Discord: audio conversion
      notifyDiscord({ event: 'audio_conversion', title: 'Converting to MP3...', url, id, type: 'audio' }).catch(() => { });
    } else if (text.includes('Embedding subtitles')) {
      updateQueueItem(id, { progress: 'Embedding Subtitles...' });
      // 🔔 Discord: subtitles embedded
      notifyDiscord({ event: 'subtitles_embedded', title: 'Subtitles embedded into video', url, id, type: 'video' }).catch(() => { });
    } else if (text.includes('Deleting original file')) {
      // 🔔 Discord: cleanup
      notifyDiscord({ event: 'cleanup_started', title: 'Cleaning up temporary files...', url, id }).catch(() => { });
    }
  });

  subprocess.on('close', (code: number) => {
    delete activeProcesses[id];
    // 🔔 Discord: process finished
    notifyDiscord({ event: 'process_finished', title: 'Download process finished', url, id }).catch(() => { });

    const fs = require('fs');
    const finalMp4 = outputPath.replace('.%(ext)s', '.mp4');
    const finalMp3 = outputPath.replace('.%(ext)s', '.mp3');
    const tempMp4 = outputPath.replace('.%(ext)s', '.temp.mp4');
    const tempMp3 = outputPath.replace('.%(ext)s', '.temp.mp3');

    // Only accept the finished output, without fragment or sidecar suffixes.
    const libDir = join(process.cwd(), 'data', 'library');
    const extensions = isImage ? ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif']
      : isAudio ? ['mp3'] : ['mp4', 'webm', 'mkv', 'mov', 'm4v', 'flv', 'ts', '3gp', 'ogv'];
    const findOutputFile = () => extensions.map(ext => `${id}.${ext}`)
      .find(filename => fs.existsSync(join(libDir, filename)));

    let currentTitle = 'Unknown';
    const handleSuccess = () => {
      // Parse the generated .info.json to ensure we capture the title even if the initial dumpJson failed
      const infoPath = outputPath.replace('.%(ext)s', '.info.json');
      if (fs.existsSync(infoPath)) {
        try {
          const infoData = JSON.parse(fs.readFileSync(infoPath, 'utf8'));
          const realTitle = infoData.title || infoData.description || infoData.fulltitle || 'Unknown Video';
          currentTitle = realTitle.length > 100 ? realTitle.substring(0, 100) + '...' : realTitle;
          const realThumbnail = infoData.thumbnail || (infoData.thumbnails && infoData.thumbnails.length > 0 ? infoData.thumbnails[0].url : undefined);

          updateQueueItem(id, {
            title: currentTitle,
            thumbnail: realThumbnail,
            duration: String(infoData.duration || '')
          });
          fs.unlinkSync(infoPath);
        } catch (e) { }
      }

      // Clean up orphaned subtitle files if yt-dlp crashed during cleanup
      const vttPath = outputPath.replace('.%(ext)s', '.en.vtt');
      if (fs.existsSync(vttPath)) {
        try { fs.unlinkSync(vttPath); } catch (e) { }
      }

      const finishUp = async (filePath: string) => {
        // 🔔 Check file size for large file alert
        try {
          const stat = fs.statSync(filePath);
          const sizeMB = stat.size / (1024 * 1024);
          if (sizeMB > 100) {
            notifyDiscord({ event: 'large_file', title: currentTitle, url, id, type: isAudio ? 'audio' : isImage ? 'image' : 'video', fileSizeMB: sizeMB }).catch(() => { });
          }
        } catch (_) { }
        notifyDiscord({ event: 'watermark', title: currentTitle, url, id, type: isAudio ? 'audio' : isImage ? 'image' : 'video' }).catch(() => { });
        await applyWatermarkPromise(filePath, id);
        moveToLibrary(id);
        // 🔔 Discord: Completed notification
        const finalDb = readDB();
        const finalItem = finalDb.library.find(i => i.id === id);
        notifyDiscord({
          event: 'completed',
          title: finalItem?.title || currentTitle,
          url,
          id,
          type: isAudio ? 'audio' : isImage ? 'image' : 'video',
          thumbnail: finalItem?.thumbnail,
          duration: finalItem?.duration,
        }).catch(() => { });

        // 🔔 Update access key usedGb
        if (matchedKey) {
          try {
            const currentDb = readDB();
            if (currentDb.accessKeys) {
              const k = currentDb.accessKeys.find(x => x.key === matchedKey);
              if (k) {
                const stat = fs.statSync(filePath);
                k.usedGb += stat.size / (1024 * 1024 * 1024);
                const { writeDB } = require('@/lib/db');
                writeDB(currentDb);
              }
            }
          } catch (e) { }
        }
      };

      // Verify the file was actually downloaded
      const filename = findOutputFile();
      if (!filename) {
        let finalError = lastError || 'The download tool did not produce a media file.';
        if (finalError.includes('Sign in to confirm your age')) {
          finalError = 'Age-restricted video. Please paste your YouTube cookies in the Settings page to authenticate.';
        }
        if (maxFileSizeMB && /max-filesize/i.test(finalError)) {
          finalError = `File exceeds the maximum allowed size of ${maxFileSizeMB} MB for regular users.`;
        }
        failItem((isInstagramStory && explainStoryError(stderrTail)) || finalError, currentTitle);
        return;
      }
      updateQueueItem(id, { filename });
      void finishUp(join(libDir, filename)).catch(() => failItem('Could not save the finished download.', currentTitle));
    };

    // Fallback: If yt-dlp failed to rename .temp.mp4 to .mp4 due to Windows Defender locks (WinError 32)
    if (!fs.existsSync(finalMp4) && fs.existsSync(tempMp4)) {
      try {
        fs.renameSync(tempMp4, finalMp4);
        handleSuccess();
      } catch (e) {
        // If still locked, wait 2 seconds and retry
        setTimeout(() => {
          try {
            fs.renameSync(tempMp4, finalMp4);
            handleSuccess();
          } catch (e) {
            failItem('File locked by Windows Defender. Please retry.', currentTitle);
          }
        }, 2000);
      }
      return;
    }

    if (!fs.existsSync(finalMp3) && fs.existsSync(tempMp3)) {
      try {
        fs.renameSync(tempMp3, finalMp3);
        handleSuccess();
      } catch (e) {
        setTimeout(() => {
          try {
            fs.renameSync(tempMp3, finalMp3);
            handleSuccess();
          } catch (e) {
            failItem('File locked by Windows Defender. Please retry.', currentTitle);
          }
        }, 2000);
      }
      return;
    }

    if (code === 0 || findOutputFile()) {
      handleSuccess();
    } else if (code && isYouTube && embedSubs && !isAudio && !isImage && subtitleRateLimited &&
        readDB().queue.some(item => item.id === id && item.status === 'downloading')) {
      addLog(`Retrying ${id} without subtitles because YouTube rate-limited the subtitle request.`, 'info');
      void startDownload(id, url, type, quality, false, browserAuth, matchedKey, maxFileSizeMB,
        isPrivate, hlsHeaders, hlsReferer, hlsUserAgent, userEmail).catch(() => {
        failItem('Could not retry the YouTube download without subtitles.', currentTitle);
      });
    } else {
      const errMsg = maxFileSizeMB && /max-filesize/i.test(lastError)
        ? `File exceeds the maximum allowed size of ${maxFileSizeMB} MB for regular users.`
        : (isInstagramStory && explainStoryError(stderrTail)) || lastError || `Exited with code ${code}`;
      addLog(`yt-dlp failed for ${id}: ${errMsg}`, 'error');
      failItem(errMsg, currentTitle);
      // 🔔 Discord: Error notification
      notifyDiscord({ event: 'error', title: currentTitle, url, id, type: isAudio ? 'audio' : isImage ? 'image' : 'video', errorMessage: errMsg }).catch(() => { });
    }
  });
}
