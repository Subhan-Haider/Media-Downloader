import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

function postPath(value: string) {
  const url = new URL(value);
  if (!/(^|\.)instagram\.com$/i.test(url.hostname)) return;
  return url.pathname.match(/\/(p|reel|tv)\/([A-Za-z0-9_-]+)(?:\/|$)/);
}

export async function instagramEmbed(value: string) {
  const post = postPath(value);
  if (!post) return;
  try {
    const response = await fetch('https://www.instagram.com/' + post[1] + '/' + post[2] + '/embed/', {
      signal: AbortSignal.timeout(4000), cache: 'no-store',
    });
    if (!response.ok) return;
    const html = await response.text();
    const tag = html.match(/<img\b[^>]*\bclass=["'][^"']*\bEmbeddedMediaImage\b[^"']*["'][^>]*>/i)?.[0];
    const src = tag?.match(/\ssrc=["']([^"']+)["']/i)?.[1];
    if (!src) return;
    const image = new URL(src.replace(/&amp;/g, '&'));
    if (image.protocol !== 'https:' || !/\.(cdninstagram\.com|fbcdn\.net)$/.test(image.hostname)) return;
    return { image: image.href, single: /"isSidecar"\s*:\s*false/.test(html) };
  } catch {
    return;
  }
}

export async function instagramImages(value: string, browserAuth?: string, proxy?: string) {
  const post = postPath(value);
  if (!post) return [];
  const embed = await instagramEmbed(value);
  if (embed?.single) return [embed.image];

  const cookies = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'instagram_cookies.txt');
  const helper = join(/*turbopackIgnore: true*/ process.cwd(), 'instaloader_helper.py');
  const args = [helper, post[2]];
  if (existsSync(cookies)) args.push(cookies);
  for (const python of ['python3', 'python']) {
    try {
      const { stdout } = await run(python, args, { timeout: 10000, windowsHide: true });
      const result = JSON.parse(stdout);
      if (result.success && result.images?.length) return result.images as string[];
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ETIMEDOUT') break;
    }
  }
  if (embed) return [embed.image];

  try {
    const binary = require('youtube-dl-exec/src/constants').YOUTUBE_DL_PATH;
    const flags = ['--print', 'thumbnail', '--skip-download', '--no-warnings'];
    if (existsSync(cookies)) flags.push('--cookies', cookies);
    else if (browserAuth && browserAuth !== 'none') flags.push('--cookies-from-browser', browserAuth);
    if (proxy) flags.push('--proxy', proxy);
    const { stdout } = await run(binary, [...flags, '--', value], { timeout: 10000, windowsHide: true });
    return stdout.split(/\r?\n/).filter(line => line.startsWith('https://'));
  } catch {
    return [];
  }
}
