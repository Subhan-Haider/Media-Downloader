export interface BoyFriendTVResult {
  success: boolean;
  title: string;
  thumbnail?: string;
  videoUrl?: string;
  isVideo: boolean;
  error?: string;
}

/**
 * Fetch and extract BoyFriendTV media from a video URL.
 */
export async function getBoyFriendTVMedia(url: string): Promise<BoyFriendTVResult> {
  const userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';
  
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': userAgent,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9'
      }
    });

    if (!res.ok) {
      return { success: false, title: 'BoyFriendTV Video', isVideo: false, error: 'Failed to load page.' };
    }

    const html = await res.text();
    
    const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
    let title = titleMatch ? titleMatch[1].replace(' | BoyFriendTV', '').trim() : 'BoyFriendTV Video';

    // The embed url is present in JSON schema or we can construct it if we have the video ID
    let embedUrl = '';
    const embedMatch = html.match(/https:\/\/www\.boyfriendtv\.com\/embed\/[^"']+/);
    if (embedMatch) {
      embedUrl = embedMatch[0];
    } else {
      // Try to construct embed from URL
      // https://www.boyfriendtv.com/videos/1660979/animation-goonshack-by-barayot/
      const urlObj = new URL(url);
      const parts = urlObj.pathname.split('/').filter(Boolean);
      if (parts[0] === 'videos' && parts[1]) {
        embedUrl = `https://www.boyfriendtv.com/embed/${parts[1]}/`;
      }
    }

    if (!embedUrl) {
       return { success: false, title, isVideo: false, error: 'Could not find embed URL.' };
    }

    const embedRes = await fetch(embedUrl, {
      headers: { 'User-Agent': userAgent }
    });

    if (!embedRes.ok) {
       return { success: false, title, isVideo: false, error: 'Failed to load embed page.' };
    }

    const embedHtml = await embedRes.text();
    
    // Parse playerConfig
    const configMatch = embedHtml.match(/var playerConfig = (\{[^]+?\});/);
    if (configMatch) {
      try {
        // Evaluate the object or extract hlsAuto via regex since it's not strict JSON
        const configStr = configMatch[1];
        const hlsMatch = configStr.match(/"hlsAuto"\s*:\s*"([^"]+)"/);
        const posterMatch = configStr.match(/poster\s*:\s*['"]([^'"]+)['"]/);

        let videoUrl = hlsMatch ? hlsMatch[1].replace(/\\/g, '') : undefined;
        let thumbnail = posterMatch ? posterMatch[1].replace(/\\/g, '') : undefined;

        if (videoUrl) {
          return {
            success: true,
            title,
            thumbnail,
            videoUrl,
            isVideo: true
          };
        }
      } catch (e) {
        console.error('Failed to parse playerConfig:', e);
      }
    }

  } catch (e) {
    console.error(`BoyFriendTV scraper failed:`, e);
  }

  return {
    success: false,
    title: 'BoyFriendTV Video',
    isVideo: false,
    error: 'Could not fetch media from this BoyFriendTV post'
  };
}
