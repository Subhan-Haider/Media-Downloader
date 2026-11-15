use super::queue::AppState;
use crate::downloader::{ffmpeg, find_ffmpeg};
use axum::{
    body::Body,
    extract::{Path, Query, State},
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;
use tokio::io::{AsyncReadExt, AsyncSeekExt};
use tokio_util::io::ReaderStream;

const CHUNK_BUFFER_SIZE: usize = 65536; // 64KB async stream buffer
const MAX_RANGE_CHUNK: u64 = 4 * 1024 * 1024; // 4MB per unconstrained range request for instant seeking

#[derive(Debug, Deserialize)]
pub struct MediaQuery {
    pub download: Option<bool>,
    pub enhance: Option<bool>,
}

pub async fn get_media(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Query(query): Query<MediaQuery>,
    headers: HeaderMap,
) -> Response {
    let schema = state.db.get_schema().await;
    let maybe_item = schema.library.iter().find(|i| i.id == id)
        .or_else(|| schema.queue.iter().find(|i| i.id == id))
        .cloned();

    let item = match maybe_item {
        Some(i) => i,
        None => {
            // Reload DB from disk in case Next.js updated db.json
            state.db.reload().await;
            let refreshed = state.db.get_schema().await;
            let refreshed_item = refreshed.library.iter().find(|i| i.id == id)
                .or_else(|| refreshed.queue.iter().find(|i| i.id == id))
                .cloned();

            match refreshed_item {
                Some(i) => i,
                None => {
                    // Check disk directly in library directory
                    let mut found_file: Option<String> = None;
                    if let Ok(mut entries) = tokio::fs::read_dir(state.db.library_dir()).await {
                        while let Ok(Some(entry)) = entries.next_entry().await {
                            let name = entry.file_name().to_string_lossy().to_string();
                            if name.starts_with(&id) {
                                found_file = Some(name);
                                break;
                            }
                        }
                    }

                    match found_file {
                        Some(fname) => crate::models::MediaItem {
                            id: id.clone(),
                            title: fname.clone(),
                            url: String::new(),
                            filename: fname,
                            status: "completed".to_string(),
                            progress: None,
                            thumbnail: None,
                            duration: None,
                            error: None,
                            added_at: 0,
                            is_private: false,
                            owner_key: None,
                            user_email: None,
                        },
                        None => return (StatusCode::NOT_FOUND, "File not found").into_response(),
                    }
                }
            }
        }
    };

    if item.is_private {
        let cookie_str = headers.get(header::COOKIE).and_then(|c| c.to_str().ok()).unwrap_or("");
        if !cookie_str.contains("session=") {
            return (StatusCode::FORBIDDEN, "Access denied: this media is private").into_response();
        }
    }

    let is_img = item.filename.ends_with(".jpg")
        || item.filename.ends_with(".jpeg")
        || item.filename.ends_with(".png")
        || item.filename.ends_with(".webp");

    let file_path = if query.enhance == Some(true) && is_img {
        let enhanced_filename = format!(".enhanced_{}", item.filename);
        let enhanced_path = state.db.library_dir().join(&enhanced_filename);
        if !enhanced_path.exists() {
            let py_bin = if cfg!(windows) { "python" } else { "python3" };
            let orig_path = state.db.library_dir().join(&item.filename);
            let _ = tokio::process::Command::new(py_bin)
                .arg("image_enhancer.py")
                .arg(&orig_path)
                .arg(&enhanced_path)
                .arg("2.0")
                .output()
                .await;
        }
        if enhanced_path.exists() {
            enhanced_path
        } else {
            state.db.library_dir().join(&item.filename)
        }
    } else {
        state.db.library_dir().join(&item.filename)
    };

    let meta = match tokio::fs::metadata(&file_path).await {
        Ok(m) => m,
        Err(_) => return (StatusCode::NOT_FOUND, "File not found on disk").into_response(),
    };

    let file_size = meta.len();
    let mtime = meta.modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_secs())
        .unwrap_or(0);

    let mime_type = mime_guess::from_path(&file_path)
        .first_or_octet_stream()
        .to_string();

    let safe_title: String = item
        .title
        .chars()
        .map(|c| if r#"/\?%*:|"<> "#.contains(c) { '-' } else { c })
        .collect();

    let ext = item.filename.split('.').last().unwrap_or("mp4");

    let mut response_headers = HeaderMap::new();
    response_headers.insert(header::ACCEPT_RANGES, HeaderValue::from_static("bytes"));
    response_headers.insert(
        header::CACHE_CONTROL,
        HeaderValue::from_static("public, max-age=604800, immutable"),
    );

    let etag = format!(r#""{}-{}""#, file_size, mtime);
    if let Ok(val) = HeaderValue::from_str(&etag) {
        response_headers.insert(header::ETAG, val);
    }

    if query.download.unwrap_or(false) {
        let disposition = format!(r#"attachment; filename="{}.{}""#, safe_title, ext);
        if let Ok(val) = HeaderValue::from_str(&disposition) {
            response_headers.insert(header::CONTENT_DISPOSITION, val);
        }
    } else {
        let disposition = format!(r#"inline; filename="{}.{}""#, safe_title, ext);
        if let Ok(val) = HeaderValue::from_str(&disposition) {
            response_headers.insert(header::CONTENT_DISPOSITION, val);
        }
    }

    // High-performance HTTP 206 Partial Content (range requests for instant seeking)
    if let Some(range_header) = headers.get(header::RANGE).and_then(|h| h.to_str().ok()) {
        if let Some(range_str) = range_header.strip_prefix("bytes=") {
            let parts: Vec<&str> = range_str.split('-').collect();
            let start: u64 = parts[0].parse().unwrap_or(0);
            
            // If browser didn't specify an end byte (e.g. "bytes=1048576-"),
            // cap to 4MB chunk so video starts playing immediately without waiting for entire file!
            let end: u64 = if parts.len() > 1 && !parts[1].is_empty() {
                parts[1].parse().unwrap_or(file_size - 1).min(file_size - 1)
            } else {
                (start + MAX_RANGE_CHUNK - 1).min(file_size - 1)
            };

            if start <= end && start < file_size {
                let chunk_size = end - start + 1;
                let mut file = match tokio::fs::File::open(&file_path).await {
                    Ok(f) => f,
                    Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
                };

                if let Err(_) = file.seek(std::io::SeekFrom::Start(start)).await {
                    return StatusCode::INTERNAL_SERVER_ERROR.into_response();
                }

                let stream = ReaderStream::with_capacity(file.take(chunk_size), CHUNK_BUFFER_SIZE);
                let body = Body::from_stream(stream);

                response_headers.insert(header::CONTENT_TYPE, HeaderValue::from_str(&mime_type).unwrap());
                response_headers.insert(
                    header::CONTENT_RANGE,
                    HeaderValue::from_str(&format!("bytes {}-{}/{}", start, end, file_size)).unwrap(),
                );
                response_headers.insert(header::CONTENT_LENGTH, HeaderValue::from(chunk_size));

                return (StatusCode::PARTIAL_CONTENT, response_headers, body).into_response();
            }
        }
    }

    // Full file streaming (with 64KB buffer capacity)
    let file = match tokio::fs::File::open(&file_path).await {
        Ok(f) => f,
        Err(_) => return StatusCode::INTERNAL_SERVER_ERROR.into_response(),
    };

    let stream = ReaderStream::with_capacity(file, CHUNK_BUFFER_SIZE);
    let body = Body::from_stream(stream);

    response_headers.insert(header::CONTENT_TYPE, HeaderValue::from_str(&mime_type).unwrap());
    response_headers.insert(header::CONTENT_LENGTH, HeaderValue::from(file_size));

    (StatusCode::OK, response_headers, body).into_response()
}

pub async fn delete_media(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let success = state.db.delete_library_item(&id).await;
    if success {
        state.logs.add_log(format!("Deleted library item: {}", id), "info");
        Json(json!({ "success": true })).into_response()
    } else {
        (StatusCode::NOT_FOUND, Json(json!({ "error": "Item not found" }))).into_response()
    }
}

#[derive(Debug, Deserialize)]
pub struct PatchMediaPayload {
    #[serde(rename = "isPrivate")]
    pub is_private: Option<bool>,
}

pub async fn patch_media(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
    Json(payload): Json<PatchMediaPayload>,
) -> impl IntoResponse {
    if let Some(is_private) = payload.is_private {
        let ok = state.db.update_library_privacy(&id, is_private).await;
        if ok {
            return (StatusCode::OK, Json(json!({ "success": true, "isPrivate": is_private }))).into_response();
        } else {
            return (StatusCode::NOT_FOUND, Json(json!({ "error": "Item not found" }))).into_response();
        }
    }
    (StatusCode::BAD_REQUEST, Json(json!({ "error": "Missing isPrivate in payload" }))).into_response()
}

pub async fn convert_media(
    State(state): State<Arc<AppState>>,
    Path(id): Path<String>,
) -> impl IntoResponse {
    let schema = state.db.get_schema().await;
    let item = match schema.library.iter().find(|i| i.id == id) {
        Some(i) => i.clone(),
        None => return (StatusCode::NOT_FOUND, Json(json!({ "error": "Item not found" }))).into_response(),
    };

    if !item.filename.ends_with(".part") {
        return (StatusCode::BAD_REQUEST, Json(json!({ "error": "Not a .part file" }))).into_response();
    }

    let ffmpeg_bin = match find_ffmpeg(&state.root_dir) {
        Some(b) => b,
        None => return (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "FFmpeg not found" }))).into_response(),
    };

    let old_filename = item.filename;
    let new_filename = old_filename.replace(".part", ".mp4");
    let old_path = state.db.library_dir().join(&old_filename);
    let new_path = state.db.library_dir().join(&new_filename);

    match ffmpeg::convert_part_to_mp4(&ffmpeg_bin, &old_path, &new_path).await {
        Ok(_) => {
            state.db.rename_item(&id, &item.title, Some(&new_filename)).await;
            state.logs.add_log(format!("Remuxed {} to .mp4 with +faststart", id), "info");
            Json(json!({ "success": true, "filename": new_filename })).into_response()
        }
        Err(e) => {
            (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e.to_string() }))).into_response()
        }
    }
}
