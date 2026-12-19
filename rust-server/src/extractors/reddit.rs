use anyhow::{anyhow, Result};
use reqwest::header::USER_AGENT;
use super::tiktok::ExtractedMedia;

pub async fn extract_reddit(client: &reqwest::Client, raw_url: &str) -> Result<ExtractedMedia> {
    let clean_url = raw_url.split('?').next().unwrap_or(raw_url).trim_end_matches('/');
    let json_url = format!("{}.json", clean_url);

    let resp = client
        .get(&json_url)
        .header(
            USER_AGENT,
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        )
        .send()
        .await
        .map_err(|e| anyhow!("Failed to fetch Reddit JSON: {}", e))?;

    if !resp.status().is_success() {
        return Err(anyhow!("Reddit post not found or restricted (status: {})", resp.status()));
    }

    let val = resp.json::<serde_json::Value>().await
        .map_err(|e| anyhow!("Failed to parse Reddit JSON response: {}", e))?;

    // Reddit post structure: Array with [0] containing post data
    let post_data = val.get(0)
        .and_then(|v| v.get("data"))
        .and_then(|d| d.get("children"))
        .and_then(|c| c.get(0))
        .and_then(|item| item.get("data"))
        .ok_or_else(|| anyhow!("Invalid Reddit JSON structure"))?;

    let title = post_data.get("title").and_then(|t| t.as_str()).unwrap_or("Reddit Post").to_string();
    let author = post_data.get("author").and_then(|a| a.as_str()).map(|s| s.to_string());
    let thumbnail = post_data.get("thumbnail").and_then(|t| t.as_str())
        .filter(|&t| t.starts_with("http"))
        .map(|s| s.to_string());

    // 1. Check for Reddit native video
    if let Some(video) = post_data.get("secure_media")
        .and_then(|sm| sm.get("reddit_video"))
        .or_else(|| post_data.get("media").and_then(|m| m.get("reddit_video")))
    {
        if let Some(fallback_url) = video.get("fallback_url").and_then(|f| f.as_str()) {
            return Ok(ExtractedMedia {
            media_types: None,
                title,
                thumbnail,
                video_url: Some(fallback_url.to_string()),
                audio_url: None,
                images: vec![],
                is_photo: false,
                author,
            });
        }
    }

    // 2. Check for Direct Image or GIF
    if let Some(dest_url) = post_data.get("url_overridden_by_dest").and_then(|u| u.as_str()) {
        let is_img = dest_url.ends_with(".jpg")
            || dest_url.ends_with(".jpeg")
            || dest_url.ends_with(".png")
            || dest_url.ends_with(".gif")
            || dest_url.ends_with(".webp")
            || dest_url.contains("i.redd.it")
            || dest_url.contains("preview.redd.it");

        if is_img {
            return Ok(ExtractedMedia {
            media_types: None,
                title,
                thumbnail: Some(dest_url.to_string()),
                video_url: None,
                audio_url: None,
                images: vec![dest_url.to_string()],
                is_photo: true,
                author,
            });
        }

        if dest_url.ends_with(".mp4") {
            return Ok(ExtractedMedia {
            media_types: None,
                title,
                thumbnail,
                video_url: Some(dest_url.to_string()),
                audio_url: None,
                images: vec![],
                is_photo: false,
                author,
            });
        }
    }

    // 3. Check for Gallery Images
    if let Some(media_meta) = post_data.get("media_metadata").and_then(|m| m.as_object()) {
        let mut images = Vec::new();
        for (_k, v) in media_meta {
            if let Some(s_url) = v.get("s").and_then(|s| s.get("u")).and_then(|u| u.as_str()) {
                // Reddit escapes & as &amp; in URLs
                let unescaped = s_url.replace("&amp;", "&");
                images.push(unescaped);
            }
        }

        if !images.is_empty() {
            return Ok(ExtractedMedia {
            media_types: None,
                title,
                thumbnail: images.first().cloned(),
                video_url: None,
                audio_url: None,
                images,
                is_photo: true,
                author,
            });
        }
    }

    Err(anyhow!("No downloadable media found in Reddit post"))
}

