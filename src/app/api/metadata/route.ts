import { NextResponse } from 'next/server';
import youtubedl from 'youtube-dl-exec';
import { join } from 'path';
import fs from 'fs';
import { readDB } from '@/lib/db';
import { getPublicStory, instagramStoryUrl, lookupInstagramStory } from '@/lib/instagram-story';
import { inspectInstagramCookies } from '@/lib/instagram-cookies';

export async function POST(request: Request) {
  const { url, browserAuth, publicStoryPreview } = await request.json();

  if (!url) {
    return NextResponse.json({ error: 'URL is required' }, { status: 400 });
  }

  const db = readDB();
  const proxyUrl = db.settings?.proxyUrl;
  const storyLink = URL.canParse(url) && instagramStoryUrl(new URL(url));
  if (storyLink) {
    const story = await getPublicStory(storyLink);
    if (!('error' in story)) {
      return NextResponse.json({ title: story.title, thumbnail: story.thumbnail, qualities: [], isPhoto: !story.video });
    }
    if (publicStoryPreview === true) {
      return NextResponse.json({ title: 'Instagram Story · Preview unavailable', qualities: [] });
    }
    const path = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'instagram_cookies.txt');
    if (fs.existsSync(path)) {
      const session = inspectInstagramCookies(fs.readFileSync(path, 'utf8'));
      if (session.error) return NextResponse.json({ error: session.error }, { status: 403 });
      const result = await lookupInstagramStory(storyLink, path);
      if ('error' in result) return NextResponse.json(result, { status: 502 });
      return NextResponse.json({ title: result.title, thumbnail: result.thumbnail, qualities: [], isPhoto: !result.is_video });
    }
    if (!browserAuth || browserAuth === 'none') return NextResponse.json(story, { status: 502 });
  }

  try {

    const options: any = {
      dumpSingleJson: true,
      noWarnings: true,
      ignoreErrors: true,
      noCheckCertificates: true,
      format: 'all',
      jsRuntimes: `node:"${process.execPath}"`,
      impersonate: 'firefox'
    };

    if (proxyUrl) {
      options.proxy = proxyUrl;
    }

    const isYouTube = url.includes('youtube.com') || url.includes('youtu.be');
    const isInstagram = url.includes('instagram.com');
    const isTubiTV = url.includes('tubitv.com');
    const isTikTok = url.includes('tiktok.com');

    // Handle TikTok photo / video metadata
    if (isTikTok) {
      const { getTikTokMedia } = await import('@/lib/tiktok');
      const ttData = await getTikTokMedia(url);
      if (ttData.success) {
        return NextResponse.json({
          title: ttData.title,
          thumbnail: ttData.thumbnail || (ttData.images.length > 0 ? ttData.images[0] : undefined),
          qualities: ttData.isPhoto ? [] : ['1080', '720'],
          isPhoto: ttData.isPhoto,
          photoCount: ttData.images.length
        });
      }
    }

    // Handle Facebook before yt-dlp (yt-dlp always 404s on Facebook pages)
    if (url.includes('facebook.com') || url.includes('fb.watch')) {
      const { getFacebookMedia } = await import('@/lib/facebook');
      const fbData = await getFacebookMedia(url);
      if (fbData.success) {
        const photoCount = fbData.imageUrls ? fbData.imageUrls.length : (fbData.imageUrl ? 1 : 0);
        return NextResponse.json({
          title: fbData.title,
          thumbnail: fbData.thumbnail,
          duration: '',
          qualities: fbData.isVideo ? ['720'] : [],
          isPhoto: !fbData.isVideo,
          photoCount: !fbData.isVideo && photoCount > 1 ? photoCount : undefined,
        });
      }
      // Hard-fail early - no point running yt-dlp on Facebook
      return NextResponse.json({ error: fbData.error || 'Could not fetch metadata from this Facebook post. The post may be private or require login.' }, { status: 500 });
    }

    if (browserAuth && browserAuth !== 'none') {
      options.cookiesFromBrowser = browserAuth;
    }

    // Check for explicit cookies files using absolute paths for fs.existsSync
    const ytCookiesPathAbs = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'youtube_cookies.txt');
    const igCookiesPathAbs = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'instagram_cookies.txt');
    const tubiCookiesPathAbs = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'tubitv_cookies.txt');

    let ytCookiesOpt = ytCookiesPathAbs;
    let igCookiesOpt = igCookiesPathAbs;
    let tubiCookiesOpt = tubiCookiesPathAbs;
    if (process.platform === 'win32') {
      if (ytCookiesOpt.includes(' ')) ytCookiesOpt = `"${ytCookiesOpt}"`;
      if (igCookiesOpt.includes(' ')) igCookiesOpt = `"${igCookiesOpt}"`;
      if (tubiCookiesOpt.includes(' ')) tubiCookiesOpt = `"${tubiCookiesOpt}"`;
    }

    if (isInstagram && fs.existsSync(igCookiesPathAbs)) {
      options.cookies = igCookiesOpt;
    } else if (isTubiTV && fs.existsSync(tubiCookiesPathAbs)) {
      options.cookies = tubiCookiesOpt;
    }

    let info: any;
    try {
      info = await youtubedl(url, options) as any;
    } catch (e: any) {
      if (isYouTube && fs.existsSync(ytCookiesPathAbs)) {
        options.cookies = ytCookiesOpt;
        info = await youtubedl(url, options) as any;
      } else {
        throw e;
      }
    }

    // Also retry if it didn't throw but returned 0 formats
    if (isYouTube && (!info.formats || info.formats.length === 0) && !options.cookies && fs.existsSync(ytCookiesPathAbs)) {
      options.cookies = ytCookiesOpt;
      info = await youtubedl(url, options) as any;
    }

    if (!info.formats) {
      return NextResponse.json({ qualities: [] });
    }

    // Extract unique video heights
    const heights = new Set<number>();
    info.formats.forEach((f: any) => {
      if (f.vcodec !== 'none' && f.height) {
        heights.add(f.height);
      }
    });

    const qualities = Array.from(heights).sort((a, b) => b - a);

    if (isYouTube && qualities.length === 0) {
      throw new Error('Age-restricted video or blocked by YouTube. Please update your YouTube cookies in the Settings page. Current cookies might be expired.');
    }

    const realTitle = info.title || info.description || info.fulltitle || 'Unknown Video';
    const realThumbnail = info.thumbnail || (info.thumbnails && info.thumbnails.length > 0 ? info.thumbnails[0].url : undefined);

    return NextResponse.json({
      title: realTitle.length > 100 ? realTitle.substring(0, 100) + '...' : realTitle,
      thumbnail: realThumbnail,
      duration: info.duration,
      qualities
    });
  } catch (error: any) {
    let errMsg = error.message || String(error);

    // Fallback for Instagram images (yt-dlp fails with "No video formats found")
    if (!storyLink && url.includes('instagram.com')) {
      let imageUrl: string | null = null;
      let title = 'Instagram Post';

      // 1. Try Instaloader helper first (handles carousels, reels, and private posts with cookies)
      try {
        const { promisify } = require('util');
        const execAsync = promisify(require('child_process').exec);
        const urlObj = new URL(url);
        const pathParts = urlObj.pathname.split('/').filter(Boolean);
        const shortcodeIndex = pathParts.indexOf('p') > -1 ? pathParts.indexOf('p') + 1 : pathParts.indexOf('reel') > -1 ? pathParts.indexOf('reel') + 1 : 0;
        const shortcode = pathParts[shortcodeIndex];

        if (shortcode) {
          const helperPath = join(/*turbopackIgnore: true*/ process.cwd(), 'instaloader_helper.py');
          const igCookiesPathAbs = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'instagram_cookies.txt');
          const hasCookies = fs.existsSync(igCookiesPathAbs);
          const pyBin = process.platform === 'win32' ? 'python' : 'python3';
          const cmd = hasCookies ? `"${pyBin}" "${helperPath}" "${shortcode}" "${igCookiesPathAbs}"` : `"${pyBin}" "${helperPath}" "${shortcode}"`;
          try {
            const { stdout } = await execAsync(cmd);
            if (stdout && stdout.trim()) {
              const result = JSON.parse(stdout.trim());
              if (result.success && result.images && result.images.length > 0) {
                imageUrl = result.images[0];
                if (result.images.length > 1) {
                  title = result.title || `Instagram Post (${result.images.length} images)`;
                } else if (result.title) {
                  title = result.title;
                }
              }
            }
          } catch (execErr: any) {
            if (execErr.stdout && execErr.stdout.trim()) {
              try {
                const res = JSON.parse(execErr.stdout.trim());
                if (res.images && res.images.length > 0) {
                  imageUrl = res.images[0];
                  if (res.images.length > 1) title = res.title || `Instagram Post (${res.images.length} images)`;
                  else if (res.title) title = res.title;
                }
              } catch (_) { }
            }
            console.error("Instaloader helper metadata failed:", execErr.message || execErr);
          }
        }
      } catch (e) {
        console.error("Instaloader helper execution setup failed:", e);
      }

      // 2. yt-dlp thumbnail fallback (single image posts, uses bundled binary + cookies)
      if (!imageUrl) {
        try {
          const { promisify } = require('util');
          const execAsync = promisify(require('child_process').exec);
          const ytDlpBin = require('youtube-dl-exec/src/constants').YOUTUBE_DL_PATH;
          const igCookiesPathAbs = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'instagram_cookies.txt');
          const hasCookies = fs.existsSync(igCookiesPathAbs);

          let cmd = `"${ytDlpBin}" --print thumbnail --skip-download --no-warnings`;
          if (hasCookies) cmd += ` --cookies "${igCookiesPathAbs}"`;
          else if (browserAuth && browserAuth !== 'none') cmd += ` --cookies-from-browser ${browserAuth}`;
          cmd += ` --impersonate firefox`;
          if (proxyUrl) cmd += ` --proxy "${proxyUrl}"`;
          cmd += ` "${url}"`;
          const { stdout } = await execAsync(cmd);
          if (stdout && stdout.trim()) {
            const urls = stdout.trim().split('\n').map((l: string) => l.trim()).filter((l: string) => l.startsWith('http'));
            if (urls.length > 0) imageUrl = urls[0];
          }
        } catch (e) {
          console.error("yt-dlp thumbnail fallback failed:", e);
        }
      }

      if (imageUrl) {
        return NextResponse.json({
          title: title,
          thumbnail: imageUrl,
          duration: '',
          qualities: []
        });
      } else {
        console.log("Fallback failed: no image match found via instaloader or yt-dlp");
      }
    }

    if (errMsg.includes('Sign in to confirm your age')) {
      errMsg = 'Age-restricted video. Please paste your YouTube cookies in the Settings page to authenticate.';
    }
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }
}
