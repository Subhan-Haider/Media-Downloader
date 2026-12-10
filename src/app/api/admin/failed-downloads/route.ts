import { NextResponse } from 'next/server';
import { getFailedDownloads, removeFailedDownload, clearFailedDownloads, incrementFailedDownloadRetry } from '@/lib/db';
import { cookies } from 'next/headers';
import { verifySession, SESSION_COOKIE_NAME } from '@/lib/auth';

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

async function queueRetry(request: Request, item: ReturnType<typeof getFailedDownloads>[number]) {
  try {
    // Dispatch inside this request so deployment proxies and tunnels are bypassed.
    const { POST: enqueue } = await import('@/app/api/queue/route');
    const headers = new Headers(request.headers);
    headers.delete('content-length');
    const result = await enqueue(new Request(request.url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        url: item.url,
        type: item.type || 'video',
        quality: item.quality || '1080',
        isPrivate: !!item.isPrivate,
        accessKey: item.ownerKey,
      }),
    }));
    if (result.ok) incrementFailedDownloadRetry(item.id);
    return result;
  } catch (error) {
    console.error('Failed to submit retry to the download queue:', error);
    return NextResponse.json({ error: 'The download queue could not start this retry.' }, { status: 502 });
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

      const result = await queueRetry(request, item);
      if (!result.ok) return result;
      return NextResponse.json({ success: true, message: 'Download retry queued successfully' });
    }

    if (action === 'retry-all') {
      const all = getFailedDownloads();
      let queued = 0;
      let firstError: string | undefined;
      for (const item of all) {
        const result = await queueRetry(request, item);
        if (result.ok) {
          queued += 1;
        } else if (!firstError) {
          firstError = (await result.json()).error;
        }
      }

      if (queued !== all.length) {
        return NextResponse.json({ error: `Queued ${queued} of ${all.length} retries. ${firstError || ''}`.trim() }, { status: 502 });
      }
      return NextResponse.json({ success: true, message: `Queued ${queued} retries.` });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Error in failed-downloads POST:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
