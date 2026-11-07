use super::queue::AppState;
use axum::{
    extract::{Query, State},
    response::IntoResponse,
    Json,
};
use serde::Deserialize;
use serde_json::json;
use std::sync::Arc;

#[derive(Debug, Deserialize)]
pub struct LibraryQuery {
    #[serde(rename = "accessKey")]
    pub access_key: Option<String>,
}

pub async fn get_library(
    State(state): State<Arc<AppState>>,
    Query(query): Query<LibraryQuery>,
) -> impl IntoResponse {
    let library = state.db.get_library(query.access_key.as_deref()).await;
    Json(json!({ "library": library }))
}

pub async fn delete_library(
    State(state): State<Arc<AppState>>,
) -> impl IntoResponse {
    let count = state.db.clear_library().await;
    state.logs.add_log(format!("Permanently cleared {} library files", count), "warn");
    Json(json!({ "success": true, "deletedCount": count }))
}

