export interface FacebookResult {
  success: boolean;
  title: string;
  thumbnail?: string;
  videoUrl?: string;
  imageUrl?: string;
  imageUrls?: string[];   // All images found (album support)
  isVideo: boolean;
  error?: string;
}

/**
 * Fetch and extract Facebook media from any Facebook post, reel, watch, or share link.
 * Supports single images, photo albums (multiple images), and videos.
 */
export async function getFacebookMedia(url: string): Promise<FacebookResult> {
  const userAgents = [
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    'Twitterbot/1.0',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1'
  ];

let bestResult: FacebookResult | null = null;

  try {
    const puppeteerResult = await getPuppeteerFacebookMedia(url);
    if (puppeteerResult.success) {
      return puppeteerResult;
    }
  } catch (err: any) {
    console.warn("Puppeteer scraper failed:", err);
    try {
      const fs = (await import('fs')).default;
      fs.writeFileSync('C:\\Users\\setup\\Videos\\Websites\\Done\\Media-Downloader\\fb-puppeteer-err.txt', err ? err.stack || err.toString() : "Unknown error");
    } catch (e) {}
  }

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

      let primaryImageUrl = ogImageMatch ? ogImageMatch[1].replace(/&amp;/g, '&') : undefined;

      // Also check for scontent images if og:image wasn't found
      if (!primaryImageUrl) {
        const scontentMatch = html.match(/https:\/\/scontent[^"'\s\\]+\.(?:jpg|png|webp)[^"'\s\\]*/);
        if (scontentMatch) {
          primaryImageUrl = scontentMatch[0].replace(/\\/g, '').replace(/&amp;/g, '&');
        }
      }

      if (videoUrl) {
        return {
          success: true,
          title: cleanTitle || 'Facebook Media',
          thumbnail: primaryImageUrl,
          videoUrl,
          imageUrl: primaryImageUrl,
          isVideo: true
        };
      }

      // ── Album / multi-photo support ─────────────────────────────────────────
      // Facebook embeds photo IDs in JSON blobs inside script tags.
      // Strategy 1: collect all unique scontent CDN image URLs from the HTML.
      const allScontentUrls: string[] = [];
      const scontentRegex = /https:\/\/scontent[^"'\s\\]+\.(?:jpg|png|webp)[^"'\s\\]*/g;
      let m: RegExpExecArray | null;
      while ((m = scontentRegex.exec(html)) !== null) {
        const clean = m[0].replace(/\\/g, '').replace(/&amp;/g, '&');
        // Deduplicate and skip tiny thumbnails (profile pics etc.)
        if (!allScontentUrls.includes(clean) && 
            !clean.includes('p200x200') && 
            !clean.includes('p36x36') && 
            !clean.includes('p50x50') && 
            !clean.includes('p75x75') && 
            !clean.includes('p100x100') && 
            !clean.includes('p160x160') &&
            !clean.includes('p40x40')) {
          allScontentUrls.push(clean);
        }
      }

      const allImageUrls: string[] = allScontentUrls.length > 0
        ? allScontentUrls
        : primaryImageUrl
          ? [primaryImageUrl]
          : [];

      if (allImageUrls.length > 1) {
        return {
          success: true,
          title: cleanTitle || 'Facebook Media',
          thumbnail: allImageUrls[0],
          imageUrl: allImageUrls[0],
          imageUrls: allImageUrls,
          isVideo: false
        };
      } else if (allImageUrls.length === 1) {
        if (!bestResult) {
          bestResult = {
            success: true,
            title: cleanTitle || 'Facebook Media',
            thumbnail: allImageUrls[0],
            imageUrl: allImageUrls[0],
            imageUrls: allImageUrls,
            isVideo: false
          };
        }
      }

      // Last resort: single og:image
      if (primaryImageUrl && !bestResult) {
        bestResult = {
          success: true,
          title: cleanTitle || 'Facebook Media',
          thumbnail: primaryImageUrl,
          imageUrl: primaryImageUrl,
          imageUrls: [primaryImageUrl],
          isVideo: false
        };
      }
    } catch (e) {
      console.warn(`Facebook scraper with UA ${ua} failed:`, e);
    }
  }

  if (bestResult) return bestResult;

  return {
    success: false,
    title: 'Facebook Post',
    isVideo: false,
    error: 'Could not fetch media from this Facebook post'
  };
}

async function getPuppeteerFacebookMedia(url: string): Promise<FacebookResult> {
  let browser = null;
  try {
    const puppeteer = (await import('puppeteer')).default;
    browser = await puppeteer.launch({
      headless: 'new',
      args: ['--no-sandbox', '--disable-setuid-sandbox']
    });
    const page = await browser.newPage();
    
    // 1. Fetch main page with Googlebot UA to get all media IDs via lookaside URLs
    await page.setUserAgent('Mozilla/5.0 (Linux; Android 6.0.1; Nexus 5X Build/MMB29P) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.6099.109 Mobile Safari/537.36 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)');
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 30000 });
    
    const html = await page.content();
    const title = await page.title();
    
    const cleanTitle = title
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#039;/g, "'")
      .replace(/&#x27;/g, "'")
      .replace(/&#xb7;/g, '·')
      .replace(/ \| Facebook$/i, '')
      .trim();

    // Check for lookaside crawler media IDs
    const srcs = [...html.matchAll(/src="([^"]+)"/g)].map(m => m[1]);
    const lookaside = srcs.filter(s => s.includes('lookaside.fbsbx.com/lookaside/crawler/media/?media_id='));
    const uniqueLookaside = [...new Set(lookaside)];
    
    const mediaIds = uniqueLookaside.map(u => {
      const match = u.match(/media_id=(\d+)/);
      return match ? match[1] : null;
    }).filter(Boolean);
    
    // Also look for scontent URLs just in case (fallback)
    const allScontentUrls: string[] = [];
    const scontentRegex = /https:(?:\\\\\/\\\\\/|\/\/)scontent[^"'\s\\]+\.(?:jpg|png|webp)[^"'\s\\]*/g;
    let m: RegExpExecArray | null;
    while ((m = scontentRegex.exec(html)) !== null) {
      const clean = m[0].replace(/\\/g, '').replace(/&amp;/g, '&');
      if (!allScontentUrls.includes(clean) && 
          !clean.includes('p200x200') && 
          !clean.includes('p36x36') && 
          !clean.includes('p50x50') && 
          !clean.includes('p75x75') && 
          !clean.includes('p100x100') && 
          !clean.includes('p160x160')) {
        allScontentUrls.push(clean);
      }
    }
    
    // 2. Fetch photo.php for each media ID using Desktop UA
    if (mediaIds.length > 0) {
      const desktopPage = await browser.newPage();
      await desktopPage.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
      
      // Limit to 40 images to avoid taking too long
      const idsToFetch = mediaIds.slice(0, 40);
      for (const id of idsToFetch) {
        try {
          await desktopPage.goto(`https://www.facebook.com/photo.php?fbid=${id}`, { waitUntil: 'domcontentloaded', timeout: 10000 });
          const photoHtml = await desktopPage.content();
          const photoMatch = photoHtml.match(/https:(?:\\\\\/\\\\\/|\/\/)scontent[^"'\s\\]+\.(?:jpg|png|webp)[^"'\s\\]*/g);
          
          if (photoMatch) {
            for (const pm of photoMatch) {
              const clean = pm.replace(/\\/g, '').replace(/&amp;/g, '&');
              if (!allScontentUrls.includes(clean) && 
                  !clean.includes('p200x200') && 
                  !clean.includes('p36x36') && 
                  !clean.includes('p50x50') && 
                  !clean.includes('p75x75') && 
                  !clean.includes('p100x100') && 
                  !clean.includes('p160x160')) {
                allScontentUrls.push(clean);
                break; // Only grab one high-res image per media ID
              }
            }
          }
        } catch (e) {
          console.warn(`Could not fetch photo page for ID ${id}`, e);
        }
      }
    }
    
    const allImageUrls = allScontentUrls;
    
    if (allImageUrls.length > 0) {
      return {
        success: true,
        title: cleanTitle || 'Facebook Media',
        thumbnail: allImageUrls[0],
        imageUrl: allImageUrls[0],
        imageUrls: allImageUrls,
        isVideo: false
      };
    }
    
  } catch (err: any) {
    console.error("Puppeteer internal error:", err);
  } finally {
    if (browser) await browser.close();
  }
  
  return { success: false, title: '', isVideo: false };
}
