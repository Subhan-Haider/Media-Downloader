use anyhow::{anyhow, Result};
use reqwest::header::USER_AGENT;
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ExtractedMedia {
    pub title: String,
    pub thumbnail: Option<String>,
    pub video_url: Option<String>,
    pub audio_url: Option<String>,
    pub images: Vec<String>,
    pub is_photo: bool,
    pub media_types: Option<Vec<String>>,
    pub author: Option<String>,
}

pub async fn resolve_tiktok_url(client: &reqwest::Client, raw_url: &str) -> String {
    if raw_url.contains("vm.tiktok.com") || raw_url.contains("vt.tiktok.com") || raw_url.contains("/t/") {
        if let Ok(resp) = client
            .head(raw_url)
            .header(
                USER_AGENT,
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
            )
            .send()
            .await
        {
            return resp.url().to_string();
        }
    }
    raw_url.to_string()
}

pub async fn extract_tiktok(client: &reqwest::Client, raw_url: &str) -> Result<ExtractedMedia> {
    let resolved_url = resolve_tiktok_url(client, raw_url).await;

    // 1. TikWM API
    let params = [
        ("url", resolved_url.as_str()),
        ("count", "12"),
        ("cursor", "0"),
        ("web", "1"),
        ("hd", "1"),
    ];

    if let Ok(resp) = client
        .post("https://www.tikwm.com/api/")
        .form(&params)
        .header(
            USER_AGENT,
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        )
        .header("Referer", "https://www.tikwm.com/")
        .send()
        .await
    {
        if let Ok(val) = resp.json::<serde_json::Value>().await {
            if val.get("code").and_then(|c| c.as_i64()) == Some(0) {
                if let Some(data) = val.get("data") {
                    let mut images = Vec::new();
                    if let Some(imgs) = data.get("images").and_then(|i| i.as_array()) {
                        for img in imgs {
                            if let Some(s) = img.as_str() {
                                images.push(s.to_string());
                            }
                        }
                    }

                    let is_photo = !images.is_empty() || resolved_url.contains("/photo/");
                    let title = data.get("title").and_then(|t| t.as_str()).unwrap_or("TikTok Post").to_string();
                    let thumbnail = data.get("cover").and_then(|c| c.as_str()).map(|s| s.to_string())
                        .or_else(|| images.first().cloned());
                    let video_url = data.get("hdplay").and_then(|v| v.as_str())
                        .or_else(|| data.get("play").and_then(|v| v.as_str()))
                        .map(|s| s.to_string());
                    let audio_url = data.get("music").and_then(|m| m.as_str()).map(|s| s.to_string());
                    let author = data.get("author").and_then(|a| a.get("nickname").or_else(|| a.get("unique_id"))).and_then(|n| n.as_str()).map(|s| s.to_string());

                    return Ok(ExtractedMedia {
            media_types: None,
                        title,
                        thumbnail,
                        video_url,
                        audio_url,
                        images,
                        is_photo,
                        author,
                    });
                }
            }
        }
    }

    // 2. LoveTik fallback
    let lovetik_params = [("query", resolved_url.as_str())];
    if let Ok(resp) = client
        .post("https://lovetik.com/api/ajax/search")
        .form(&lovetik_params)
        .header(
            USER_AGENT,
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        )
        .send()
        .await
    {
        if let Ok(val) = resp.json::<serde_json::Value>().await {
            if val.get("status").and_then(|s| s.as_str()) == Some("ok") {
                let title = val.get("desc").and_then(|d| d.as_str()).unwrap_or("TikTok Post").to_string();
                let thumbnail = val.get("cover").and_then(|c| c.as_str()).map(|s| s.to_string());
                let author = val.get("author").and_then(|a| a.as_str()).map(|s| s.to_string());

                let mut video_url = None;
                if let Some(links) = val.get("links").and_then(|l| l.as_array()) {
                    for link in links {
                        if let Some(url_str) = link.get("a").and_then(|a| a.as_str()) {
                            video_url = Some(url_str.to_string());
                            break;
                        }
                    }
                }

                return Ok(ExtractedMedia {
            media_types: None,
                    title,
                    thumbnail,
                    video_url,
                    audio_url: None,
                    images: vec![],
                    is_photo: false,
                    author,
                });
            }
        }
    }

    Err(anyhow!("Failed to extract TikTok media"))
}

