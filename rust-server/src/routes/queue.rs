use crate::cache::FastCache;
use crate::db::DbManager;
use crate::discord::DiscordNotifier;
use crate::logs::LogBuffer;
use crate::models::{AddQueueRequest, MediaItem, PatchQueueRequest};
use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;
use uuid::Uuid;

#[derive(Clone)]
pub struct AppState {
    pub db: DbManager,
    pub logs: LogBuffer,
    pub root_dir: std::path::PathBuf,
    pub cache: FastCache,
    pub discord: Arc<DiscordNotifier>,
}

#[derive(Debug, Deserialize)]
pub struct QueueQuery {
    pub id: Option<String>,
    pub action: Option<String>,
    #[serde(rename = "accessKey")]
    pub access_key: Option<String>,
}

pub async fn get_queue(
    State(state): State<Arc<AppState>>,
    Query(query): Query<QueueQuery>,
) -> impl IntoResponse {
    let queue = state.db.get_queue(query.access_key.as_deref()).await;
    Json(json!({ "queue": queue }))
}

pub async fn post_queue(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<AddQueueRequest>,
) -> impl IntoResponse {
    if payload.url.trim().is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({ "error": "URL is required" }))).into_response();
    }

    // IP Banning & Access Key Checks
    let _settings = state.db.get_settings().await;

    if let Some(ref key) = payload.access_key {
        if state.db.check_access_key(key).await.is_none() && state.db.has_access_keys().await {
            return (StatusCode::FORBIDDEN, Json(json!({ "error": "Invalid access key" }))).into_response();
        }
    } else if state.db.has_access_keys().await {
        return (StatusCode::FORBIDDEN, Json(json!({ "error": "Access key is required" }))).into_response();
    }

    let id = Uuid::new_v4().to_string().replace('-', "")[..16].to_string();
    let is_audio = payload.r#type == "audio";
    let is_image = payload.r#type == "image";
    let ext = if is_audio { "mp3" } else if is_image { "jpg" } else { "mp4" };
    let filename = format!("{}.{}", id, ext);

    let item = MediaItem {
        id: id.clone(),
        url: payload.url.clone(),
        title: "Fetching metadata...".to_string(),
        filename,
        status: "queued".to_string(),
        progress: Some("Queued in Rust engine".to_string()),
        thumbnail: None,
        duration: None,
        error: None,
        added_at: chrono::Utc::now().timestamp_millis(),
        is_private: payload.is_private,
        owner_key: payload.access_key,
        user_email: payload.user_email,
    };

    state.db.add_to_queue(item).await;
    state.logs.add_log(format!("Added to queue: {}", payload.url), "info");
    state.discord.notify("queued", "New Download Queued", &payload.url, &id);

    (StatusCode::OK, Json(json!({ "success": true, "id": id }))).into_response()
}

pub async fn delete_queue(
    State(state): State<Arc<AppState>>,
    Query(query): Query<QueueQuery>,
) -> impl IntoResponse {
    if let Some(action) = query.action {
        if action == "kill_all" {
            state.db.clear_all_queue().await;
            state.logs.add_log("Cleared entire queue", "warn");
            state.discord.notify("cancelled", "All queue items cleared", "", "");
            return Json(json!({ "success": true })).into_response();
        }
    }

    if let Some(id) = query.id {
        state.db.cancel_queue_item(&id).await;
        state.logs.add_log(format!("Cancelled item {}", id), "warn");
        state.discord.notify("cancelled", "Download cancelled", "", &id);
        return Json(json!({ "success": true })).into_response();
    }

    state.db.clear_errors_from_queue().await;
    Json(json!({ "success": true })).into_response()
}

pub async fn patch_queue(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<PatchQueueRequest>,
) -> impl IntoResponse {
    let success = state.db.rename_item(&payload.id, &payload.title, None).await;
    if success {
        Json(json!({ "success": true })).into_response()
    } else {
        (StatusCode::NOT_FOUND, Json(json!({ "error": "Item not found" }))).into_response()
    }
}
