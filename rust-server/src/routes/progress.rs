use super::queue::AppState;
use axum::{
    extract::{Query, State},
    http::StatusCode,
    response::{
        sse::{Event, KeepAlive, Sse},
        IntoResponse, Response,
    },
    Json,
};
use futures_util::Stream;
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;
use std::time::Duration;
use tokio_stream::StreamExt;

#[derive(Debug, Deserialize)]
pub struct ProgressQuery {
    pub id: String,
}

pub async fn get_progress(
    State(state): State<Arc<AppState>>,
    Query(query): Query<ProgressQuery>,
) -> Response {
    if query.id.trim().is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({ "error": "Missing id" }))).into_response();
    }

    // 1. Check queue in DB
    let schema = state.db.get_schema().await;
    if let Some(item) = schema.queue.iter().find(|i| i.id == query.id) {
        if item.status == "completed" {
            return Json(json!({ "progress": "Completed", "completed": true })).into_response();
        } else if item.status == "error" {
            return Json(json!({ "error": item.error.as_deref().unwrap_or("Download failed") })).into_response();
        } else if let Some(ref p) = item.progress {
            return Json(json!({ "progress": p })).into_response();
        }
    }

    // 2. Check temp file in OS temp dir
    let temp_progress = std::env::temp_dir().join(format!("{}.json", query.id));
    if temp_progress.exists() {
        if let Ok(content) = tokio::fs::read_to_string(&temp_progress).await {
            if let Ok(val) = serde_json::from_str::<serde_json::Value>(&content) {
                return Json(val).into_response();
            }
        }
    }

    Json(json!({ "progress": "Starting..." })).into_response()
}

pub async fn stream_progress(
    State(state): State<Arc<AppState>>,
    Query(query): Query<ProgressQuery>,
) -> Sse<impl Stream<Item = Result<Event, std::convert::Infallible>>> {
    let id = query.id;

    let stream = tokio_stream::wrappers::IntervalStream::new(tokio::time::interval(Duration::from_millis(250)))
        .map(move |_| {
            let id_clone = id.clone();
            let state_clone = state.clone();

            async move {
                let schema = state_clone.db.get_schema().await;
                let text = if let Some(item) = schema.queue.iter().find(|i| i.id == id_clone) {
                    if item.status == "completed" {
                        json!({ "progress": "Completed", "completed": true }).to_string()
                    } else if item.status == "error" {
                        json!({ "error": item.error.as_deref().unwrap_or("Download failed") }).to_string()
                    } else {
                        json!({ "progress": item.progress.as_deref().unwrap_or("Downloading...") }).to_string()
                    }
                } else {
                    let temp_progress = std::env::temp_dir().join(format!("{}.json", id_clone));
                    if temp_progress.exists() {
                        tokio::fs::read_to_string(&temp_progress).await.unwrap_or_else(|_| r#"{"progress":"Starting..."}"#.to_string())
                    } else {
                        r#"{"progress":"Starting..."}"#.to_string()
                    }
                };

                Event::default().data(text)
            }
        })
        .then(|fut| fut)
        .map(Ok);

    Sse::new(stream).keep_alive(KeepAlive::new().interval(Duration::from_secs(15)))
}

