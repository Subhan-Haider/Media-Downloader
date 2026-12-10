import { NextResponse } from 'next/server';
import { getFailedDownloads, removeFailedDownload, clearFailedDownloads, incrementFailedDownloadRetry, getAdmins, readDB, addToQueue } from '@/lib/db';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';
import { randomBytes } from 'crypto';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

async function checkAdmin() {
  try {
    const cookieStore = await cookies();
    const session = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!session) return false;
    const auth = await verifySession(session);
    return auth.authenticated && auth.isStaff;
  } catch (e) {
    return false;
  }
}

// GET: Fetch all failed downloads
export async function GET() {
  if (!(await checkAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const failedDownloads = getFailedDownloads();
  return NextResponse.json(
    { success: true, failedDownloads },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}

// POST: Retry, delete, or clear failed downloads
export async function POST(request: Request) {
  if (!(await checkAdmin())) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { action, id, url } = body;

    if (action === 'delete') {
      if (!id && !url) {
        return NextResponse.json({ error: 'ID or URL is required' }, { status: 400 });
      }
      removeFailedDownload(id || url);
      return NextResponse.json({ success: true, message: 'Removed from failed downloads list' });
    }

    if (action === 'clear') {
      clearFailedDownloads();
      return NextResponse.json({ success: true, message: 'Cleared all failed downloads' });
    }

    if (action === 'retry') {
      if (!id && !url) {
        return NextResponse.json({ error: 'ID or URL is required' }, { status: 400 });
      }

      const all = getFailedDownloads();
      const item = all.find(f => f.id === id || f.url === url);

      if (!item) {
        return NextResponse.json({ error: 'Failed download item not found' }, { status: 404 });
      }

      // Trigger re-download by queuing it up via internal API call
      const origin = new URL(request.url).origin;
      const cookieStore = await cookies();
      const session = cookieStore.get('session')?.value;

      try {
        const response = await fetch(`${origin}/api/queue`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(session ? { 'Cookie': `session=${session}` } : {})
          },
          body: JSON.stringify({
            url: item.url,
            type: item.type || 'video',
            quality: item.quality || '1080',
            isPrivate: !!item.isPrivate,
            accessKey: item.ownerKey
          })
        });
        const result = await response.json();
        if (!response.ok || !result.success) {
          return NextResponse.json({ error: result.error || 'The download queue rejected the retry.' }, { status: 502 });
        }
        incrementFailedDownloadRetry(item.id);
      } catch (err: any) {
        console.error('Failed to trigger retry:', err);
        return NextResponse.json({ error: 'Could not reach the download queue.' }, { status: 502 });
      }

      return NextResponse.json({ success: true, message: 'Download retry queued successfully' });
    }

    if (action === 'retry-all') {
      const all = getFailedDownloads();
      const origin = new URL(request.url).origin;
      const cookieStore = await cookies();
      const session = cookieStore.get('session')?.value;

      let queued = 0;
      for (const item of all) {
        try {
          const response = await fetch(`${origin}/api/queue`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(session ? { 'Cookie': `session=${session}` } : {})
            },
            body: JSON.stringify({
              url: item.url,
              type: item.type || 'video',
              quality: item.quality || '1080',
              isPrivate: !!item.isPrivate,
              accessKey: item.ownerKey
            })
          });
          if (response.ok && (await response.json()).success) {
            incrementFailedDownloadRetry(item.id);
            queued += 1;
          }
        } catch (err) {
          console.error(`Failed to retry ${item.url}:`, err);
        }
      }

      if (queued !== all.length) {
        return NextResponse.json({ error: `Queued ${queued} of ${all.length} retries.` }, { status: 502 });
      }
      return NextResponse.json({ success: true, message: `Queued ${queued} retries.` });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Error in failed-downloads POST:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
