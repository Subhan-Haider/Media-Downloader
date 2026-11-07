use std::path::{Path, PathBuf};

pub fn find_ytdlp(root_dir: &Path) -> Option<PathBuf> {
    // 1. Try PATH
    if let Ok(path) = which::which("yt-dlp") {
        return Some(path);
    }

    // 2. Try node_modules in root_dir
    let candidates = [
        root_dir.join("node_modules/youtube-dl-exec/bin/yt-dlp.exe"),
        root_dir.join("node_modules/youtube-dl-exec/bin/yt-dlp"),
        root_dir.join("../node_modules/youtube-dl-exec/bin/yt-dlp.exe"),
        root_dir.join("../node_modules/youtube-dl-exec/bin/yt-dlp"),
    ];

    for candidate in candidates {
        if candidate.exists() {
            return Some(candidate);
        }
    }

    None
}

pub fn find_ffmpeg(root_dir: &Path) -> Option<PathBuf> {
    // 1. Try PATH
    if let Ok(path) = which::which("ffmpeg") {
        return Some(path);
    }

    // 2. Try node_modules in root_dir
    let candidates = [
        root_dir.join("node_modules/ffmpeg-static/ffmpeg.exe"),
        root_dir.join("node_modules/ffmpeg-static/ffmpeg"),
        root_dir.join("../node_modules/ffmpeg-static/ffmpeg.exe"),
        root_dir.join("../node_modules/ffmpeg-static/ffmpeg"),
    ];

    for candidate in candidates {
        if candidate.exists() {
            return Some(candidate);
        }
    }

    None
}

