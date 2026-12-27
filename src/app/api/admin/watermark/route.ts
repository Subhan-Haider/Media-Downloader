import { guard } from '@/lib/lootops';
import { NextResponse } from 'next/server';
import { join } from 'path';
import fs from 'fs';

export async function POST(request: Request) {
  const denied = await guard(true);
  if (denied) return denied;
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    const watermarkPath = join(process.cwd(), 'public', 'watermark.png');
    fs.writeFileSync(watermarkPath, buffer);

    return NextResponse.json({ success: true });
  } catch (error) {
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}
