pub mod admin;
pub mod cookies;
pub mod download;
pub mod health;
pub mod library;
pub mod media;
pub mod metadata;
pub mod progress;
pub mod queue;
pub mod settings;
pub mod subscriptions;
pub mod thumbnail;
pub mod webhook;

pub use queue::AppState;

use axum::{
    http::StatusCode,
    response::IntoResponse,
    routing::{get, post},
    Json, Router,
};
use serde_json::json;
use std::sync::Arc;
use tower_http::cors::{Any, CorsLayer};
use tower_http::trace::TraceLayer;

async fn fallback_not_found() -> impl IntoResponse {
    (
        StatusCode::NOT_FOUND,
        Json(json!({
            "error": "Not Found",
            "status": 404
        })),
    )
}

pub fn create_router(state: Arc<AppState>) -> Router {
    let cors = CorsLayer::new()
        .allow_origin(Any)
        .allow_methods(Any)
        .allow_headers(Any);

    Router::new()
        .fallback(fallback_not_found)
        .route("/api/health", get(health::health_check))
        .route(
            "/api/queue",
            get(queue::get_queue)
                .post(queue::post_queue)
                .delete(queue::delete_queue)
                .patch(queue::patch_queue),
        )
        .route("/api/download", get(download::handle_download))
        .route("/api/metadata", post(metadata::handle_metadata))
        .route("/api/progress", get(progress::get_progress))
        .route("/api/progress/stream", get(progress::stream_progress))
        .route("/api/webhook", post(webhook::handle_webhook))
        .route("/webhook", post(webhook::handle_webhook))
        .route(
            "/api/library",
            get(library::get_library).delete(library::delete_library),
        )
        .route(
            "/api/media/{id}",
            get(media::get_media)
                .delete(media::delete_media)
                .patch(media::patch_media),
        )
        .route("/api/media/{id}/convert", post(media::convert_media))
        .route("/api/thumbnail", get(thumbnail::get_thumbnail))
        .route(
            "/api/settings",
            get(settings::get_settings).post(settings::post_settings),
        )
        .route(
            "/api/subscriptions",
            get(subscriptions::get_subscriptions).post(subscriptions::post_subscriptions),
        )
        .route("/api/cookies", post(cookies::post_cookies))
        .route("/api/admin/stats", get(admin::get_admin_stats))
        .route(
            "/api/admin/logs",
            get(admin::get_admin_logs).delete(admin::delete_admin_logs),
        )
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}
