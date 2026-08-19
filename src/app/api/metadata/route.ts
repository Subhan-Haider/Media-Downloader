import { NextResponse } from 'next/server';
import youtubedl from 'youtube-dl-exec';
import { join } from 'path';
import fs from 'fs';

export async function POST(request: Request) {
  const { url, browserAuth } = await request.json();

  if (!url) {
    return NextResponse.json({ error: 'URL is required' }, { status: 400 });
  }

  try {

    const options: any = {
      dumpSingleJson: true,
      noWarnings: true,
      ignoreErrors: true,
      noCheckCertificates: true,
      format: 'all',
      jsRuntimes: `node:"${process.execPath}"`
    };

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
    if (url.includes('instagram.com')) {
      let imageUrl: string | null = null;
      let title = 'Instagram Post';

      // 1. Try Instaloader first (handles private and carousels well if cookies are present)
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
          const cmd = hasCookies ? `python3 "${helperPath}" ${shortcode} "${igCookiesPathAbs}" || python "${helperPath}" ${shortcode} "${igCookiesPathAbs}"` : `python3 "${helperPath}" ${shortcode} || python "${helperPath}" ${shortcode}`;
          const { stdout } = await execAsync(cmd);
          const result = JSON.parse(stdout);
          if (result.success && result.images && result.images.length > 0) {
            imageUrl = result.images[0];
            if (result.images.length > 1) {
              title = `Instagram Post (${result.images.length} images)`;
            }
          }
        }
      } catch (e) {
        console.error("Instaloader helper metadata failed:", e);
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

    // Fallback for Facebook posts (yt-dlp often fails on them)
    if (url.includes('facebook.com') || url.includes('fb.watch')) {
      try {
        const fbRes = await fetch(url, {
          redirect: 'follow',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          }
        });
        const html = await fbRes.text();

        const ogImageMatch = html.match(/<meta\s+property="og:image"\s+content="([^"]+)"/i)
          || html.match(/<meta\s+content="([^"]+)"\s+property="og:image"/i);
        const ogTitleMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)
          || html.match(/<meta\s+content="([^"]+)"\s+property="og:title"/i);
        const ogVideoMatch = html.match(/<meta\s+property="og:video(?::url)?"\s+content="([^"]+)"/i)
          || html.match(/<meta\s+content="([^"]+)"\s+property="og:video(?::url)?"/i);

        const ogTitle = ogTitleMatch
          ? ogTitleMatch[1].replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#039;/g, "'")
          : 'Facebook Post';
        const ogImage = ogImageMatch ? ogImageMatch[1].replace(/&amp;/g, '&') : undefined;
        const hasVideo = !!ogVideoMatch;

        if (ogImage || hasVideo) {
          return NextResponse.json({
            title: ogTitle,
            thumbnail: ogImage,
            duration: '',
            qualities: [],
          });
        }
      } catch (fbErr) {
        console.error('Facebook metadata scrape failed:', fbErr);
      }
    }

    if (errMsg.includes('Sign in to confirm your age')) {
      errMsg = 'Age-restricted video. Please paste your YouTube cookies in the Settings page to authenticate.';
    }
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }
}
