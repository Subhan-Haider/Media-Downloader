import { snapsave } from 'snapsave-media-downloader';
const code = process.argv[2];
try {
  if (!/^[A-Za-z0-9_-]+$/.test(code || '')) throw new Error('Invalid shortcode');
  const result = await snapsave('https://www.instagram.com/p/' + code + '/', { retry: 0 });
  const media = result.data?.media || [];
  const seen = new Set();
  const items = media.filter(item => {
    if (!item.url || !['image', 'video'].includes(item.type) || seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
  if (!result.success || !items.length) throw new Error('No media');
  process.stdout.write(JSON.stringify({ success: true, title: result.data?.description || 'Instagram Post ' + code, images: items.map(i => i.url), media_types: items.map(i => i.type), thumbnail: items[0].thumbnail || items[0].url, is_video: items.length === 1 && items[0].type === 'video', method: 'snapsave' }));
} catch {
  process.stdout.write(JSON.stringify({ success: false }));
}
