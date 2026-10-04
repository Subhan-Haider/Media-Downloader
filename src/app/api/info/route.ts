import { NextResponse } from 'next/server';
import youtubedl from 'youtube-dl-exec';
import { notifyDiscord, getIp, getCountry, getUserAgent } from '@/lib/discord';
import fs from 'fs';
import { join } from 'path';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const url = searchParams.get('url');

  if (!url) {
    return NextResponse.json({ error: 'Invalid URL' }, { status: 400 });
  }

  // 🔔 Discord: URL lookup notification
  notifyDiscord({
    event: 'url_lookup',
    title: url.substring(0, 100),
    url,
    id: 'lookup',
    visitorIp: getIp(request),
    visitorCountry: getCountry(request),
    visitorDevice: getUserAgent(request),
  }).catch(() => {});

  try {
    // Check for direct image URLs (Reddit, Imgur, or direct extensions)
    if (url.match(/\.(jpg|jpeg|png|webp|gif|avif)(\?.*)?$/i) || url.includes('preview.redd.it') || url.includes('i.redd.it')) {
      return NextResponse.json({
        title: 'Image File',
        thumbnail: url,
        duration: null,
        formats: [{
          itag: 'direct_image',
          qualityLabel: 'Original Image',
          hasVideo: false,
          hasAudio: false,
          container: url.match(/\.png/i) ? 'png' : url.match(/\.webp/i) ? 'webp' : 'jpg',
          contentLength: 0
        }],
      });
    }

    if (url.includes('facebook.com') || url.includes('fb.watch')) {
      try {
        const { getFacebookMedia } = await import('@/lib/facebook');
        const fbData = await getFacebookMedia(url);
        if (fbData.success) {
          if (fbData.isVideo && fbData.videoUrl) {
            return NextResponse.json({
              title: fbData.title || 'Facebook Video',
              thumbnail: fbData.thumbnail,
              duration: null,
              formats: [{
                itag: 'direct_video',
                qualityLabel: 'HD Video (MP4)',
                hasVideo: true,
                hasAudio: true,
                container: 'mp4',
                contentLength: 0,
              }],
            });
          }

          const allImages = fbData.imageUrls && fbData.imageUrls.length > 0
            ? fbData.imageUrls
            : fbData.imageUrl
              ? [fbData.imageUrl]
              : [];

          if (allImages.length > 1) {
            return NextResponse.json({
              isPlaylist: true,
              title: fbData.title || 'Facebook Album',
              entries: allImages.map((imgUrl, idx) => ({
                title: `${fbData.title || 'Facebook Photo'} (${idx + 1}/${allImages.length})`,
                url: imgUrl,
                duration: null,
              })),
            });
          } else if (allImages.length === 1) {
            return NextResponse.json({
              title: fbData.title || 'Facebook Image',
              thumbnail: allImages[0],
              duration: null,
              formats: [{
                itag: 'direct_image',
                qualityLabel: 'High-Res Facebook Image',
                hasVideo: false,
                hasAudio: false,
                container: allImages[0].match(/\.png/i) ? 'png' : 'jpg',
                contentLength: 0
              }],
            });
          }
        }

        if (fbData.error) {
          return NextResponse.json({ error: fbData.error }, { status: 403 });
        }
      } catch (e) {
        console.error('Facebook info error:', e);
      }
    }

    const options: any = {
      dumpSingleJson: true,
      noWarnings: true,
      ignoreErrors: true,
      format: 'all',
      noCheckCertificates: true,
      youtubeSkipDashManifest: true,
      flatPlaylist: true,
      jsRuntimes: `node:"${process.execPath}"`
    };

    const isYouTube = url.includes('youtube.com') || url.includes('youtu.be');
    
    const ytCookiesPathAbs = join(process.cwd(), 'data', 'youtube_cookies.txt');
    const ytCookiesPathRel = 'data/youtube_cookies.txt';

    let info: any;
    try {
      info = await youtubedl(url, options) as any;
    } catch (e: any) {
      if (isYouTube && fs.existsSync(ytCookiesPathAbs)) {
        options.cookies = ytCookiesPathRel;
        info = await youtubedl(url, options) as any;
      } else {
        throw e;
      }
    }

    if (isYouTube && (!info.formats || info.formats.length === 0) && (!info.entries || info.entries.length === 0) && !options.cookies && fs.existsSync(ytCookiesPathAbs)) {
      options.cookies = ytCookiesPathRel;
      info = await youtubedl(url, options) as any;
    }
    
    if (info._type === 'playlist') {
      // 🔔 Discord: playlist detected
      notifyDiscord({
        event: 'playlist_detected',
        title: info.title || 'Playlist',
        url,
        id: 'playlist',
        thumbnail: info.thumbnails?.[0]?.url,
        playlistCount: info.entries?.length || 0,
        visitorIp: getIp(request),
        visitorDevice: getUserAgent(request),
        visitorCountry: getCountry(request),
      }).catch(() => {});

      return NextResponse.json({
        isPlaylist: true,
        title: info.title,
        entries: info.entries?.map((entry: any) => ({
          title: entry.title,
          url: entry.url,
          duration: entry.duration,
        })).filter((e: any) => e.url) || [],
      });
    }

    // Extract formats and filter
    const formats = info.formats
      ?.filter((format: any) => format.vcodec !== 'none' || format.acodec !== 'none')
      .map((format: any) => ({
        itag: format.format_id,
        qualityLabel: format.format_note || (format.height ? `${format.height}p` : 'Audio Only'),
        hasVideo: format.vcodec !== 'none',
        hasAudio: format.acodec !== 'none',
        container: format.ext,
        contentLength: format.filesize || format.filesize_approx || 0,
      })) || [];

    return NextResponse.json({
      title: info.title,
      thumbnail: info.thumbnail,
      duration: info.duration, // duration in seconds
      formats,
    });
  } catch (error: any) {
    let errMsg: string = error?.message || error?.stderr || String(error);
    
    if ((url.includes('twitter.com') || url.includes('x.com')) && errMsg.toLowerCase().includes('no video')) {
      try {
        const urlObj = new URL(url);
        const pathParts = urlObj.pathname.split('/');
        const statusIndex = pathParts.indexOf('status');
        if (statusIndex !== -1 && pathParts.length > statusIndex + 1) {
          const tweetId = pathParts[statusIndex + 1].split('?')[0];
          const res = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&token=1`);
          if (res.ok) {
            const data = await res.json();
            if (data && data.photos && data.photos.length > 0) {
              return NextResponse.json({
                title: data.text ? data.text.substring(0, 100) + '...' : 'Twitter Image',
                thumbnail: data.photos[0].url,
                duration: null,
                formats: [{
                  itag: 'image',
                  qualityLabel: 'High-Res Image (JPG)',
                  hasVideo: false,
                  hasAudio: false,
                  container: 'jpg',
                  contentLength: 0
                }],
              });
            }
          }
        }
      } catch (e) {}
    }

    if (url.includes('reddit.com') && (errMsg.toLowerCase().includes('no video') || errMsg.includes('429'))) {
      try {
        const redirectRes = await fetch(url, { method: 'HEAD' });
        const finalUrlObj = new URL(redirectRes.url);
        const embedUrl = 'https://embed.reddit.com' + finalUrlObj.pathname;
        const res = await fetch(embedUrl);
        if (res.ok) {
          const html = await res.text();
          const match = html.match(/https:\/\/(preview|i)\.redd\.it\/[a-zA-Z0-9_-]+\.(?:jpg|png|webp|gif)(?:\?[^"'\s\\]+)?/);
          
          if (match) {
            const imageUrl = match[0].replace(/&amp;/g, '&');
            return NextResponse.json({
              title: 'Reddit Image',
              thumbnail: imageUrl,
              duration: null,
              formats: [{
                itag: 'reddit_image', // Custom itag
                qualityLabel: 'High-Res Reddit Image',
                hasVideo: false,
                hasAudio: false,
                container: imageUrl.match(/\.png/i) ? 'png' : 'jpg',
                contentLength: 0
              }],
            });
          }
        }
      } catch (e) {}
    }

    console.error('Error fetching video info:', error.stderr || error);
    errMsg = error.stderr || error.message || String(error);
    if (errMsg.includes('Sign in to confirm your age')) {
      errMsg = 'Age-restricted video. Please paste your YouTube cookies in the Settings page to authenticate.';
    }
    return NextResponse.json({ error: errMsg }, { status: 500 });
  }
}
