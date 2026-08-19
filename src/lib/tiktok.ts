import { join } from 'path';
import fs from 'fs';
import youtubedl from 'youtube-dl-exec';

export interface TikTokResult {
  success: boolean;
  isPhoto: boolean;
  title: string;
  thumbnail?: string;
  images: string[];
  videoUrl?: string;
  audioUrl?: string;
  author?: string;
  error?: string;
}

/**
 * Clean and resolve short TikTok URLs (vm.tiktok.com, vt.tiktok.com)
 */
export async function resolveTikTokUrl(url: string): Promise<string> {
  try {
    if (url.includes('vm.tiktok.com') || url.includes('vt.tiktok.com') || url.includes('/t/')) {
      const res = await fetch(url, {
        method: 'HEAD',
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
        }
      });
      return res.url || url;
    }
  } catch (e) {}
  return url;
}

/**
 * Extract photos and metadata from a TikTok URL using multiple fallback methods
 */
export async function getTikTokMedia(rawUrl: string): Promise<TikTokResult> {
  const url = await resolveTikTokUrl(rawUrl);

  // 1. Try TikWM API
  try {
    const formData = new URLSearchParams();
    formData.append('url', url);
    formData.append('count', '12');
    formData.append('cursor', '0');
    formData.append('web', '1');
    formData.append('hd', '1');

    const res = await fetch('https://www.tikwm.com/api/', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Referer': 'https://www.tikwm.com/'
      },
      body: formData.toString()
    });

    if (res.ok) {
      const json = await res.json();
      if (json.code === 0 && json.data) {
        const data = json.data;
        const images: string[] = data.images && Array.isArray(data.images) && data.images.length > 0
          ? data.images
          : [];

        const isPhoto = images.length > 0 || url.includes('/photo/');
        const title = data.title || 'TikTok Post';
        const thumbnail = data.cover || (images.length > 0 ? images[0] : undefined);
        const videoUrl = data.play || data.hdplay;
        const audioUrl = data.music;
        const author = data.author?.nickname || data.author?.unique_id;

        return {
          success: true,
          isPhoto,
          title,
          thumbnail,
          images: isPhoto && images.length === 0 && thumbnail ? [thumbnail] : images,
          videoUrl,
          audioUrl,
          author
        };
      }
    }
  } catch (err) {
    console.warn('TikWM API failed for TikTok URL:', err);
  }

  // 2. Try LoveTik API fallback
  try {
    const formData = new URLSearchParams();
    formData.append('query', url);

    const res = await fetch('https://lovetik.com/api/ajax/search', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
      },
      body: formData.toString()
    });

    if (res.ok) {
      const json = await res.json();
      if (json.status === 'ok') {
        const title = json.desc || 'TikTok Post';
        const thumbnail = json.cover;
        const links: any[] = json.links || [];

        // Check if there are photo links
        const photoLinks = links.filter((l: any) => l.t === 'photo' || l.a === 'photo' || l.ft === 'photo');
        const images: string[] = photoLinks.map((l: any) => l.a || l.url || l.link).filter(Boolean);

        const isPhoto = images.length > 0 || url.includes('/photo/');
        const videoLink = links.find((l: any) => l.t === 'nowatermark' || l.t === 'watermark')?.a;
        const audioLink = links.find((l: any) => l.t === 'audio')?.a;

        return {
          success: true,
          isPhoto,
          title,
          thumbnail,
          images: isPhoto && images.length === 0 && thumbnail ? [thumbnail] : images,
          videoUrl: videoLink,
          audioUrl: audioLink,
          author: json.author
        };
      }
    }
  } catch (err) {
    console.warn('LoveTik API failed for TikTok URL:', err);
  }

  // 3. Try yt-dlp Native Extraction
  try {
    const options: any = {
      dumpSingleJson: true,
      noWarnings: true,
      ignoreErrors: true,
      noCheckCertificates: true,
    };

    const ttCookiesPath = join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'tiktok_cookies.txt');
    if (fs.existsSync(ttCookiesPath)) {
      options.cookies = ttCookiesPath;
    }

    const info = await youtubedl(url, options) as any;
    if (info) {
      const title = info.title || info.description || 'TikTok Post';
      const thumbnail = info.thumbnail || (info.thumbnails?.length > 0 ? info.thumbnails[0].url : undefined);
      
      // In yt-dlp, TikTok photo entries can be in info.entries or info.formats or thumbnails
      let images: string[] = [];
      if (info.entries && Array.isArray(info.entries)) {
        images = info.entries.map((e: any) => e.url || e.thumbnail).filter(Boolean);
      } else if (info.thumbnails && info.thumbnails.length > 1) {
        images = info.thumbnails.map((t: any) => t.url).filter(Boolean);
      }

      const isPhoto = images.length > 0 || url.includes('/photo/') || (!info.formats || info.formats.length === 0);

      return {
        success: true,
        isPhoto,
        title,
        thumbnail,
        images: isPhoto && images.length === 0 && thumbnail ? [thumbnail] : images,
        author: info.uploader || info.channel
      };
    }
  } catch (err) {
    console.warn('yt-dlp TikTok extraction failed:', err);
  }

  return {
    success: false,
    isPhoto: url.includes('/photo/'),
    title: 'TikTok Media',
    images: [],
    error: 'Failed to extract TikTok media'
  };
}
