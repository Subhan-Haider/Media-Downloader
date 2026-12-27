import { guard } from '@/lib/lootops';
import { NextResponse } from 'next/server';
import { readDB } from '@/lib/db';
import { notifyDiscord } from '@/lib/discord';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import FormData from 'form-data';

export async function POST(request: Request) {
  const denied = await guard(true);
  if (denied) return denied;
  try {
    const { id, isPrivate: uploadPrivate = false } = await request.json();
    if (!id) {
      return NextResponse.json({ error: 'Media ID is required' }, { status: 400 });
    }

    const db = readDB();
    const mediaItem = db.library?.find(item => item.id === id);

    if (!mediaItem || !mediaItem.filename) {
      return NextResponse.json({ error: 'Media item not found in library' }, { status: 404 });
    }

    const filePath = path.join(process.cwd(), 'data', 'library', mediaItem.filename);
    
    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: 'File does not exist on disk' }, { status: 404 });
    }

    const apiKey = process.env.LOOTOPS_API_KEY;
    if (!apiKey) return NextResponse.json({ error: 'Upload key not configured' }, { status: 503 });
    const folder = process.env.LOOTOPS_UPLOAD_FOLDER || 'api_uploads';

    const form = new FormData();
    form.append('file', fs.createReadStream(filePath));
    form.append('folder', folder);
    form.append('public', uploadPrivate ? 'false' : 'true');

    let resData: any;
    try {
      const response = await axios.post('https://storage.lootops.me/upload', form, {
        headers: {
          'x-api-key': apiKey,
          ...form.getHeaders()
        },
        maxRedirects: 0, timeout: 120000 // 2 min timeout
      });
      resData = response.data;
    } catch (err: any) {
      const errorMsg = 'Storage rejected the upload.';
      console.error('Upload failed:', errorMsg);
      notifyDiscord({
        event: 'external_upload_failed',
        title: `❌ External Upload Failed`,
        url: request.url,
        id: 'error',
        errorMessage: errorMsg
      }).catch(() => {});
      return NextResponse.json({ error: `Upload failed: ${errorMsg}` }, { status: 500 });
    }

    if (!resData.success) {
      notifyDiscord({
        event: 'external_upload_failed',
        title: `❌ External Upload Failed`,
        url: request.url,
        id: 'error',
        errorMessage: 'Storage rejected the upload.'
      }).catch(() => {});
      return NextResponse.json({ error: 'Storage rejected the upload.' }, { status: 500 });
    }

    const fileUrl = resData.url ? `https://storage.lootops.me${resData.url}` : null;

    notifyDiscord({
      event: 'external_upload_success',
      title: `☁️ External Upload Complete — ${mediaItem.filename}`,
      url: fileUrl || request.url,
      id: id,
      thumbnail: mediaItem.thumbnail
    }).catch(() => {});

    return NextResponse.json({ success: true, fileUrl });

  } catch (error: any) {
    console.error('External upload error:', error.message);
    
    notifyDiscord({
      event: 'external_upload_failed',
      title: `❌ External Upload Failed`,
      url: request.url,
      id: 'error',
      errorMessage: error.message
    }).catch(() => {});
    
    return NextResponse.json({ error: `Upload failed: ${error.message}` }, { status: 500 });
  }
}
