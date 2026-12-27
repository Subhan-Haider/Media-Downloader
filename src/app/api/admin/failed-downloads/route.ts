import { guard } from '@/lib/lootops';
import { NextResponse } from 'next/server';
import { getFailedDownloads, removeFailedDownload, clearFailedDownloads, incrementFailedDownloadRetry } from '@/lib/db';
import { POST as enqueue } from '../../queue/route';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

// GET: Fetch all failed downloads
export async function GET() {
  const denied = await guard();
  if (denied) return denied;

  const failedDownloads = getFailedDownloads();
  return NextResponse.json(
    { success: true, failedDownloads },
    { headers: { 'Cache-Control': 'no-store, no-cache, must-revalidate' } }
  );
}

// POST: Retry, delete, or clear failed downloads
export async function POST(request: Request) {
  const denied = await guard(true);
  if (denied) return denied;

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

      incrementFailedDownloadRetry(item.id);

      // Trigger re-download by queuing it up via internal API call

      try {
        await enqueue(new Request('https://internal.invalid/api/queue', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            url: item.url,
            type: item.type || 'video',
            quality: item.quality || '1080',
            isPrivate: !!item.isPrivate,
            accessKey: item.ownerKey
          })
        }));
      } catch (err: any) {
        console.error('Failed to trigger retry:', err);
      }

      return NextResponse.json({ success: true, message: 'Download retry queued successfully' });
    }

    if (action === 'retry-all') {
      const all = getFailedDownloads();

      for (const item of all) {
        incrementFailedDownloadRetry(item.id);
        try {
          await enqueue(new Request('https://internal.invalid/api/queue', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              url: item.url,
              type: item.type || 'video',
              quality: item.quality || '1080',
              isPrivate: !!item.isPrivate,
              accessKey: item.ownerKey
            })
          }));
        } catch (err) {
          console.error(`Failed to retry ${item.url}:`, err);
        }
      }

      return NextResponse.json({ success: true, message: `Retried ${all.length} items` });
    }

    return NextResponse.json({ error: 'Invalid action' }, { status: 400 });
  } catch (error: any) {
    console.error('Error in failed-downloads POST:', error);
    return NextResponse.json({ error: error.message || 'Internal server error' }, { status: 500 });
  }
}
