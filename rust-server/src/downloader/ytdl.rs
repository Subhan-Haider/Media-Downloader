use anyhow::{anyhow, Result};
use regex::Regex;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::Arc;
use tokio::io::{AsyncBufReadExt, BufReader};
use tokio::process::Command;

pub struct YtdlOptions {
    pub url: String,
    pub output_path: PathBuf,
    pub extract_audio: bool,
    pub audio_format: Option<String>,
    pub quality: String, // "1080", "720", "best", etc.
    pub embed_subs: bool,
    pub cookies_file: Option<PathBuf>,
    pub proxy_url: Option<String>,
}

pub type YtdlProgressCallback = Arc<dyn Fn(String) + Send + Sync>;

pub async fn run_ytdlp(
    ytdlp_bin: &Path,
    ffmpeg_bin: Option<&Path>,
    options: YtdlOptions,
    progress_cb: Option<YtdlProgressCallback>,
) -> Result<()> {
    let mut cmd = Command::new(ytdlp_bin);

    // Format selection string
    let format_string = if options.extract_audio {
        "bestaudio".to_string()
    } else if options.quality == "best" {
        "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080][ext=mp4]/best".to_string()
    } else {
        format!(
            "bestvideo[height<={}][ext=mp4]+bestaudio[ext=m4a]/best[height<={}][ext=mp4]/best",
            options.quality, options.quality
        )
    };

    cmd.arg("-f").arg(&format_string);
    cmd.arg("-o").arg(&options.output_path);
    cmd.arg("--no-warnings");
    cmd.arg("--no-check-certificates");
    cmd.arg("--concurrent-fragments").arg("4");

    if let Some(ffmpeg) = ffmpeg_bin {
        cmd.arg("--ffmpeg-location").arg(ffmpeg);
    }

    if options.extract_audio {
        cmd.arg("-x");
        cmd.arg("--audio-format").arg(options.audio_format.as_deref().unwrap_or("mp3"));
    } else {
        cmd.arg("--merge-output-format").arg("mp4");
    }

    if options.embed_subs {
        cmd.arg("--write-auto-subs");
        cmd.arg("--embed-subs");
    }

    if let Some(cookies) = options.cookies_file {
        if cookies.exists() {
            cmd.arg("--cookies").arg(cookies);
        }
    }

    if let Some(proxy) = options.proxy_url {
        if !proxy.is_empty() {
            cmd.arg("--proxy").arg(proxy);
        }
    }

    cmd.arg(&options.url);

    cmd.stdout(Stdio::piped());
    cmd.stderr(Stdio::piped());

    let mut child = cmd.spawn().map_err(|e| anyhow!("Failed to spawn yt-dlp: {}", e))?;

    let stdout = child.stdout.take().ok_or_else(|| anyhow!("Failed to capture stdout"))?;
    let stderr = child.stderr.take().ok_or_else(|| anyhow!("Failed to capture stderr"))?;

    let progress_regex = Regex::new(r"\[download\]\s+([\d\.]+)%").unwrap();
    let cb_clone = progress_cb.clone();

    // Read stdout concurrently
    let stdout_task = tokio::spawn(async move {
        let mut reader = BufReader::new(stdout).lines();
        while let Ok(Some(line)) = reader.next_line().await {
            if let Some(caps) = progress_regex.captures(&line) {
                if let Some(pct) = caps.get(1) {
                    if let Some(ref cb) = cb_clone {
                        cb(format!("Downloading {}%...", pct.as_str()));
                    }
                }
            } else if line.contains("Merging formats into") {
                if let Some(ref cb) = cb_clone {
                    cb("Merging Video & Audio...".to_string());
                }
            } else if line.contains("Extracting audio") || line.contains("Destination:") && line.ends_with(".mp3") {
                if let Some(ref cb) = cb_clone {
                    cb("Converting to MP3...".to_string());
                }
            } else if line.contains("Embedding subtitles") {
                if let Some(ref cb) = cb_clone {
                    cb("Embedding Subtitles...".to_string());
                }
            }
        }
    });

    // Read stderr concurrently to capture error message
    let stderr_task = tokio::spawn(async move {
        let mut reader = BufReader::new(stderr).lines();
        let mut last_lines = Vec::new();
        while let Ok(Some(line)) = reader.next_line().await {
            last_lines.push(line);
            if last_lines.len() > 10 {
                last_lines.remove(0);
            }
        }
        last_lines.join("\n")
    });

    let status = child.wait().await?;
    let _ = stdout_task.await;
    let error_output = stderr_task.await.unwrap_or_default();

    if !status.success() {
        return Err(anyhow!(
            "yt-dlp exited with code {}: {}",
            status.code().unwrap_or(-1),
            error_output
        ));
    }

    Ok(())
}

pub async fn fetch_ytdlp_json(ytdlp_bin: &Path, url: &str, proxy_url: Option<&str>) -> Result<serde_json::Value> {
    let mut cmd = Command::new(ytdlp_bin);
    cmd.arg("--dump-single-json");
    cmd.arg("--no-warnings");
    cmd.arg("--ignore-errors");
    cmd.arg("--no-check-certificates");
    cmd.arg("--format").arg("all");

    if let Some(proxy) = proxy_url {
        if !proxy.is_empty() {
            cmd.arg("--proxy").arg(proxy);
        }
    }

    cmd.arg(url);
    cmd.stdout(Stdio::piped());
    cmd.stderr(Stdio::null());

    let output = cmd.output().await.map_err(|e| anyhow!("Failed to run yt-dlp metadata: {}", e))?;
    if !output.status.success() {
        return Err(anyhow!("yt-dlp metadata failed with status {}", output.status));
    }

    let json_str = String::from_utf8_lossy(&output.stdout);
    let val: serde_json::Value = serde_json::from_str(&json_str)
        .map_err(|e| anyhow!("Failed to parse yt-dlp metadata JSON: {}", e))?;
    Ok(val)
}
