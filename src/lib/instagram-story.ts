import { execFile } from 'node:child_process';
import { join } from 'node:path';

const messages: Record<string, string> = {
  rate_limit: 'Instagram is limiting requests. Wait before retrying.',
  not_found: 'Instagram could not find this Story. It may have expired or been removed.',
  login: 'Instagram requested sign-in. Refresh the Instagram session in Cookie Manager.',
  challenge: 'Instagram requested account verification. Complete it in Instagram and refresh the saved session.',
  forbidden: 'Instagram denied access to this Story for the current session.',
  server: 'Instagram returned a server error. Try again later.',
  network: 'The download server could not reach Instagram. Try again later.',
  dependency: 'The server is missing a Python dependency for Instagram Stories.',
  no_media: 'Instagram returned no usable Story media. Check that the link still opens for the saved account.',
};

export function instagramStoryUrl(url: URL) {
  if (!/^(?:[a-z0-9-]+\.)*instagram\.com$/i.test(url.hostname)) return;
  if (!/^\/stories\/(?!highlights\/)[\w.]{1,30}\/\d{1,24}\/?$/.test(url.pathname)) return;
  return `https://www.instagram.com${url.pathname.replace(/\/?$/, '/')}`;
}

// Older clients and retries submit "image". Never infer a request to use the
// server's Instagram session from that generic type or from a cookie file.
export function resolvePhotoRequest(url: string, type: string) {
  if (type !== 'image' && type !== 'story-photo' && type !== 'story-photo-session') return { url, type };
  const link = URL.canParse(url) && instagramStoryUrl(new URL(url));
  if (!link) return type === 'image' ? { url, type } : null;
  return { url: link, type: type === 'story-photo-session' ? type : 'story-photo' };
}

function mediaUrl(value: unknown): string | undefined {
  if (typeof value !== 'string' || !URL.canParse(value)) return;
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return;
  if (!/\.(?:cdninstagram\.com|fbcdn\.net)$/i.test(url.hostname)) return;
  if (/\/t\d+\.\d+-(?:19|1)\//.test(url.pathname) || url.hostname.startsWith('static.')) return;
  return url.href;
}

type PublicStory = { title: string; thumbnail?: string; video?: string };

// A public profile can contain several Stories and video posters. Never select
// the first card by position, or fetch a URL outside Instagram's media CDNs.
export function matchingStoryPhoto(src: string, id: string): string | undefined {
  if (!src.startsWith('https://cdn.storynavigation.com/?')) return;
  const source = Buffer.from(new URL(src).search.slice(1), 'base64').toString();
  const photo = mediaUrl(source);
  if (!photo) return;
  const params = new URL(photo).searchParams;
  const key = (params.get('ig_cache_key') || '').split('.')[0];
  if (Buffer.from(key, 'base64').toString() !== id) return;
  const format = Buffer.from(params.get('efg') || '', 'base64').toString();
  if (!format.includes('regular_photo')) return;
  return photo;
}

let activeLookups = 0;

// Only called for public photo downloads. Send the account name alone
// to the public listing, with a fresh browser and no session or tracking data.
export async function lookupPublicStoryPhoto(link: string): Promise<string | undefined> {
  const [, , username, id] = new URL(link).pathname.split('/');
  if (!username || !id || instagramStoryUrl(new URL(link)) !== link) return;
  if (activeLookups >= 2) throw new Error('Public Story lookup is busy. Please retry shortly.');
  activeLookups++;
  let browser;
  try {
    const { default: puppeteer } = await import('puppeteer');
    browser = await puppeteer.launch({ headless: true, timeout: 15000 });
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on('request', request => {
      const url = new URL(request.url());
      if (url.protocol !== 'https:' || !/^(?:[\w-]+\.)*storynavigation\.com$/.test(url.hostname)
          || ['image', 'media', 'font'].includes(request.resourceType())) {
        void request.abort().catch(() => {});
        return;
      }
      const headers = request.headers();
      delete headers.cookie;
      void request.continue({ headers }).catch(() => {});
    });
    const response = await page.goto(`https://storynavigation.com/user/${username}`, {
      waitUntil: 'domcontentloaded', timeout: 12000,
    });
    if (!response?.ok()) return;
    const selector = '.profile-stories-item img';
    await page.waitForSelector(selector, { timeout: 8000 }).catch(() => null);
    const sources = await page.$$eval(selector, images =>
      images.map(image => image.getAttribute('data-src') || image.getAttribute('src') || ''));
    for (const source of sources) {
      const photo = matchingStoryPhoto(source, id);
      if (photo) return photo;
    }
  } finally {
    activeLookups--;
    await browser?.close().catch(() => {});
  }
}

export function parsePublicStory(html: string, link: string): PublicStory | undefined {
  const id = new URL(link).pathname.split('/')[3];
  const title = `Instagram Story ${id}`;
  // Only accept the requested media object. Other items in the page can be
  // profile photos, suggested accounts or a different Story from the same user.
  for (const script of html.matchAll(/<script\b[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    if (!script[1].includes(id)) continue;
    const pending = [];
    try {
      // Unquoted Instagram IDs can exceed JS integer precision.
      pending.push(JSON.parse(script[1].replace(/("(?:pk|id|media_id)"\s*:\s*)(\d{16,})(?=\s*[,}])/g, '$1"$2"')));
    } catch { continue; }
    while (pending.length) {
      const item = pending.pop();
      if (!item || typeof item !== 'object') continue;
      if ([item.pk, item.id, item.media_id].some(key => String(key).split('_')[0] === id)) {
        const thumbnail = mediaUrl(item.image_versions2?.candidates?.[0]?.url) ?? mediaUrl(item.display_url);
        const video = mediaUrl(item.video_versions?.[0]?.url) ?? mediaUrl(item.video_url);
        if (thumbnail || video) return { title, thumbnail, video };
      }
      for (const child of Object.values(item)) if (child && typeof child === 'object') pending.push(child);
    }
  }

  const tags = new Map<string, string>();
  for (const [tag] of html.matchAll(/<meta\s+[^>]*>/gi)) {
    const name = tag.match(/\bproperty=["'](og:[\w:]+)["']/i)?.[1];
    const value = tag.match(/\bcontent=["']([^"']+)["']/i)?.[1];
    if (name && value) tags.set(name, value.replace(/&amp;|&#38;/g, '&'));
  }
  const canonical = tags.get('og:url');
  if (!canonical || !URL.canParse(canonical) || instagramStoryUrl(new URL(canonical)) !== link) return;
  if (tags.get('og:type') === 'profile') return;
  const thumbnail = mediaUrl(tags.get('og:image') ?? tags.get('og:image:url'));
  const video = mediaUrl(tags.get('og:video:secure_url') ?? tags.get('og:video') ?? tags.get('og:video:url'));
  if (thumbnail || video) return { title, thumbnail, video };
}

export async function getPublicStory(link: string): Promise<PublicStory | { error: string }> {
  const unavailable = 'Instagram did not share this Story publicly. It may have expired or require sign-in.';
  try {
    const res = await fetch(link, {
      credentials: 'omit', redirect: 'manual', cache: 'no-store',
      headers: { Accept: 'text/html' }, signal: AbortSignal.timeout(8000),
    });
    if (res.status === 429) return { error: messages.rate_limit };
    if (res.status === 404 || res.status === 410) return { error: messages.not_found };
    if (res.status >= 500) return { error: messages.server };
    if (!res.ok) return { error: unavailable };
    const html = await res.text();
    if (/<title[^>]*>\s*(?:log in|login)|<form[^>]+action=["'][^"']*\/accounts\/login/i.test(html)) {
      return { error: unavailable };
    }
    return parsePublicStory(html, link) ?? { error: unavailable };
  } catch {
    return { error: messages.network };
  }
}

type StoryResult = { title: string; thumbnail: string; is_video: boolean } | { error: string };

export function parseStoryHelperOutput(stdout: string, failed: boolean): StoryResult {
  // The helper emits one line of JSON. Libraries can also print notices to stdout.
  for (const line of stdout.trim().split(/\r?\n/).reverse()) {
    if (!line.trimStart().startsWith('{')) continue;
    try {
      const result = JSON.parse(line.trim());
      if (!failed && result.success === true && typeof result.thumbnail === 'string' && result.thumbnail) {
        return { title: result.title || 'Instagram Story', thumbnail: result.thumbnail, is_video: !!result.is_video };
      }
      if (typeof result.error === 'string' && Object.hasOwn(messages, result.error)) {
        return { error: messages[result.error] };
      }
    } catch {
      // Never include raw helper output or session data in client errors.
    }
  }
  return { error: 'The saved-session lookup returned no usable result. For a public photo, choose Download public Story photo.' };
}

export function lookupInstagramStory(url: string, cookiesPath: string): Promise<StoryResult> {
  const script = join(/*turbopackIgnore: true*/ process.cwd(), 'instaloader_helper.py');
  const python = process.platform === 'win32' ? 'python' : 'python3';
  return new Promise(resolve => {
    execFile(python, [script, url, cookiesPath], { timeout: 25_000, windowsHide: true }, (err, stdout, stderr) => {
      if (err?.code === 'ENOENT') return resolve({ error: 'The download server could not start Python.' });
      if (err?.killed) return resolve({ error: 'Instagram Story lookup timed out. Try again later.' });
      if (err && !stdout.trim()) {
        if (/can't open file/i.test(stderr)) return resolve({ error: 'Python could not open instaloader_helper.py on the server.' });
        if (/ModuleNotFoundError|ImportError/.test(stderr)) return resolve({ error: messages.dependency });
      }
      resolve(parseStoryHelperOutput(stdout, !!err));
    });
  });
}
