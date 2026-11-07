use super::queue::AppState;
use axum::{
    extract::State,
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use serde_json::json;
use std::sync::Arc;
use tokio::process::Command;
use tracing::{error, info};

pub async fn handle_webhook(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    info!("Received push notification webhook from GitHub!");
    state.logs.add_log("Webhook received: Starting server update...", "info");

    let root_dir = state.root_dir.clone();
    let logs = state.logs.clone();

    // Spawn async background updater task
    tokio::spawn(async move {
        // 1. git pull origin main
        let pull_output = Command::new("git")
            .args(["pull", "origin", "main"])
            .current_dir(&root_dir)
            .output()
            .await;

        match pull_output {
            Ok(output) if output.status.success() => {
                let out_str = String::from_utf8_lossy(&output.stdout);
                info!("Git pull successful:\n{}", out_str);
                logs.add_log("Git pull origin main completed successfully", "info");

                // 2. Build Rust release binary if needed
                let build_output = Command::new("cargo")
                    .args(["build", "--release", "--manifest-path", "rust-server/Cargo.toml"])
                    .current_dir(&root_dir)
                    .output()
                    .await;

                if let Ok(b_out) = build_output {
                    if b_out.status.success() {
                        logs.add_log("Rust server recompiled successfully", "info");
                    }
                }
            }
            Ok(output) => {
                let err_str = String::from_utf8_lossy(&output.stderr);
                error!("Git pull failed: {}", err_str);
                logs.add_log(format!("Git pull failed: {}", err_str), "error");
            }
            Err(e) => {
                error!("Git command error: {}", e);
                logs.add_log(format!("Git update execution error: {}", e), "error");
            }
        }
    });

    (StatusCode::OK, Json(json!({ "message": "Webhook received! Updating server in background..." })))
}

