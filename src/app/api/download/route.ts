import { NextResponse } from 'next/server';
import youtubedl from 'youtube-dl-exec';
import ffmpegStatic from 'ffmpeg-static';
import { tmpdir } from 'os';
import { join } from 'path';
import { createReadStream } from 'fs';
import { stat, unlink } from 'fs/promises';
import { randomBytes } from 'crypto';
import ytdlCore from '@distube/ytdl-core';
import { spawn } from 'child_process';

export const maxDuration = 300; // 5 minutes

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const url = searchParams.get('url');
  const itag = searchParams.get('itag');
  const title = searchParams.get('title') || 'video';
  const mergeAudio = searchParams.get('mergeAudio') === 'true';
  const extractAudio = searchParams.get('extractAudio') === 'true';
  const embedSubs = searchParams.get('embedSubs') === 'true';
  const id = searchParams.get('id');

  if (!url || !itag) {
    return NextResponse.json({ error: 'Invalid URL or missing format parameter' }, { status: 400 });
  }

  const safeTitle = encodeURIComponent(title.replace(/[/\\?%*:|"<>]/g, '-'));

  try {
    // If it's a direct image URL (CDN, reddit, lookaside, etc.)
    const isDirectImageUrl = url.match(/\.(jpg|jpeg|png|webp|gif|avif)(\?.*)?$/i) ||
      url.includes('preview.redd.it') ||
      url.includes('i.redd.it') ||
      url.includes('scontent') ||
      url.includes('lookaside');

    if (isDirectImageUrl || (itag === 'direct_image' && !url.includes('facebook.com') && !url.includes('fb.watch'))) {
      const imageRes = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)'
        }
      });
      const rawType = (imageRes.headers.get('content-type') || '').toLowerCase();
      if (imageRes.ok && imageRes.body && !rawType.includes('text/html')) {
        const ext = url.match(/\.png/i) ? 'png' : url.match(/\.webp/i) ? 'webp' : 'jpg';
        const headers = new Headers();
        headers.set('Content-Type', rawType || (ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg'));
        headers.set('Content-Disposition', `attachment; filename="${safeTitle}.${ext}"`);
        return new NextResponse(imageRes.body as any, { headers });
      }
      throw new Error('The image URL did not return an image (the source may require login).');
    }

    if (itag === 'direct_video' && !url.includes('facebook.com') && !url.includes('fb.watch')) {
      const videoRes = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });
      if (videoRes.ok && videoRes.body) {
        const headers = new Headers();
        headers.set('Content-Type', 'video/mp4');
        headers.set('Content-Disposition', `attachment; filename="${safeTitle}.mp4"`);
        return new NextResponse(videoRes.body as any, { headers });
      }
      throw new Error('Failed to download direct video');
    }

    // Facebook post or media
    if ((url.includes('facebook.com') || url.includes('fb.watch')) && (itag === 'facebook_image' || itag === 'direct_image' || itag === 'direct_video')) {
      const { getFacebookMedia } = await import('@/lib/facebook');
      const fbData = await getFacebookMedia(url);

      if (itag === 'direct_video' || fbData.videoUrl) {
        const targetVid = fbData.videoUrl;
        if (targetVid) {
          const videoRes = await fetch(targetVid, {
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' }
          });
          if (videoRes.ok && videoRes.body) {
            const headers = new Headers();
            headers.set('Content-Type', 'video/mp4');
            headers.set('Content-Disposition', `attachment; filename="${safeTitle}.mp4"`);
            return new NextResponse(videoRes.body as any, { headers });
          }
        }
      }

      const targetImg = fbData.imageUrl || (fbData.imageUrls && fbData.imageUrls[0]);

      if (targetImg) {
        const imageRes = await fetch(targetImg, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)' }
        });
        const rawType = (imageRes.headers.get('content-type') || '').toLowerCase();
        if (imageRes.ok && imageRes.body && rawType.startsWith('image/')) {
          const ext = rawType.includes('png') ? 'png' : rawType.includes('webp') ? 'webp' : 'jpg';
          const headers = new Headers();
          headers.set('Content-Type', rawType);
          headers.set('Content-Disposition', `attachment; filename="${safeTitle}.${ext}"`);
          return new NextResponse(imageRes.body as any, { headers });
        }
      }
      throw new Error(fbData.error || 'Failed to fetch Facebook media');
    }

    if (itag === 'image' && (url.includes('twitter.com') || url.includes('x.com'))) {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/');
      const statusIndex = pathParts.indexOf('status');
      if (statusIndex !== -1 && pathParts.length > statusIndex + 1) {
        const tweetId = pathParts[statusIndex + 1].split('?')[0];
        const res = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${tweetId}&token=1`);
        if (res.ok) {
          const data = await res.json();
          if (data && data.photos && data.photos.length > 0) {
            const imageUrl = data.photos[0].url;
            const imageRes = await fetch(imageUrl);
            if (imageRes.ok && imageRes.body) {
              const headers = new Headers(imageRes.headers);
              headers.set('Content-Disposition', `attachment; filename="${safeTitle}.jpg"`);
              return new NextResponse(imageRes.body as any, { headers });
            }
          }
        }
      }
      throw new Error('Failed to fetch Twitter image');
    }

    // If itag is 'best', mergeAudio is true, or extractAudio is true, we use temp file
    if (itag === 'best' || mergeAudio || extractAudio) {
      const tempId = id || randomBytes(16).toString('hex');
      const containerExt = extractAudio ? 'mp3' : (searchParams.get('ext') || 'mp4');
      const tempPath = join(tmpdir(), `${tempId}.${containerExt}`);
      const progressPath = join(tmpdir(), `${tempId}.json`);
      
      console.log(`Downloading best quality to ${tempPath}...`);
      
      const formatString = extractAudio 
        ? 'bestaudio'
        : itag === 'best' 
          ? 'bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best'
          : `${itag}+bestaudio[ext=m4a]/${itag}`;

      const os = require('os');
      const fs = require('fs');
      const platform = os.platform();
      const ffmpegPath = join(/*turbopackIgnore: true*/ process.cwd(), 'node_modules', 'ffmpeg-static', 'ffmpeg' + (platform === 'win32' ? '.exe' : ''));

      const options: any = {
        f: formatString,
        o: tempPath.replace(`.${containerExt}`, '.%(ext)s'),
        noWarnings: true,
        noCheckCertificates: true,
      };

      if (fs.existsSync(ffmpegPath)) {
        options.ffmpegLocation = ffmpegPath;
      }

      if (extractAudio) {
        options.extractAudio = true;
        options.audioFormat = 'mp3';
      } else {
        options.mergeOutputFormat = containerExt;
      }

      if (embedSubs) {
        options.writeAutoSubs = true;
        options.embedSubs = true;
      }

      // Download and merge to temp file
      const subprocess = youtubedl.exec(url, options);

      // Track progress
      if (subprocess.stdout) {
        subprocess.stdout.on('data', (data: Buffer) => {
          const text = data.toString();
          const match = text.match(/\[download\]\s+([\d\.]+%) /);
          if (match) {
            require('fs').writeFileSync(progressPath, JSON.stringify({ progress: `Downloading ${match[1]}...` }));
          } else if (text.includes('Merging formats into')) {
            require('fs').writeFileSync(progressPath, JSON.stringify({ progress: 'Merging Video & Audio...' }));
          } else if (text.includes('Extracting audio')) {
            require('fs').writeFileSync(progressPath, JSON.stringify({ progress: 'Converting to MP3...' }));
          } else if (text.includes('Embedding subtitles')) {
            require('fs').writeFileSync(progressPath, JSON.stringify({ progress: 'Embedding Subtitles...' }));
          }
        });
      }

      try {
        await subprocess;
      } catch (err: any) {
        console.error('yt-dlp execution failed:', err);
        require('fs').writeFileSync(progressPath, JSON.stringify({ error: err.message || 'Download failed' }));
        throw err;
      }

      console.log(`Download complete! Streaming ${tempPath}...`);
      const fileStats = await stat(tempPath);
      const fileStream = createReadStream(tempPath);
      
      const readableStream = new ReadableStream({
        start(controller) {
          fileStream.on('data', (chunk) => controller.enqueue(chunk));
          fileStream.on('end', () => {
            controller.close();
            unlink(tempPath).catch(console.error); // cleanup
          });
          fileStream.on('error', (err) => {
            controller.error(err);
            unlink(tempPath).catch(console.error);
          });
        },
        cancel() {
          fileStream.destroy();
          unlink(tempPath).catch(console.error);
        }
      });

      return new NextResponse(readableStream as any, {
        headers: {
          'Content-Disposition': `attachment; filename="${safeTitle}.${containerExt}"`,
          'Content-Type': `video/${containerExt}`,
          'Content-Length': fileStats.size.toString(),
        },
      });
    }

    // Original streaming logic for single formats
    const subprocess = youtubedl.exec(url, {
      f: itag,
      o: '-', // output to stdout
      noWarnings: true,
      noCallHome: true,
      noCheckCertificates: true,
    } as any);
    
    // Convert Node.js readable stream to Web API ReadableStream
    const readableStream = new ReadableStream({
      start(controller) {
        if (subprocess.stdout) {
          subprocess.stdout.on('data', (chunk) => controller.enqueue(chunk));
          subprocess.stdout.on('end', () => controller.close());
          subprocess.stdout.on('error', (err) => controller.error(err));
        } else {
          controller.error(new Error('Failed to get stdout from youtube-dl'));
        }
      },
      cancel() {
        subprocess.kill('SIGKILL');
      }
    });

    const container = searchParams.get('ext') || 'mp4';
    const filename = `${safeTitle}.${container}`;

    return new NextResponse(readableStream as any, {
      headers: {
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Type': 'application/octet-stream', // Generic fallback
      },
    });

  } catch (error: any) {
    console.error('Error in download route:', error);
    return NextResponse.json({ error: error.message || String(error) }, { status: 500 });
  }
}

