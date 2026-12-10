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
pub struct UpdateSettingsPayload {
    pub settings: Option<serde_json::Value>,
}

pub async fn get_settings(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let settings = state.db.get_settings().await;
    let access_keys_required = state.db.has_access_keys().await;

    Json(json!({
        "settings": settings,
        "accessKeysRequired": access_keys_required
    }))
}

pub async fn post_settings(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<UpdateSettingsPayload>,
) -> impl IntoResponse {
    if let Some(new_settings) = payload.settings {
        let saved = state.db.update_settings(|current| {
            if let Some(days) = new_settings.get("autoDeleteDays").and_then(|v| v.as_i64()) {
                current.auto_delete_days = days;
            }
            if let Some(wm) = new_settings.get("enableWatermark").and_then(|v| v.as_bool()) {
                current.enable_watermark = wm;
            }
            if let Some(enhance) = new_settings.get("enableImageZoomEnhance").and_then(|v| v.as_bool()) {
                current.enable_image_zoom_enhance = enhance;
            }
            if let Some(theme) = new_settings.get("themeColor").and_then(|v| v.as_str()) {
                current.theme_color = Some(theme.to_string());
            }
            if let Some(title) = new_settings.get("siteTitle").and_then(|v| v.as_str()) {
                current.site_title = Some(title.to_string());
            }
            if let Some(desc) = new_settings.get("siteDescription").and_then(|v| v.as_str()) {
                current.site_description = Some(desc.to_string());
            }
            if let Some(pos) = new_settings.get("watermarkPosition").and_then(|v| v.as_str()) {
                current.watermark_position = Some(pos.to_string());
            }
            if let Some(opacity) = new_settings.get("watermarkOpacity").and_then(|v| v.as_f64()) {
                current.watermark_opacity = Some(opacity);
            }
            if let Some(size) = new_settings.get("watermarkSize").and_then(|v| v.as_u64()) {
                current.watermark_size = Some(size as u32);
            }
            if let Some(proxy) = new_settings.get("proxyUrl").and_then(|v| v.as_str()) {
                current.proxy_url = Some(proxy.to_string());
            }
        }).await;
        if let Err(error) = saved {
            tracing::error!("Failed to save settings: {}", error);
            return (StatusCode::INTERNAL_SERVER_ERROR, Json(json!({ "error": "Could not save settings" }))).into_response();
        }

        state.logs.add_log("Updated application settings", "info");
        Json(json!({ "success": true })).into_response()
    } else {
        (StatusCode::BAD_REQUEST, Json(json!({ "error": "Invalid payload" }))).into_response()
    }
}

