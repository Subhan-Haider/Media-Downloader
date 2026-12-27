import { instagramEmbed, instagramImages } from '@/lib/instagram';
import { NextResponse } from 'next/server';
import youtubedl from 'youtube-dl-exec';
import { join } from 'path';
import fs from 'fs';
import { readDB } from '@/lib/db';

export async function POST(request: Request) {
  const { url, browserAuth } = await request.json();

  if (!url) {
    return NextResponse.json({ error: 'URL is required' }, { status: 400 });
  }

  const db = readDB();
  const proxyUrl = db.settings?.proxyUrl;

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

    if (isInstagram && !info?.formats?.length) {
      const video = info?.entries?.find((entry: any) => entry?.formats?.some(
        (f: any) => f.vcodec !== 'none' && (f.height || f.vcodec)
      ));
      if (!video) throw new Error('No video formats found');
      info = video;
    }
    if (!info?.formats) {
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

    const audioOnly = info.formats.some((f: any) => f.acodec && f.acodec !== 'none') &&
      info.formats.every((f: any) => f.vcodec === 'none');
    if (isYouTube && !audioOnly && qualities.length === 0) {
      throw new Error('Age-restricted video or blocked by YouTube. Please update your YouTube cookies in the Settings page. Current cookies might be expired.');
    }

    const realTitle = info.title || info.description || info.fulltitle || 'Unknown Video';
    const realThumbnail = info.thumbnail || (info.thumbnails && info.thumbnails.length > 0 ? info.thumbnails[0].url : undefined);

    return NextResponse.json({ 
      title: realTitle.length > 100 ? realTitle.substring(0, 100) + '...' : realTitle,
      thumbnail: realThumbnail,
      duration: info.duration,
      mediaType: audioOnly ? 'audio' : 'video',
      qualities 
    });
  } catch (error: any) {
    let errMsg = error.message || String(error);
    
    // Fallback for Instagram images (yt-dlp fails with "No video formats found")
    if (url.includes('instagram.com')) {
      const noVideo = /there is no video in this post|only photos|image post/i.test(errMsg);
      const embed = await instagramEmbed(url);
      if (embed || noVideo) {
        return NextResponse.json({
          title: 'Instagram post',
          thumbnail: embed?.image,
          isPhoto: noVideo || !/\/reels?\//.test(new URL(url).pathname),
          qualities: [],
        });
      }
      const images = await instagramImages(url, browserAuth, proxyUrl);
      if (images.length) {
        return NextResponse.json({
          title: 'Instagram post', thumbnail: images[0], isPhoto: true,
          photoCount: images.length, qualities: [],
        });
      }
    }

    // Fallback for Facebook posts / share links / reels / videos
    if (url.includes('facebook.com') || url.includes('fb.watch')) {
      try {
        const { getFacebookMedia } = await import('@/lib/facebook');
        const fbData = await getFacebookMedia(url);
        if (fbData.success) {
          return NextResponse.json({
            title: fbData.title,
            thumbnail: fbData.thumbnail,
            duration: '',
            qualities: fbData.isVideo ? ['720'] : [],
            isPhoto: !fbData.isVideo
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
