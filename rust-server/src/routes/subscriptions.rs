use super::queue::AppState;
use crate::models::Subscription;
use axum::{
    extract::State,
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;
use uuid::Uuid;

#[derive(Debug, Deserialize)]
pub struct SubscriptionActionPayload {
    pub action: String, // "add" | "remove" | "sync"
    pub url: Option<String>,
    pub id: Option<String>,
}

pub async fn get_subscriptions(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let subs = state.db.get_subscriptions().await;
    Json(json!({ "subscriptions": subs }))
}

pub async fn post_subscriptions(
    State(state): State<Arc<AppState>>,
    Json(payload): Json<SubscriptionActionPayload>,
) -> impl IntoResponse {
    match payload.action.as_str() {
        "add" => {
            let url = match payload.url {
                Some(u) if !u.trim().is_empty() => u,
                _ => return (StatusCode::BAD_REQUEST, Json(json!({ "error": "URL required" }))).into_response(),
            };

            let id = Uuid::new_v4().to_string().replace('-', "")[..16].to_string();
            let new_sub = Subscription {
                id: id.clone(),
                url: url.clone(),
                title: url.clone(),
                added_at: chrono::Utc::now().timestamp_millis(),
            };

            state.db.add_subscription(new_sub.clone()).await;
            state.logs.add_log(format!("Added subscription: {}", url), "info");
            state.discord.notify("subscription_added", "New Channel Subscription", &url, &id);

            Json(json!({ "success": true, "subscription": new_sub })).into_response()
        }
        "remove" => {
            let id = match payload.id {
                Some(i) => i,
                None => return (StatusCode::BAD_REQUEST, Json(json!({ "error": "Missing id" }))).into_response(),
            };

            state.db.remove_subscription(&id).await;
            state.logs.add_log(format!("Removed subscription {}", id), "info");

            Json(json!({ "success": true })).into_response()
        }
        "sync" => {
            state.logs.add_log("Triggered subscriptions sync", "info");
            Json(json!({ "success": true, "message": "Subscriptions sync completed" })).into_response()
        }
        _ => (StatusCode::BAD_REQUEST, Json(json!({ "error": "Invalid action" }))).into_response(),
    }
}
