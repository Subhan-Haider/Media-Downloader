use super::queue::AppState;
use crate::downloader::{find_ytdlp, ytdl};
use crate::extractors::try_fast_extract;
use crate::models::{MetadataRequest, MetadataResponse};
use axum::{
    extract::State,
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use reqwest::Client;
use serde_json::json;
use std::sync::Arc;
use std::time::Duration;

pub async fn handle_metadata(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<MetadataRequest>,
) -> impl IntoResponse {
    let url = payload.url.trim();
    if url.is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({ "error": "URL is required" }))).into_response();
    }

    // 0. Check in-memory fast cache
    if let Some(cached) = state.cache.get_metadata(url).await {
        return Json(cached).into_response();
    }

    // 1. Direct image or video URL
    let is_direct_image = url.ends_with(".jpg")
        || url.ends_with(".jpeg")
        || url.ends_with(".png")
        || url.ends_with(".webp")
        || url.contains("preview.redd.it")
        || url.contains("i.redd.it");

    let is_direct_video = url.ends_with(".mp4") || url.ends_with(".webm");

    if is_direct_image {
        let resp = MetadataResponse {
            title: "Direct Image".to_string(),
            thumbnail: Some(url.to_string()),
            duration: None,
            qualities: vec![],
            is_photo: true,
            photo_count: 1,
            is_direct: true,
            direct_type: Some("image".to_string()),
            file_size_mb: None,
        };
        state.cache.set_metadata(url, resp, Duration::from_secs(900)).await;
        if let Some(res) = state.cache.get_metadata(url).await {
            return Json(res).into_response();
        }
    }

    if is_direct_video {
        let resp = MetadataResponse {
            title: "Direct Video".to_string(),
            thumbnail: None,
            duration: None,
            qualities: vec!["1080".to_string(), "720".to_string()],
            is_photo: false,
            photo_count: 0,
            is_direct: true,
            direct_type: Some("video".to_string()),
            file_size_mb: None,
        };
        state.cache.set_metadata(url, resp, Duration::from_secs(900)).await;
        if let Some(res) = state.cache.get_metadata(url).await {
            return Json(res).into_response();
        }
    }

    // 2. High-speed native scrapers (TikTok, Twitter/X, Reddit)
    let client = Client::new();
    if let Some(media) = try_fast_extract(&client, url).await {
        let resp = MetadataResponse {
            title: media.title,
            thumbnail: media.thumbnail,
            duration: None,
            qualities: if media.is_photo { vec![] } else { vec!["1080".to_string(), "720".to_string()] },
            is_photo: media.is_photo,
            photo_count: media.images.len(),
            is_direct: false,
            direct_type: if media.is_photo { Some("image".to_string()) } else { Some("video".to_string()) },
            file_size_mb: None,
        };
        state.cache.set_metadata(url, resp, Duration::from_secs(900)).await;
        if let Some(res) = state.cache.get_metadata(url).await {
            return Json(res).into_response();
        }
    }

    // 3. Fallback to yt-dlp metadata
    let ytdlp_bin = match find_ytdlp(&state.root_dir) {
        Some(b) => b,
        None => return (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "yt-dlp binary not found" }))).into_response(),
    };

    let settings = state.db.get_settings().await;
    match ytdl::fetch_ytdlp_json(&ytdlp_bin, url, settings.proxy_url.as_deref()).await {
        Ok(info) => {
            let title = info.get("title").and_then(|v| v.as_str()).unwrap_or("Untitled").to_string();
            let thumbnail = info.get("thumbnail").and_then(|v| v.as_str()).map(|s| s.to_string());
            let duration = info.get("duration").and_then(|v| v.as_i64()).map(|d| {
                let mins = d / 60;
                let secs = d % 60;
                format!("{}:{:02}", mins, secs)
            });

            // Collect available qualities
            let mut qualities: Vec<String> = vec![];
            if let Some(formats) = info.get("formats").and_then(|f| f.as_array()) {
                for f in formats {
                    if let Some(h) = f.get("height").and_then(|h| h.as_i64()) {
                        let q = format!("{}", h);
                        if !qualities.contains(&q) && h >= 360 {
                            qualities.push(q);
                        }
                    }
                }
            }

            if qualities.is_empty() {
                qualities = vec!["1080".to_string(), "720".to_string(), "480".to_string()];
            } else {
                qualities.sort_by(|a, b| {
                    let a_num: i64 = a.parse().unwrap_or(0);
                    let b_num: i64 = b.parse().unwrap_or(0);
                    b_num.cmp(&a_num)
                });
            }

            let resp = MetadataResponse {
                title,
                thumbnail,
                duration,
                qualities,
                is_photo: false,
                photo_count: 0,
                is_direct: false,
                direct_type: None,
                file_size_mb: None,
            };

            state.cache.set_metadata(url, resp, Duration::from_secs(900)).await;
            if let Some(res) = state.cache.get_metadata(url).await {
                return Json(res).into_response();
            }
            (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Cache write failed" }))).into_response()
        }
        Err(e) => {
            (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e.to_string() }))).into_response()
        }
    }
}
