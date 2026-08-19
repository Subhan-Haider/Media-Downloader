export interface FacebookResult {
  success: boolean;
  title: string;
  thumbnail?: string;
  videoUrl?: string;
  imageUrl?: string;
  isVideo: boolean;
  error?: string;
}

/**
 * Fetch and extract Facebook media from any Facebook post, reel, watch, or share link.
 */
export async function getFacebookMedia(url: string): Promise<FacebookResult> {
  const userAgents = [
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    'Twitterbot/1.0',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1'
  ];

  for (const ua of userAgents) {
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        headers: {
          'User-Agent': ua,
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9'
        }
      });

      if (!res.ok) continue;

      const html = await res.text();
      if (!html || html.length < 500) continue;

      const ogVideoMatch = html.match(/<meta\s+property="og:video(?::url)?"\s+content="([^"]+)"/i)
        || html.match(/<meta\s+content="([^"]+)"\s+property="og:video(?::url)?"/i)
        || html.match(/property="og:video(?::url)?"\s+content="([^"]+)"/i);

      const ogImageMatch = html.match(/<meta\s+property="og:image(?::url)?"\s+content="([^"]+)"/i)
        || html.match(/<meta\s+content="([^"]+)"\s+property="og:image(?::url)?"/i)
        || html.match(/property="og:image(?::url)?"\s+content="([^"]+)"/i);

      const ogTitleMatch = html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i)
        || html.match(/<meta\s+content="([^"]+)"\s+property="og:title"/i)
        || html.match(/<title>([^<]+)<\/title>/i);

      // Playable HD / SD stream in scripts
      const hdMatch = html.match(/"playable_url_quality_hd":\s*"([^"]+)"/)
        || html.match(/"browser_native_hd_url":\s*"([^"]+)"/)
        || html.match(/"hd_src":\s*"([^"]+)"/);

      const sdMatch = html.match(/"playable_url":\s*"([^"]+)"/)
        || html.match(/"browser_native_sd_url":\s*"([^"]+)"/)
        || html.match(/"sd_src":\s*"([^"]+)"/);

      const rawTitle = ogTitleMatch ? ogTitleMatch[1] : 'Facebook Post';
      const cleanTitle = rawTitle
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
        .replace(/&#x27;/g, "'")
        .replace(/&#xb7;/g, '·')
        .trim();

      const videoUrl = hdMatch
        ? hdMatch[1].replace(/\\/g, '').replace(/&amp;/g, '&')
        : sdMatch
          ? sdMatch[1].replace(/\\/g, '').replace(/&amp;/g, '&')
          : ogVideoMatch
            ? ogVideoMatch[1].replace(/&amp;/g, '&')
            : undefined;

      let imageUrl = ogImageMatch ? ogImageMatch[1].replace(/&amp;/g, '&') : undefined;

      // Also check for scontent images if og:image wasn't optimal
      if (!imageUrl) {
        const scontentMatch = html.match(/https:\/\/scontent[^"'\s\\]+\.(?:jpg|png|webp)[^"'\s\\]*/);
        if (scontentMatch) {
          imageUrl = scontentMatch[0].replace(/\\/g, '').replace(/&amp;/g, '&');
        }
      }

      if (videoUrl || imageUrl) {
        return {
          success: true,
          title: cleanTitle || 'Facebook Media',
          thumbnail: imageUrl,
          videoUrl,
          imageUrl,
          isVideo: !!videoUrl
        };
      }
    } catch (e) {
      console.warn(`Facebook scraper with UA ${ua} failed:`, e);
    }
  }

  return {
    success: false,
    title: 'Facebook Post',
    isVideo: false,
    error: 'Could not fetch media from this Facebook post'
  };
}
