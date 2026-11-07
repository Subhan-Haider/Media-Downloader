use super::queue::AppState;
use axum::{
    extract::State,
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;

#[derive(Debug, Deserialize)]
pub struct CookiesPayload {
    pub cookies: String,
    #[serde(rename = "type")]
    pub r#type: Option<String>,
}

pub async fn post_cookies(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<CookiesPayload>,
) -> impl IntoResponse {
    if payload.cookies.trim().is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({ "error": "Missing cookies string" }))).into_response();
    }

    let cookie_type = payload.r#type.as_deref().unwrap_or("youtube");
    let filename = match cookie_type {
        "instagram" => "instagram_cookies.txt",
        "tiktok" => "tiktok_cookies.txt",
        "facebook" => "facebook_cookies.txt",
        "tubitv" => "tubitv_cookies.txt",
        _ => "youtube_cookies.txt",
    };

    let data_dir = state.root_dir.join("data");
    if !data_dir.exists() {
        let _ = tokio::fs::create_dir_all(&data_dir).await;
    }

    let file_path = data_dir.join(filename);
    match tokio::fs::write(&file_path, &payload.cookies).await {
        Ok(_) => {
            state.logs.add_log(format!("Saved cookies for {}", cookie_type), "info");
            Json(json!({ "success": true })).into_response()
        }
        Err(e) => {
            (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": e.to_string() }))).into_response()
        }
    }
}

