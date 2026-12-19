use super::tiktok::ExtractedMedia;
use anyhow::{anyhow, Result};
use serde::Deserialize;
use std::path::Path;
use tokio::process::Command;

#[derive(Debug, Deserialize)]
struct HelperOutput {
    success: bool,
    title: Option<String>,
    images: Option<Vec<String>>,
    thumbnail: Option<String>,
    is_video: Option<bool>,
    video_url: Option<String>,
    media_types: Option<Vec<String>>,
    error: Option<String>,
}

pub async fn extract_instagram(url: &str) -> Result<ExtractedMedia> {
    let py_bin = if cfg!(windows) { "python" } else { "python3" };

    // Find instaloader_helper.py in workspace root or parent
    let helper_path = if Path::new("instaloader_helper.py").exists() {
        "instaloader_helper.py"
    } else if Path::new("../instaloader_helper.py").exists() {
        "../instaloader_helper.py"
    } else {
        "instaloader_helper.py"
    };

    let cookies_path = if Path::new("data/instagram_cookies.txt").exists() {
        Some("data/instagram_cookies.txt")
    } else if Path::new("../data/instagram_cookies.txt").exists() {
        Some("../data/instagram_cookies.txt")
    } else {
        None
    };

    let mut cmd = Command::new(py_bin);
    cmd.arg(helper_path).arg(url);

    if let Some(c_path) = cookies_path {
        cmd.arg(c_path);
    }

    let output = cmd.output().await.map_err(|e| anyhow!("Failed to execute Python helper: {}", e))?;

    let stdout_str = String::from_utf8_lossy(&output.stdout);
    if let Ok(helper_res) = serde_json::from_str::<HelperOutput>(stdout_str.trim()) {
        if helper_res.success {
            let images = helper_res.images.unwrap_or_default();
            let is_video = helper_res.is_video.unwrap_or(false);
            let video_url = helper_res.video_url;

            return Ok(ExtractedMedia {
                title: helper_res.title.unwrap_or_else(|| "Instagram Post".to_string()),
                thumbnail: helper_res.thumbnail.or_else(|| images.first().cloned()),
                video_url,
                audio_url: None,
                images: images.clone(),
                is_photo: !is_video || !images.is_empty(),
                media_types: helper_res.media_types,
                author: None,
            });
        } else if let Some(err) = helper_res.error {
            return Err(anyhow!("{}", err));
        }
    }

    Err(anyhow!("Could not extract Instagram media: {}", stdout_str.trim()))
}

