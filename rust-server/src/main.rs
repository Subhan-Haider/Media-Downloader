mod cache;
mod db;
mod discord;
mod downloader;
mod extractors;
mod logs;
mod models;
mod queue_worker;
mod routes;

use cache::FastCache;
use db::DbManager;
use discord::DiscordNotifier;
use logs::LogBuffer;
use queue_worker::QueueWorker;
use routes::{create_router, AppState};
use std::net::SocketAddr;
use std::sync::Arc;
use tracing::info;
use tracing_subscriber::{layer::SubscriberExt, util::SubscriberInitExt};

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    tracing_subscriber::registry()
        .with(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,rust_server=debug".into()),
        )
        .with(tracing_subscriber::fmt::layer())
        .init();

    // Determine project root directory
    let current_dir = std::env::current_dir()?;
    let root_dir = if current_dir.join("package.json").exists() {
        current_dir
    } else if let Some(parent) = current_dir.parent() {
        if parent.join("package.json").exists() {
            parent.to_path_buf()
        } else {
            current_dir
        }
    } else {
        current_dir
    };

    info!("Project root directory: {:?}", root_dir);

    // Initialize Database and Logs
    let db = DbManager::new(&root_dir).await;
    let logs = LogBuffer::new();
    logs.add_log("Rust Media Downloader backend started", "info");

    // Start background queue worker
    let worker = Arc::new(QueueWorker::new(db.clone(), logs.clone(), root_dir.clone()));
    worker.start();

    let cache = FastCache::new();
    let discord = Arc::new(DiscordNotifier::new());

    // Build AppState
    let state = Arc::new(AppState {
        db,
        logs,
        root_dir,
        cache,
        discord,
    });

    let app = create_router(state);

    let port: u16 = std::env::var("PORT")
        .or_else(|_| std::env::var("RUST_PORT"))
        .ok()
        .and_then(|p| p.parse().ok())
        .unwrap_or(4000);

    let addr = SocketAddr::from(([0, 0, 0, 0], port));
    info!("🚀 Rust Media Downloader listening on http://127.0.0.1:{}", port);
    info!("⚡ Multi-threaded chunked downloads & Zero-copy streaming active");

    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app).await?;

    Ok(())
}
