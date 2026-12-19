use anyhow::{anyhow, Result};
use reqwest::header::USER_AGENT;
use super::tiktok::ExtractedMedia;

pub fn extract_tweet_id(url: &str) -> Option<String> {
    let clean = url.split('?').next().unwrap_or(url);
    let parts: Vec<&str> = clean.split('/').collect();
    if let Some(pos) = parts.iter().position(|&p| p == "status") {
        if pos + 1 < parts.len() {
            return Some(parts[pos + 1].to_string());
        }
    }
    None
}

pub async fn extract_twitter(client: &reqwest::Client, url: &str) -> Result<ExtractedMedia> {
    let tweet_id = extract_tweet_id(url).ok_or_else(|| anyhow!("Invalid Twitter URL"))?;
    let api_url = format!("https://cdn.syndication.twimg.com/tweet-result?id={}&token=1", tweet_id);

    let resp = client
        .get(&api_url)
        .header(
            USER_AGENT,
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        )
        .send()
        .await
        .map_err(|e| anyhow!("Twitter API request failed: {}", e))?;

    if !resp.status().is_success() {
        return Err(anyhow!("Tweet not found or protected"));
    }

    let data = resp.json::<serde_json::Value>().await
        .map_err(|e| anyhow!("Failed to parse Twitter JSON: {}", e))?;

    let text = data.get("text").and_then(|t| t.as_str()).unwrap_or("Twitter Post").to_string();
    let author = data.get("user").and_then(|u| u.get("name")).and_then(|n| n.as_str()).map(|s| s.to_string());

    // 1. Check for photos
    let mut photos = Vec::new();
    if let Some(p_array) = data.get("photos").and_then(|p| p.as_array()) {
        for photo in p_array {
            if let Some(img_url) = photo.get("url").and_then(|u| u.as_str()) {
                photos.push(img_url.to_string());
            }
        }
    }

    if !photos.is_empty() {
        return Ok(ExtractedMedia {
            media_types: None,
            title: text,
            thumbnail: photos.first().cloned(),
            video_url: None,
            audio_url: None,
            images: photos,
            is_photo: true,
            author,
        });
    }

    // 2. Check for video variants
    if let Some(video) = data.get("video") {
        let poster = video.get("poster").and_then(|p| p.as_str()).map(|s| s.to_string());
        if let Some(variants) = video.get("variants").and_then(|v| v.as_array()) {
            let mut highest_bitrate = 0;
            let mut best_url = None;

            for variant in variants {
                let content_type = variant.get("type").and_then(|t| t.as_str()).unwrap_or("");
                if content_type == "video/mp4" {
                    let bitrate = variant.get("bitrate").and_then(|b| b.as_i64()).unwrap_or(0);
                    if let Some(src) = variant.get("src").and_then(|s| s.as_str()) {
                        if bitrate >= highest_bitrate || best_url.is_none() {
                            highest_bitrate = bitrate;
                            best_url = Some(src.to_string());
                        }
                    }
                }
            }

            if let Some(v_url) = best_url {
                return Ok(ExtractedMedia {
            media_types: None,
                    title: text,
                    thumbnail: poster,
                    video_url: Some(v_url),
                    audio_url: None,
                    images: vec![],
                    is_photo: false,
                    author,
                });
            }
        }
    }

    Err(anyhow!("No media found in tweet"))
}

