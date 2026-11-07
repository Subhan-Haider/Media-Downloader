use anyhow::{anyhow, Result};
use std::path::Path;
use tokio::process::Command;
use tracing::{info, warn};

pub async fn apply_watermark(
    ffmpeg_bin: &Path,
    file_path: &Path,
    watermark_png: &Path,
    position: &str,
    opacity: f64,
    size: u32,
) -> Result<()> {
    if !watermark_png.exists() || !file_path.exists() {
        return Ok(());
    }

    let ext = file_path.extension().and_then(|s| s.to_str()).unwrap_or("mp4");
    let is_video = matches!(ext, "mp4" | "mkv" | "webm");
    let is_image = matches!(ext, "jpg" | "jpeg" | "png" | "webp");

    if !is_video && !is_image {
        return Ok(());
    }

    let overlay_coord = match position {
        "bottom-left" => "(W*0.03):H-h-(H*0.03)",
        "top-right" => "W-w-(W*0.03):(H*0.03)",
        "top-left" => "(W*0.03):(H*0.03)",
        "center" => "(W-w)/2:(H-h)/2",
        _ => "W-w-(W*0.03):H-h-(H*0.03)", // bottom-right default
    };

    let temp_output = file_path.with_extension(format!("watermark.{}", ext));

    let mut cmd = Command::new(ffmpeg_bin);
    cmd.arg("-i").arg(file_path);
    cmd.arg("-i").arg(watermark_png);
    cmd.arg("-filter_complex").arg(format!(
        "[1:v]scale=-1:{},format=rgba,colorchannelmixer=aa={}[logo];[0:v][logo]overlay={}",
        size, opacity, overlay_coord
    ));

    if is_video {
        cmd.args(["-c:a", "copy", "-c:v", "libx264", "-preset", "fast", "-movflags", "+faststart"]);
    } else {
        cmd.args(["-frames:v", "1", "-update", "1"]);
    }

    cmd.arg("-y").arg(&temp_output);

    let output = cmd.output().await.map_err(|e| anyhow!("FFmpeg spawn error: {}", e))?;
    if output.status.success() && temp_output.exists() {
        let _ = tokio::fs::remove_file(file_path).await;
        let _ = tokio::fs::rename(temp_output, file_path).await;
        info!("Watermark applied successfully with +faststart to {:?}", file_path);
        Ok(())
    } else {
        let err = String::from_utf8_lossy(&output.stderr);
        warn!("Watermark ffmpeg failed: {}", err);
        if temp_output.exists() {
            let _ = tokio::fs::remove_file(temp_output).await;
        }
        Err(anyhow!("Watermark failed: {}", err))
    }
}

pub async fn convert_part_to_mp4(ffmpeg_bin: &Path, old_path: &Path, new_path: &Path) -> Result<()> {
    let mut cmd = Command::new(ffmpeg_bin);
    cmd.arg("-y");
    cmd.arg("-i").arg(old_path);
    cmd.args(["-c", "copy", "-movflags", "+faststart"]);
    cmd.arg(new_path);

    let output = cmd.output().await.map_err(|e| anyhow!("Failed to run ffmpeg: {}", e))?;
    if !output.status.success() {
        return Err(anyhow!("ffmpeg remux failed"));
    }

    if old_path.exists() {
        let _ = tokio::fs::remove_file(old_path).await;
    }

    Ok(())
}

pub async fn optimize_mp4_faststart(ffmpeg_bin: &Path, file_path: &Path) -> Result<()> {
    let ext = file_path.extension().and_then(|s| s.to_str()).unwrap_or("");
    if ext != "mp4" {
        return Ok(());
    }

    let temp_faststart = file_path.with_extension("faststart.mp4");
    let mut cmd = Command::new(ffmpeg_bin);
    cmd.args(["-y", "-i"])
        .arg(file_path)
        .args(["-c", "copy", "-movflags", "+faststart"])
        .arg(&temp_faststart);

    let output = cmd.output().await.map_err(|e| anyhow!("Faststart error: {}", e))?;
    if output.status.success() && temp_faststart.exists() {
        let _ = tokio::fs::remove_file(file_path).await;
        let _ = tokio::fs::rename(temp_faststart, file_path).await;
        info!("Optimized MP4 with +faststart (instant seeking) for {:?}", file_path);
    } else if temp_faststart.exists() {
        let _ = tokio::fs::remove_file(temp_faststart).await;
    }
    Ok(())
}
