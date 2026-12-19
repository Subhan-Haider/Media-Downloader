#!/usr/bin/env python3
"""
Instagram media extractor helper for single posts, reels, and multi-image carousels.
Supports authenticated sessions (via data/instagram_cookies.txt or browser cookies) and public extraction.
Outputs JSON for Node.js / Rust backends.
"""

import sys
import os
import json
import re
import urllib.parse
import urllib.request

def parse_cookie_file(cookie_path):
    """Parse Netscape or raw key=value cookies file into dict."""
    cookies = {}
    if not os.path.exists(cookie_path):
        return cookies
    try:
        with open(cookie_path, 'r', encoding='utf-8-sig', errors='ignore') as f:
            for line in f:
                line = line.strip()
                if line.startswith('#HttpOnly_'):
                    line = line[len('#HttpOnly_'):]
                if not line or line.startswith('#'):
                    continue
                if '\t' in line:
                    parts = line.split('\t')
                    domain = parts[0].lower().lstrip('.')
                    if len(parts) >= 7 and (domain == 'instagram.com' or domain.endswith('.instagram.com')):
                        cookies[parts[5].strip()] = parts[6].strip()
                elif '=' in line:
                    for pair in line.split(';'):
                        if '=' in pair:
                            k, v = pair.split('=', 1)
                            cookies[k.strip()] = v.strip()
    except Exception as e:
        sys.stderr.write(f"Warning: Failed to parse cookies from {cookie_path}: {e}\n")
    return cookies

def extract_shortcode(target):
    """Extract shortcode from URL or return bare shortcode."""
    if not target:
        return ""
    if 'instagram.com' in target:
        parts = urllib.parse.urlparse(target).path.strip('/').split('/')
        for tag in ['p', 'reel', 'tv', 'reels']:
            if tag in parts:
                idx = parts.index(tag)
                if idx + 1 < len(parts):
                    return parts[idx + 1]
        if len(parts) > 0:
            return parts[-1]
    return target.strip('/')

def shortcode_to_media_id(shortcode):
    """Convert Instagram base64-style shortcode to integer media_id."""
    alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
    media_id = 0
    for letter in shortcode:
        media_id = (media_id * 64) + alphabet.index(letter)
    return media_id

def try_instaloader(shortcode, cookies_dict):
    """Attempt extraction using Instaloader with optional session cookies."""
    try:
        import instaloader
        L = instaloader.Instaloader(
            download_pictures=False,
            download_videos=False,
            download_video_thumbnails=False,
            download_geotags=False,
            download_comments=False,
            save_metadata=False,
            compress_json=False,
            quiet=True
        )

        if cookies_dict:
            for name, val in cookies_dict.items():
                L.context._session.cookies.set(name, val, domain='.instagram.com')

        post = instaloader.Post.from_shortcode(L.context, shortcode)

        images = []
        is_video = post.is_video
        video_url = post.video_url if is_video else None

        if post.typename == 'GraphSidecar':
            for node in post.get_sidecar_nodes():
                if node.is_video and node.video_url:
                    images.append(node.video_url)
                elif node.display_url:
                    images.append(node.display_url)
        else:
            if is_video and video_url:
                images.append(video_url)
            elif post.url:
                images.append(post.url)

        title = post.title or (post.caption[:100] if post.caption else f"Instagram Post {shortcode}")

        if images:
            return {
                "success": True,
                "title": title,
                "images": images,
                "thumbnail": post.url or images[0],
                "is_video": is_video,
                "video_url": video_url,
                "method": "instaloader"
            }
    except Exception as e:
        sys.stderr.write(f"Instaloader attempt failed: {e}\n")
    return None

def story_failure(reason):
    return {"success": False, "error": reason}


def story_response_error(response):
    """Return a safe reason without forwarding Instagram's response body."""
    if response.status_code == 429:
        return "rate_limit"
    if response.status_code in (404, 410):
        return "not_found"
    path = urllib.parse.urlparse(response.url).path
    try:
        body = response.json()
    except ValueError:
        body = {}
    message = str(body.get("message", "")) if isinstance(body, dict) else ""
    if "challenge" in path or message in ("challenge_required", "checkpoint_required"):
        return "challenge"
    if response.status_code == 401 or "/accounts/login" in path or message == "login_required":
        return "login"
    if response.status_code == 403:
        return "forbidden"
    if response.status_code >= 500:
        return "server"
    if "please wait" in message.lower() or message == "rate_limit_error":
        return "rate_limit"
    if message in ("Media not found or unavailable", "Media not found"):
        return "not_found"
    return None


def lookup_story(media_id, cookies):
    if not cookies.get("sessionid"):
        return story_failure("login")
    result = try_mobile_api(media_id, cookies, media_id=media_id)
    if result:
        return result

    # A web session can yield an empty mobile response. Query just the linked
    # item with the same session, never another story from the user's feed.
    if not cookies.get("csrftoken"):
        return story_failure("no_media")
    try:
        import instaloader
    except ImportError:
        return story_failure("dependency")
    try:
        with instaloader.Instaloader(quiet=True, iphone_support=False,
                                     max_connection_attempts=1, request_timeout=7) as loader:
            loader.load_session(cookies.get("ds_user_id") or "instagram", cookies)
            item = instaloader.StoryItem.from_mediaid(loader.context, int(media_id))
            if str(item.mediaid) != media_id:
                return story_failure("no_media")
            thumbnail = item.url
            media = item.video_url if item.is_video else thumbnail
            if not thumbnail or not media:
                return story_failure("no_media")
            return {"success": True, "images": [media], "thumbnail": thumbnail,
                    "is_video": item.is_video, "method": "instaloader_story"}
    except instaloader.exceptions.TooManyRequestsException:
        return story_failure("rate_limit")
    except instaloader.exceptions.LoginRequiredException:
        return story_failure("login")
    except instaloader.exceptions.QueryReturnedForbiddenException:
        return story_failure("forbidden")
    except instaloader.exceptions.QueryReturnedNotFoundException:
        return story_failure("not_found")
    except (instaloader.exceptions.InstaloaderException, KeyError, IndexError, TypeError, ValueError):
        return story_failure("no_media")


def try_mobile_api(shortcode, cookies_dict, media_id=None):
    """Attempt extraction using Instagram's mobile endpoint (very reliable with session cookies)."""
    is_story = media_id is not None
    try:
        import requests
        if media_id is None:
            media_id = shortcode_to_media_id(shortcode)
        url = f"https://i.instagram.com/api/v1/media/{media_id}/info/"
        headers = {
            "User-Agent": "Instagram 316.0.0.38.109 Android (33/13; 420dpi; 1080x2400; Google; Pixel 7; cheetah; cheetah; en_US; 564998755)",
            "X-IG-App-ID": "1217981644879628",
            "Accept-Language": "en-US",
            "Accept": "*/*"
        }
        session = requests.Session()
        if cookies_dict:
            for k, v in cookies_dict.items():
                session.cookies.set(k, v, domain='.instagram.com')

        r = session.get(url, headers=headers, timeout=10)
        if is_story:
            reason = story_response_error(r)
            if reason:
                return story_failure(reason)
        if r.status_code == 200:
            data = r.json()
            items = data.get('items', [])
            if items:
                item = items[0]
                if is_story and str(item.get('pk', media_id)) != str(media_id):
                    return None
                images = []
                carousel_media = item.get('carousel_media') or []
                children = carousel_media or [item]

                for child in children:
                    video_versions = child.get('video_versions') or []
                    if video_versions:
                        images.append(video_versions[0].get('url'))
                    else:
                        cands = child.get('image_versions2', {}).get('candidates') or []
                        if cands:
                            images.append(cands[0].get('url'))

                title = ""
                caption_obj = item.get('caption')
                if caption_obj and isinstance(caption_obj, dict):
                    title = caption_obj.get('text', '')[:100]

                thumb = None
                main_cands = item.get('image_versions2', {}).get('candidates') or []
                if main_cands:
                    thumb = main_cands[0].get('url')

                if is_story and not thumb:
                    return None
                if images:
                    return {
                        "success": True,
                        "title": title or f"Instagram Post {shortcode}",
                        "images": images,
                        "thumbnail": thumb or images[0],
                        "is_video": bool(item.get('video_versions')),
                        "method": "mobile_api"
                    }
    except ImportError:
        if is_story:
            return story_failure("dependency")
    except Exception as e:
        if is_story and isinstance(e, requests.RequestException) and not isinstance(e, ValueError):
            return story_failure("network")
        sys.stderr.write(f"Mobile API attempt failed: {e}\n")
    return None

def try_web_graphql(shortcode, cookies_dict):
    """Direct GraphQL scraping using web app tokens."""
    try:
        import requests
        session = requests.Session()
        session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
            'X-IG-App-ID': '936619743392459',
            'Referer': f'https://www.instagram.com/p/{shortcode}/'
        })
        if cookies_dict:
            for k, v in cookies_dict.items():
                session.cookies.set(k, v, domain='.instagram.com')

        doc_ids = ['8845758582119845', '9510064595728286', '27130156389949648']
        for doc_id in doc_ids:
            try:
                params = {
                    'variables': json.dumps({'shortcode': shortcode}),
                    'doc_id': doc_id
                }
                r = session.get('https://www.instagram.com/graphql/query/', params=params, timeout=8)
                if r.status_code == 200:
                    data = r.json().get('data', {})
                    media = data.get('xdt_shortcode_media') or data.get('shortcode_media')
                    if media:
                        images = []
                        sidecar = media.get('edge_sidecar_to_children', {}).get('edges', [])
                        if sidecar:
                            for edge in sidecar:
                                node = edge.get('node', {})
                                if node.get('is_video') and node.get('video_url'):
                                    images.append(node.get('video_url'))
                                elif node.get('display_url'):
                                    images.append(node.get('display_url'))
                        else:
                            if media.get('is_video') and media.get('video_url'):
                                images.append(media.get('video_url'))
                            elif media.get('display_url'):
                                images.append(media.get('display_url'))

                        if images:
                            caption = ""
                            edges = media.get('edge_media_to_caption', {}).get('edges', [])
                            if edges:
                                caption = edges[0].get('node', {}).get('text', '')[:100]
                            return {
                                "success": True,
                                "title": caption or f"Instagram Post {shortcode}",
                                "images": images,
                                "thumbnail": media.get('display_url') or images[0],
                                "is_video": bool(media.get('is_video')),
                                "method": "graphql"
                            }
            except Exception:
                continue
    except Exception as e:
        sys.stderr.write(f"Web GraphQL attempt failed: {e}\n")
    return None

def try_snapsave(shortcode):
    """Use the installed public-post downloader when Instagram omits children."""
    import subprocess
    try:
        script = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'instagram_carousel.mjs')
        proc = subprocess.run(['node', script, shortcode], capture_output=True, text=True, timeout=35)
        result = json.loads(proc.stdout)
        if result.get('success') and result.get('images'):
            return result
    except (OSError, ValueError, subprocess.TimeoutExpired):
        pass
    return None

def try_ytdlp(shortcode, cookies_path):
    """Fallback extraction using bundled yt-dlp binary."""
    try:
        import subprocess
        script_dir = os.path.dirname(os.path.abspath(__file__))
        candidates = [
            os.path.join(script_dir, 'node_modules', 'youtube-dl-exec', 'bin', 'yt-dlp.exe'),
            os.path.join(script_dir, 'node_modules', 'youtube-dl-exec', 'bin', 'yt-dlp'),
            'yt-dlp',
            'yt-dlp.exe'
        ]
        ytdlp_bin = None
        for c in candidates:
            if os.path.isfile(c):
                ytdlp_bin = c
                break

        if not ytdlp_bin:
            return None

        url = f"https://www.instagram.com/p/{shortcode}/"
        cmd = [ytdlp_bin, '--dump-json', '--no-warnings', '--no-check-certificates', url]
        if cookies_path and os.path.exists(cookies_path):
            cmd.extend(['--cookies', cookies_path])

        p = subprocess.run(cmd, capture_output=True, text=True, timeout=20)
        if p.returncode == 0 and p.stdout.strip():
            info = json.loads(p.stdout.strip())
            images = []
            if 'entries' in info:
                for entry in info['entries']:
                    thumb = entry.get('thumbnail') or (entry.get('thumbnails', [{}])[-1].get('url') if entry.get('thumbnails') else None)
                    if thumb:
                        images.append(thumb)
            else:
                thumb = info.get('thumbnail') or (info.get('thumbnails', [{}])[-1].get('url') if info.get('thumbnails') else None)
                if thumb:
                    images.append(thumb)

            if images:
                return {
                    "success": True,
                    "title": info.get('title') or f"Instagram Post {shortcode}",
                    "images": images,
                    "thumbnail": images[0],
                    "is_video": False,
                    "method": "ytdlp"
                }

        # Check stderr for multi-item carousel shortcodes parsed by yt-dlp
        if p.stderr:
            child_codes = re.findall(r'\[Instagram\]\s+([A-Za-z0-9_-]+):', p.stderr)
            unique_codes = []
            for c in child_codes:
                if c not in unique_codes and c != shortcode:
                    unique_codes.append(c)
            if unique_codes:
                carousel_images = [f"https://www.instagram.com/p/{c}/media/?size=l" for c in unique_codes]
                return {
                    "success": True,
                    "title": f"Instagram Carousel {shortcode}",
                    "images": carousel_images,
                    "thumbnail": carousel_images[0],
                    "is_video": False,
                    "method": "ytdlp-sidecar-shortcodes"
                }
    except Exception as e:
        sys.stderr.write(f"yt-dlp extraction failed: {e}\n")
    return None

def try_embed_sidecar(shortcode):
    """Fallback to public Instagram embed page to extract sidecar/carousel and single media."""
    try:
        import urllib.request
        embed_url = f"https://www.instagram.com/p/{shortcode}/embed/"
        req = urllib.request.Request(
            embed_url,
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'}
        )
        with urllib.request.urlopen(req, timeout=12) as resp:
            html = resp.read().decode('utf-8', errors='ignore')

        unescaped = html.replace('\\\\"', '"').replace('\\"', '"').replace('\\\\/', '/').replace('\\/', '/')
        media_urls = []

        # Check for sidecar carousel
        pos = unescaped.find('edge_sidecar_to_children')
        if pos != -1:
            chunk = unescaped[pos:pos+40000]
            nodes = re.split(r'\{\s*"node"\s*:', chunk)[1:]
            for n in nodes:
                v = re.search(r'"video_url"\s*:\s*"([^"]+)"', n)
                d = re.search(r'"display_url"\s*:\s*"([^"]+)"', n)
                if v:
                    media_urls.append(v.group(1).encode('utf-8').decode('unicode_escape', errors='ignore'))
                elif d:
                    media_urls.append(d.group(1).encode('utf-8').decode('unicode_escape', errors='ignore'))

        # Single media fallback
        if not media_urls:
            v = re.search(r'"video_url"\s*:\s*"([^"]+)"', unescaped)
            d = re.search(r'"display_url"\s*:\s*"([^"]+)"', unescaped)
            if v:
                media_urls.append(v.group(1).encode('utf-8').decode('unicode_escape', errors='ignore'))
            elif d:
                media_urls.append(d.group(1).encode('utf-8').decode('unicode_escape', errors='ignore'))
            else:
                m = re.search(r'class="EmbeddedMediaImage"[^>]+src="([^"]+)"', html)
                if m:
                    media_urls.append(m.group(1).replace('&amp;', '&'))

        if media_urls:
            caption_m = re.search(r'<div class="Caption"[^>]*>(.*?)</div>', html, re.DOTALL)
            caption = ""
            if caption_m:
                caption = re.sub(r'<[^>]+>', '', caption_m.group(1)).strip()
            return {
                "success": True,
                "title": caption[:100] if caption else f"Instagram Post {shortcode}",
                "images": media_urls,
                "thumbnail": media_urls[0],
                "is_video": False,
                "method": "embed_sidecar"
            }
    except Exception as e:
        sys.stderr.write(f"Embed sidecar extraction failed: {e}\n")
    return None

def main():
    if len(sys.argv) < 2:
        print(json.dumps({"success": False, "error": "Usage: instaloader_helper.py <shortcode|url> [cookies_path]"}))
        sys.exit(1)

    target = sys.argv[1]
    cookies_path = sys.argv[2] if len(sys.argv) > 2 else None

    # Check default cookies location if not explicitly provided
    script_dir = os.path.dirname(os.path.abspath(__file__))
    if not cookies_path:
        default_cookie = os.path.join(script_dir, 'data', 'instagram_cookies.txt')
        if os.path.exists(default_cookie):
            cookies_path = default_cookie

    shortcode = extract_shortcode(target)
    if not shortcode:
        print(json.dumps({"success": False, "error": "Could not determine Instagram shortcode from input"}))
        sys.exit(1)

    cookies_dict = parse_cookie_file(cookies_path) if cookies_path else {}

    parsed_target = urllib.parse.urlparse(target)
    story = re.fullmatch(r'/stories/[\w.]+/(\d+)/?', parsed_target.path)
    if parsed_target.hostname in ('instagram.com', 'www.instagram.com', 'm.instagram.com') and story:
        result = lookup_story(story[1], cookies_dict)
        if result['success']:
            result['title'] = f"Instagram Story {story[1]}"
        print(json.dumps(result))
        sys.exit(0 if result['success'] else 1)

    # Multi-tier extraction strategy:
    # 1. Instaloader (handles carousels + private accounts with session cookies)
    res = try_instaloader(shortcode, cookies_dict)
    
    # 2. Instagram Mobile API with App ID (extremely resilient with session cookies)
    if not res:
        res = try_mobile_api(shortcode, cookies_dict)

    # 3. Web GraphQL with LSD tokens
    if not res:
        res = try_web_graphql(shortcode, cookies_dict)

    # 4. Prefer the embed carousel over yt-dlp thumbnails.
    if not res:
        res = try_embed_sidecar(shortcode)

    # Public carousel fallback before any single-image thumbnail.
    if not res:
        res = try_snapsave(shortcode)

    # 5. yt-dlp fallback
    if not res:
        res = try_ytdlp(shortcode, cookies_path)

    # 6. Direct media endpoint fallback (instant full-res image for single posts)
    if not res:
        try:
            req = urllib.request.Request(
                f"https://www.instagram.com/p/{shortcode}/media/?size=l",
                headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
            )
            with urllib.request.urlopen(req, timeout=10) as resp:
                if resp.status == 200 and 'image' in resp.headers.get('content-type', ''):
                    res = {
                        "success": True,
                        "title": f"Instagram Post {shortcode}",
                        "images": [f"https://www.instagram.com/p/{shortcode}/media/?size=l"],
                        "thumbnail": f"https://www.instagram.com/p/{shortcode}/media/?size=l",
                        "is_video": False,
                        "method": "direct_media_size"
                    }
        except Exception:
            pass

    if res:
        print(json.dumps(res))
        sys.exit(0)
    else:
        err_msg = "Could not fetch Instagram post media."
        if not cookies_dict:
            err_msg += " The post might be a private carousel or require login. Please upload your instagram_cookies.txt in the Admin / Settings panel under Cookie Manager to authenticate."
        else:
            err_msg += " The provided Instagram cookies may be expired or lack permissions to view this private post. Please update your cookies in Cookie Manager."
        print(json.dumps({"success": False, "error": err_msg}))
        sys.exit(1)

if __name__ == '__main__':
    main()
