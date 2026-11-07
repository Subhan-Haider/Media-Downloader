use super::queue::AppState;
use axum::{
    extract::State,
    response::IntoResponse,
    Json,
};
use serde_json::json;
use std::sync::Arc;
use sysinfo::{CpuRefreshKind, Disks, MemoryRefreshKind, RefreshKind, System};

pub async fn get_admin_stats() -> impl IntoResponse {
    let mut total_mem = 0;
    let mut used_mem = 0;
    let mut free_mem = 0;
    let mut cpu_cores = 0;
    let mut cpu_model = "Unknown".to_string();

    if let Ok(mut sys) = System::new_with_specifics(
        RefreshKind::nothing()
            .with_cpu(CpuRefreshKind::everything())
            .with_memory(MemoryRefreshKind::everything()),
    ) {
        sys.refresh_memory();
        sys.refresh_cpu_all();

        total_mem = sys.total_memory();
        used_mem = sys.used_memory();
        free_mem = sys.free_memory();

        let cpus = sys.cpus();
        cpu_cores = cpus.len();
        if let Some(first) = cpus.first() {
            cpu_model = first.brand().to_string();
        }
    }

    let os_name = System::name().unwrap_or_else(|_| "Windows".to_string());
    let os_release = System::os_version().unwrap_or_default();
    let uptime = System::uptime().unwrap_or_default();

    let (disk_total, disk_available) = match Disks::new_with_refreshed_list() {
        Ok(d_list) => d_list.first().map(|d| (d.total_space(), d.available_space())).unwrap_or((0, 0)),
        Err(_) => (0, 0),
    };

    Json(json!({
        "success": true,
        "data": {
            "memory": {
                "total": total_mem,
                "used": used_mem,
                "free": free_mem,
            },
            "cpu": {
                "cores": cpu_cores,
                "model": cpu_model,
                "loadAvg": [0.0, 0.0, 0.0],
            },
            "os": {
                "platform": os_name,
                "release": os_release,
                "uptime": uptime,
            },
            "disk": {
                "total": disk_total,
                "available": disk_available,
            },
            "engine": {
                "runtime": "Rust (Axum + Tokio)",
                "fastMode": true
            }
        }
    }))
}

pub async fn get_admin_logs(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    let logs = state.logs.get_logs();
    Json(json!({ "logs": logs }))
}

pub async fn delete_admin_logs(State(state): State<Arc<AppState>>) -> impl IntoResponse {
    state.logs.clear();
    Json(json!({ "success": true }))
}
