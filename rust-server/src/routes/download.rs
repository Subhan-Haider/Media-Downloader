use super::queue::AppState;
use crate::downloader::{find_ffmpeg, find_ytdlp, ytdl};
use axum::{
    body::Body,
    extract::{Query, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;
use tokio_util::io::ReaderStream;
use uuid::Uuid;

#[derive(Debug, Deserialize)]
#[allow(dead_code)]
pub struct DownloadQuery {
    pub url: String,
    pub itag: Option<String>,
    pub title: Option<String>,
    #[serde(rename = "mergeAudio")]
    pub merge_audio: Option<bool>,
    #[serde(rename = "extractAudio")]
    pub extract_audio: Option<bool>,
    #[serde(rename = "embedSubs")]
    pub embed_subs: Option<bool>,
    pub id: Option<String>,
    pub ext: Option<String>,
}

pub async fn handle_download(
    State(state): State<Arc<AppState>>,
    Query(query): Query<DownloadQuery>,
) -> Response {
    if query.url.trim().is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({ "error": "Invalid URL" }))).into_response();
    }

    let title = query.title.as_deref().unwrap_or("media");
    let safe_title: String = title
        .chars()
        .map(|c| if r#"/\?%*:|"<> "#.contains(c) { '-' } else { c })
        .collect();

    let is_direct_image = query.url.ends_with(".jpg")
        || query.url.ends_with(".jpeg")
        || query.url.ends_with(".png")
        || query.url.ends_with(".webp")
        || query.itag.as_deref() == Some("direct_image");

    let is_direct_video = query.itag.as_deref() == Some("direct_video")
        || (query.url.ends_with(".mp4") && !query.url.contains("youtube.com"));

    // 1. Direct image streaming
    if is_direct_image {
        let client = reqwest::Client::new();
        match client.get(&query.url).send().await {
            Ok(resp) if resp.status().is_success() => {
                let content_type = resp
                    .headers()
                    .get(header::CONTENT_TYPE)
                    .and_then(|v| v.to_str().ok())
                    .unwrap_or("image/jpeg")
                    .to_string();

                let ext = if content_type.contains("png") { "png" } else if content_type.contains("webp") { "webp" } else { "jpg" };
                let disposition = format!(r#"attachment; filename="{}.{}""#, safe_title, ext);

                let stream = resp.bytes_stream();
                let body = Body::from_stream(stream);

                let mut headers = HeaderMap::new();
                headers.insert(header::CONTENT_TYPE, HeaderValue::from_str(&content_type).unwrap());
                headers.insert(header::CONTENT_DISPOSITION, HeaderValue::from_str(&disposition).unwrap());

                return (StatusCode::OK, headers, body).into_response();
            }
            _ => {
                return (StatusCode::BAD_GATEWAY, Json(json!({ "error": "Failed to fetch direct image" }))).into_response();
            }
        }
    }

    // 2. Direct video streaming
    if is_direct_video {
        let client = reqwest::Client::new();
        match client.get(&query.url).send().await {
            Ok(resp) if resp.status().is_success() => {
                let disposition = format!(r#"attachment; filename="{}.mp4""#, safe_title);
                let stream = resp.bytes_stream();
                let body = Body::from_stream(stream);

                let mut headers = HeaderMap::new();
                headers.insert(header::CONTENT_TYPE, HeaderValue::from_static("video/mp4"));
                headers.insert(header::CONTENT_DISPOSITION, HeaderValue::from_str(&disposition).unwrap());

                return (StatusCode::OK, headers, body).into_response();
            }
            _ => {
                return (StatusCode::BAD_GATEWAY, Json(json!({ "error": "Failed to fetch direct video" }))).into_response();
            }
        }
    }

    // 3. Process with yt-dlp & ffmpeg to temporary file, then stream back
    let ytdlp_bin = match find_ytdlp(&state.root_dir) {
        Some(b) => b,
        None => return (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "yt-dlp binary not found" }))).into_response(),
    };
    let ffmpeg_bin = find_ffmpeg(&state.root_dir);

    let extract_audio = query.extract_audio.unwrap_or(false);
    let container_ext = if extract_audio { "mp3" } else { query.ext.as_deref().unwrap_or("mp4") };
    let temp_id = query.id.unwrap_or_else(|| Uuid::new_v4().to_string());
    let temp_dir = std::env::temp_dir();
    let temp_file = temp_dir.join(format!("{}.{}", temp_id, container_ext));

    let options = ytdl::YtdlOptions {
        url: query.url.clone(),
        output_path: temp_file.clone(),
        extract_audio,
        audio_format: if extract_audio { Some("mp3".to_string()) } else { None },
        quality: query.itag.unwrap_or_else(|| "1080".to_string()),
        embed_subs: query.embed_subs.unwrap_or(false),
        cookies_file: None,
        proxy_url: None,
    };

    match ytdl::run_ytdlp(&ytdlp_bin, ffmpeg_bin.as_deref(), options, None).await {
        Ok(_) => {
            if let Ok(file) = tokio::fs::File::open(&temp_file).await {
                let stream = ReaderStream::new(file);
                let body = Body::from_stream(stream);

                let content_type = if extract_audio { "audio/mpeg" } else { "video/mp4" };
                let disposition = format!(r#"attachment; filename="{}.{}""#, safe_title, container_ext);

                let mut headers = HeaderMap::new();
                headers.insert(header::CONTENT_TYPE, HeaderValue::from_static(content_type));
                headers.insert(header::CONTENT_DISPOSITION, HeaderValue::from_str(&disposition).unwrap());

                // Note: file can be cleaned up later or by OS temp cleanup
                (StatusCode::OK, headers, body).into_response()
            } else {
                (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Failed to read downloaded file" }))).into_response()
            }
        }
        Err(e) => {
            (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e.to_string() }))).into_response()
        }
    }
}
