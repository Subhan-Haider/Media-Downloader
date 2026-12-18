import * as fs from 'fs';
import { join } from 'path';

export interface FacebookResult {
  success: boolean;
  title: string;
  thumbnail?: string;
  videoUrl?: string;
  imageUrl?: string;
  imageUrls?: string[]; // All images found (album support)
  isVideo: boolean;
  error?: string;
}

/**
 * Parse Netscape cookie format or key=value header format into Puppeteer-compatible CookieParams.
 */
function parseFacebookCookies(cookieText: string) {
  const cookies: any[] = [];
  const lines = cookieText.split('\n');

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    // Check Netscape format (tab-separated)
    if (trimmed.includes('\t')) {
      const parts = trimmed.split('\t');
      if (parts.length >= 7) {
        const domain = parts[0].trim();
        const path = parts[2].trim();
        const secure = parts[3].trim().toUpperCase() === 'TRUE';
        const expirationDate = parseInt(parts[4].trim(), 10);
        const name = parts[5].trim();
        const value = parts.slice(6).join('\t').trim();

        if (name && value !== undefined) {
          cookies.push({
            name,
            value,
            domain: domain.startsWith('.') ? domain : `.${domain}`,
            path: path || '/',
            expires: !isNaN(expirationDate) && expirationDate > 0 ? expirationDate : undefined,
            httpOnly: false,
            secure
          });
        }
        continue;
      }
    }

    // Check key=value header format (semicolon-separated)
    if (trimmed.includes('=')) {
      const pairs = trimmed.split(';');
      for (const pair of pairs) {
        const idx = pair.indexOf('=');
        if (idx > -1) {
          const name = pair.substring(0, idx).trim();
          const value = pair.substring(idx + 1).trim();
          if (name && value) {
            cookies.push({
              name,
              value,
              domain: '.facebook.com',
              path: '/',
              secure: true
            });
          }
        }
      }
    }
  }

  return cookies;
}

function loadSavedFacebookCookies(): any[] {
  try {
    const cookiesPath = join(process.cwd(), 'data', 'facebook_cookies.txt');
    if (fs.existsSync(cookiesPath)) {
      const content = fs.readFileSync(cookiesPath, 'utf8');
      if (content.trim()) {
        const parsed = parseFacebookCookies(content);
        if (parsed.length > 0) {
          return parsed;
        }
      }
    }
  } catch (e) {
    console.warn('Failed to load saved Facebook cookies:', e);
  }
  return [];
}

function isBlockedOrLoginTitle(title: string): boolean {
  const t = title.toLowerCase().trim();
  return (
    t === 'error' ||
    t === 'error facebook' ||
    t.includes('log into facebook') ||
    t.includes('log in to facebook') ||
    t.includes('visit facebook to discover posts') ||
    t.includes('facebook - log in or sign up')
  );
}

function isBlockedHtml(html: string): boolean {
  return (
    html.includes("This content isn't available right now") ||
    html.includes('When this happens, it\'s usually because the owner only shared it with a small group') ||
    html.includes('"privacy":true')
  );
}

function isJunkOrAssetUrl(url: string): boolean {
  const u = url.toLowerCase();
  return (
    u.includes('rsrc.php') ||
    u.includes('static.xx.fbcdn.net') ||
    u.includes('emoji.php') ||
    u.includes('.kf') ||
    u.includes('hads-') ||
    u.includes('/hads') ||
    u.includes('blank.gif') ||
    u.includes('spacer.gif') ||
    u.includes('safe_image.php') ||
    u.includes('external.xx.fbcdn.net') ||
    u.includes('p200x200') ||
    u.includes('p160x160') ||
    u.includes('p100x100') ||
    u.includes('p75x75') ||
    u.includes('p50x50') ||
    u.includes('p40x40') ||
    u.includes('p36x36') ||
    u.includes('s40x40') ||
    u.includes('s36x36') ||
    /\/t\d+\.\d+-1\//.test(u) // Profile avatars
  );
}

function extractPhotoId(url: string): string | null {
  // e.g. /796276089_1030199889986580_249704155469930406_n.png
  const m = url.match(/\/(\d+)_(\d+)_\d+_n\./);
  if (m) return m[2];
  const m2 = url.match(/\/(\d+)_\d+_n\./);
  if (m2) return m2[1];
  const m3 = url.match(/media_id=(\d+)/);
  if (m3) return m3[1];
  const m4 = url.match(/[?&](?:fbid|story_fbid)=(\d+)/);
  if (m4) return m4[1];
  const m5 = url.match(/\/photos?\/(?:[^\/]+\/)*?(\d+)/);
  if (m5) return m5[1];
  return null;
}

function deduplicateAndRankImages(urls: string[]): string[] {
  const byPhotoId = new Map<string, string>();
  const others: string[] = [];

  const getScore = (u: string) => {
    let score = 0;
    if (u.includes('2048')) score += 2000;
    if (u.includes('1536')) score += 1500;
    if (u.includes('1080')) score += 1000;
    if (u.includes('960')) score += 900;
    if (u.includes('720')) score += 700;
    if (u.includes('600')) score += 600;
    if (u.includes('590')) score += 500;
    if (u.includes('lookaside')) score += 800;
    return score;
  };

  for (const raw of urls) {
    const clean = raw.replace(/\\/g, '').replace(/&amp;/g, '&');
    if (isJunkOrAssetUrl(clean)) continue;

    const photoId = extractPhotoId(clean);
    if (photoId) {
      const existing = byPhotoId.get(photoId);
      if (!existing) {
        byPhotoId.set(photoId, clean);
      } else {
        if (getScore(clean) > getScore(existing)) {
          byPhotoId.set(photoId, clean);
        }
      }
    } else {
      if (!others.includes(clean)) {
        others.push(clean);
      }
    }
  }

  const result = Array.from(byPhotoId.values());
  for (const o of others) {
    if (!result.includes(o)) result.push(o);
  }
  return result;
}

/**
 * Fetch and extract Facebook media from any Facebook post, reel, watch, or share link.
 * Supports single images, photo albums (multiple images), and videos.
 */
export async function getFacebookMedia(url: string): Promise<FacebookResult> {
  const savedCookies = loadSavedFacebookCookies();

  // Try Puppeteer (best for logged-in sessions or full JS-rendered pages)
  try {
    const puppeteerResult = await getPuppeteerFacebookMedia(url, savedCookies);
    if (puppeteerResult.success) {
      return puppeteerResult;
    }
  } catch (err: any) {
    console.warn('Puppeteer scraper failed:', err);
  }

  // Fallback to HTTP fetch with multiple bot user agents
  const userAgents = [
    'Mozilla/5.0',
    'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
    'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
    'Twitterbot/1.0',
    'Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1'
  ];

  const discoveredPhotoIds = new Set<string>();
  const discoveredRawImages: string[] = [];
  let foundVideoUrl: string | undefined = undefined;
  let detectedTitle = 'Facebook Media';

  // Check if input URL itself has an fbid or story_fbid
  const directUrlMatch =
    url.match(/(?:story_fbid|fbid)[=:](\d+)/i) ||
    url.match(/\/photos?\/(?:[^\/]+\/)*?(\d+)/i);
  if (directUrlMatch) {
    discoveredPhotoIds.add(directUrlMatch[1]);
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

      // Extract photo/story IDs from redirect URL
      if (res.url && res.url !== url) {
        const redirMatch =
          res.url.match(/(?:story_fbid|fbid)[=:](\d+)/i) ||
          res.url.match(/\/photos?\/(?:[^\/]+\/)*?(\d+)/i);
        if (redirMatch) {
          discoveredPhotoIds.add(redirMatch[1]);
        }
      }

      const html = await res.text();
      if (!html || html.length < 500) continue;

      const ogTitleMatch =
        html.match(/<meta\s+property="og:title"\s+content="([^"]+)"/i) ||
        html.match(/<meta\s+content="([^"]+)"\s+property="og:title"/i) ||
        html.match(/<title>([^<]+)<\/title>/i);

      const rawTitle = ogTitleMatch ? ogTitleMatch[1] : '';
      const cleanTitle = rawTitle
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#039;/g, "'")
        .replace(/&#x27;/g, "'")
        .replace(/&#xb7;/g, '·')
        .replace(/ \| Facebook$/i, '')
        .trim();

      if (cleanTitle && !isBlockedOrLoginTitle(cleanTitle) && cleanTitle.toLowerCase() !== 'facebook') {
        detectedTitle = cleanTitle;
      }

      // Check for playable HD / SD stream in scripts
      const hdMatch =
        html.match(/"playable_url_quality_hd":\s*"([^"]+)"/) ||
        html.match(/"browser_native_hd_url":\s*"([^"]+)"/) ||
        html.match(/"hd_src":\s*"([^"]+)"/);

      const sdMatch =
        html.match(/"playable_url":\s*"([^"]+)"/) ||
        html.match(/"browser_native_sd_url":\s*"([^"]+)"/) ||
        html.match(/"sd_src":\s*"([^"]+)"/);

      const ogVideoMatch =
        html.match(/<meta\s+property="og:video(?::url)?"\s+content="([^"]+)"/i) ||
        html.match(/<meta\s+content="([^"]+)"\s+property="og:video(?::url)?"/i) ||
        html.match(/property="og:video(?::url)?"\s+content="([^"]+)"/i);

      if (hdMatch || sdMatch || ogVideoMatch) {
        foundVideoUrl = (hdMatch
          ? hdMatch[1].replace(/\\/g, '')
          : sdMatch
            ? sdMatch[1].replace(/\\/g, '')
            : ogVideoMatch![1]
        ).replace(/&amp;/g, '&');
      }

      const ogImageMatch =
        html.match(/<meta\s+property="og:image(?::url)?"\s+content="([^"]+)"/i) ||
        html.match(/<meta\s+content="([^"]+)"\s+property="og:image(?::url)?"/i) ||
        html.match(/property="og:image(?::url)?"\s+content="([^"]+)"/i);

      if (ogImageMatch) {
        const ogImg = ogImageMatch[1].replace(/&amp;/g, '&');
        if (!isJunkOrAssetUrl(ogImg)) {
          discoveredRawImages.push(ogImg);
        }
      }

      // Collect scontent URLs
      const scontentRegex = /https:(?:\\\\\/\\\\\/|\/\/)scontent[^"'\s\\<>]+\.(?:jpg|png|webp)[^"'\s\\<>]*/gi;
      let m: RegExpExecArray | null;
      while ((m = scontentRegex.exec(html)) !== null) {
        discoveredRawImages.push(m[0]);
      }

      // Collect GraphQL uri
      const uriRegex = /"(?:uri|image|large_share_image|viewer_image)":\s*(?:"([^"]+)"|\{\s*"uri":\s*"([^"]+)")/g;
      while ((m = uriRegex.exec(html)) !== null) {
        const u = (m[1] || m[2] || '').replace(/\\/g, '');
        if (u.includes('scontent') || u.includes('lookaside')) {
          discoveredRawImages.push(u);
        }
      }

      // Collect photo_ids in JSON / HTML
      const idRegex = /"(?:photo_id|mediaId|media_id|fbid|target_id)":\s*"(\d{10,})"/gi;
      while ((m = idRegex.exec(html)) !== null) {
        discoveredPhotoIds.add(m[1]);
      }

      // Collect lookaside media_id
      const lookasideRegex = /https:(?:\\\\\/\\\\\/|\/\/)lookaside\.fbsbx\.com\/lookaside\/crawler\/media\/\?media_id=(\d+)/gi;
      while ((m = lookasideRegex.exec(html)) !== null) {
        discoveredPhotoIds.add(m[1]);
      }

      // /photos/ or fbid= in links
      const linkIdRegex = /(?:\/photos?\/(?:[^\/]+\/)*?|[?&](?:fbid|story_fbid)=)(\d{10,})/gi;
      while ((m = linkIdRegex.exec(html)) !== null) {
        discoveredPhotoIds.add(m[1]);
      }

      if (foundVideoUrl) {
        return {
          success: true,
          title: detectedTitle || 'Facebook Video',
          thumbnail: discoveredRawImages[0],
          videoUrl: foundVideoUrl,
          imageUrl: discoveredRawImages[0],
          isVideo: true
        };
      }
    } catch (e) {
      console.warn(`Facebook scraper with UA ${ua} failed:`, e);
    }
  }

  // Add lookaside URLs for discovered photo IDs - but only those that actually serve an image.
  // For login-gated posts Facebook returns an HTML "content isn't available" page here.
  for (const pid of discoveredPhotoIds) {
    const la = `https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=${pid}`;
    if (await urlServesImage(la)) discoveredRawImages.push(la);
  }
  discoveredPhotoIds.clear();

  const finalImages = deduplicateAndRankImages(discoveredRawImages);

  if (foundVideoUrl) {
    return {
      success: true,
      title: detectedTitle || 'Facebook Video',
      thumbnail: finalImages[0],
      videoUrl: foundVideoUrl,
      imageUrl: finalImages[0],
      isVideo: true
    };
  }

  if (finalImages.length > 0) {
    return {
      success: true,
      title: detectedTitle || 'Facebook Media',
      thumbnail: finalImages[0],
      imageUrl: finalImages[0],
      imageUrls: finalImages,
      isVideo: false
    };
  }

  // If no direct images discovered but we have an fbid from URL/redirect, try lookaside fallback.
  // Only keep URLs that actually serve image bytes (Facebook returns an HTML error page for gated posts).
  if (discoveredPhotoIds.size > 0) {
    const candidates = Array.from(discoveredPhotoIds).map(
      pid => `https://lookaside.fbsbx.com/lookaside/crawler/media/?media_id=${pid}`
    );
    const fallbackUrls: string[] = [];
    for (const c of candidates) {
      if (await urlServesImage(c)) fallbackUrls.push(c);
    }
    if (fallbackUrls.length > 0) return {
      success: true,
      title: detectedTitle || 'Facebook Image',
      thumbnail: fallbackUrls[0],
      imageUrl: fallbackUrls[0],
      imageUrls: fallbackUrls,
      isVideo: false
    };
  }

  return {
    success: false,
    title: 'Facebook Post',
    isVideo: false,
    error: savedCookies.length > 0
      ? 'Could not extract media from this Facebook post. The post may be restricted or deleted.'
      : 'Facebook is requiring login to view this post, so it cannot be downloaded anonymously. Paste your Facebook cookies in Settings to download it.'
  };
}

/** Returns true only if the URL responds with actual image content (not an HTML error page). */
export async function urlServesImage(imageUrl: string): Promise<boolean> {
  try {
    const res = await fetch(imageUrl, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)' }
    });
    const ct = (res.headers.get('content-type') || '').toLowerCase();
    try { await res.body?.cancel(); } catch { }
    return res.ok && ct.startsWith('image/');
  } catch {
    return false;
  }
}

async function getPuppeteerFacebookMedia(url: string, cookies: any[] = []): Promise<FacebookResult> {
  let browser = null;
  const rawImageCandidates: string[] = [];

  try {
    const puppeteer = (await import('puppeteer')).default;
    browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });

    const page = await browser.newPage();
    await page.setViewport({ width: 1920, height: 1080 });

    const hasCookies = cookies && cookies.length > 0;

    if (hasCookies) {
      await page.setCookie(...cookies);
      await page.setUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      );
    } else {
      await page.setUserAgent(
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'
      );
    }

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 25000 });
    } catch (e: any) {
      console.warn('page.goto warning:', e.message);
    }

    // Wait for client-side React hydration
    await new Promise(r => setTimeout(r, 3500));

    // Dismiss cookie banner or notification prompt (do NOT close the post dialog!)
    try {
      await page.evaluate(() => {
        const cookieButtons = document.querySelectorAll(
          '[aria-label="Decline optional cookies"], [aria-label="Allow all cookies"]'
        );
        cookieButtons.forEach(b => (b as HTMLElement).click());

        // If there is a push notification popup, close that specific popup
        const notifDialog = Array.from(document.querySelectorAll('[role="dialog"]')).find(d =>
          (d.textContent || '').toLowerCase().includes('push notification')
        );
        if (notifDialog) {
          const closeBtn = notifDialog.querySelector('[aria-label="Close"]');
          if (closeBtn) (closeBtn as HTMLElement).click();
        }
      });
      await new Promise(r => setTimeout(r, 500));
    } catch (e) { }

    let title = await page.title();

    const cleanTitle = title
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#039;/g, "'")
      .replace(/&#x27;/g, "'")
      .replace(/&#xb7;/g, '·')
      .replace(/ \| Facebook$/i, '')
      .replace(/^Facebook$/i, '')
      .trim();

    // Extract scoped post content only (NOT the background feed, stories, or recommendations)
    const postData = await page.evaluate(() => {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
      const postDialog = dialogs.find(d => {
        const heading = (d.querySelector('h2, h3, [role="heading"]') || {}).textContent || '';
        return (
          heading.toLowerCase().includes('post') ||
          d.querySelectorAll('img[src*="scontent"]').length >= 1
        ) && !heading.toLowerCase().includes('push notification');
      });

      const postContainer = postDialog ||
        document.querySelector('[role="main"] [role="article"]') ||
        document.querySelector('[role="main"]') ||
        document.querySelector('[role="article"]') ||
        document.body;

      const headingEl = postContainer.querySelector('h2, h3, [role="heading"], [data-ad-preview="message"]');
      const textHeading = headingEl ? (headingEl.textContent || '').trim() : '';

      const videoEl = postContainer.querySelector('video');
      const videoSrc = videoEl ? ((videoEl as HTMLVideoElement).src || (videoEl.querySelector('source') as HTMLSourceElement)?.src || '') : '';

      const domImages: string[] = [];
      postContainer.querySelectorAll('img, image').forEach(el => {
        const src = (el as HTMLImageElement).src || el.getAttribute('xlink:href') || el.getAttribute('href') || '';
        if (src && src.startsWith('http')) {
          domImages.push(src);
        }
      });

      const photoLinks: string[] = [];
      postContainer.querySelectorAll('a[href*="/photo"], a[href*="fbid="]').forEach(a => {
        const h = (a as HTMLAnchorElement).href;
        if (h) photoLinks.push(h);
      });

      return {
        textHeading,
        videoSrc,
        domImages,
        photoLinks,
        containerHtml: postContainer.innerHTML
      };
    });

    const postTitle = postData.textHeading && !isBlockedOrLoginTitle(postData.textHeading)
      ? postData.textHeading.slice(0, 100)
      : (cleanTitle || 'Facebook Media');

    // 1. Check for video in post container
    const hdMatch =
      postData.containerHtml.match(/"playable_url_quality_hd":\s*"([^"]+)"/) ||
      postData.containerHtml.match(/"browser_native_hd_url":\s*"([^"]+)"/) ||
      postData.containerHtml.match(/"hd_src":\s*"([^"]+)"/);

    const sdMatch =
      postData.containerHtml.match(/"playable_url":\s*"([^"]+)"/) ||
      postData.containerHtml.match(/"browser_native_sd_url":\s*"([^"]+)"/) ||
      postData.containerHtml.match(/"sd_src":\s*"([^"]+)"/);

    // Browser-local blob URLs cannot be fetched by the queue after Chromium closes.
    const vUrl = [hdMatch?.[1], sdMatch?.[1], postData.videoSrc]
      .map(src => src?.replace(/\\/g, '').replace(/&amp;/g, '&'))
      .find(src => src && /^https?:\/\//i.test(src));
    if (vUrl) {
      return {
        success: true,
        title: postTitle || 'Facebook Video',
        videoUrl: vUrl,
        isVideo: true
      };
    }

    // 2. DOM images from post container
    rawImageCandidates.push(...postData.domImages);

    // 3. Script regex over post container HTML only
    const scontentRegex = /https:(?:\\\\\/\\\\\/|\/\/)scontent[^"'\s\\<>]+\.(?:jpg|png|webp)[^"'\s\\<>]*/gi;
    let sm: RegExpExecArray | null;
    while ((sm = scontentRegex.exec(postData.containerHtml)) !== null) {
      rawImageCandidates.push(sm[0]);
    }

    const finalImages = deduplicateAndRankImages(rawImageCandidates);

    if (finalImages.length > 0) {
      return {
        success: true,
        title: postTitle || 'Facebook Media',
        thumbnail: finalImages[0],
        imageUrl: finalImages[0],
        imageUrls: finalImages,
        isVideo: false
      };
    }
  } catch (err: any) {
    console.error('Puppeteer Facebook scraper error:', err);
  } finally {
    if (browser) await browser.close();
  }

  return { success: false, title: '', isVideo: false };
}
