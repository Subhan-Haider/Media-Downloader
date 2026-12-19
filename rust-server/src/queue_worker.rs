use crate::db::DbManager;
use crate::downloader::{ffmpeg, find_ffmpeg, find_ytdlp, ytdl, FastDownloader, HlsDownloader};
use crate::extractors::try_fast_extract;
use crate::logs::LogBuffer;
use crate::models::MediaItem;
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::Arc;
use tokio::sync::{Mutex, Semaphore};
use tokio::time::{sleep, Duration};
use tracing::{error, info};

pub struct QueueWorker {
    db: DbManager,
    logs: LogBuffer,
    root_dir: PathBuf,
    downloader: Arc<FastDownloader>,
    hls_downloader: Arc<HlsDownloader>,
    active_jobs: Arc<Mutex<HashSet<String>>>,
    concurrency_sem: Arc<Semaphore>,
}

impl QueueWorker {
    pub fn new(db: DbManager, logs: LogBuffer, root_dir: PathBuf) -> Self {
        Self {
            db,
            logs,
            root_dir,
            downloader: Arc::new(FastDownloader::new()),
            hls_downloader: Arc::new(HlsDownloader::new()),
            active_jobs: Arc::new(Mutex::new(HashSet::new())),
            concurrency_sem: Arc::new(Semaphore::new(3)), // Up to 3 parallel downloads
        }
    }

    pub fn start(self: Arc<Self>) {
        tokio::spawn(async move {
            info!("Rust concurrent background queue worker started (up to 3 parallel downloads).");
            loop {
                self.schedule_pending_jobs().await;
                sleep(Duration::from_millis(500)).await;
            }
        });
    }

    async fn schedule_pending_jobs(&self) {
        let schema = self.db.get_schema().await;
        let queued_items: Vec<MediaItem> = schema
            .queue
            .into_iter()
            .filter(|i| i.status == "queued")
            .collect();

        for item in queued_items {
            let mut active = self.active_jobs.lock().await;
            if active.contains(&item.id) {
                continue;
            }

            active.insert(item.id.clone());
            let worker = self.clone_parts();
            let item_clone = item.clone();

            tokio::spawn(async move {
                let _permit = worker.concurrency_sem.acquire().await;
                worker.process_item(item_clone).await;
                worker.active_jobs.lock().await.remove(&item.id);
            });
        }
    }

    fn clone_parts(&self) -> WorkerContext {
        WorkerContext {
            db: self.db.clone(),
            logs: self.logs.clone(),
            root_dir: self.root_dir.clone(),
            downloader: self.downloader.clone(),
            hls_downloader: self.hls_downloader.clone(),
            active_jobs: self.active_jobs.clone(),
            concurrency_sem: self.concurrency_sem.clone(),
        }
    }
}

struct WorkerContext {
    db: DbManager,
    logs: LogBuffer,
    root_dir: PathBuf,
    downloader: Arc<FastDownloader>,
    hls_downloader: Arc<HlsDownloader>,
    active_jobs: Arc<Mutex<HashSet<String>>>,
    concurrency_sem: Arc<Semaphore>,
}

impl WorkerContext {
    async fn process_item(&self, item: MediaItem) {
        let id = item.id.clone();
        info!("Processing queue download: id={}, url={}", id, item.url);
        self.logs.add_log(format!("Starting download for {}", id), "info");

        let is_audio = item.filename.ends_with(".mp3");
        let is_image = matches!(
            item.filename.split('.').last().unwrap_or(""),
            "jpg" | "jpeg" | "png" | "webp"
        );

        self.db.update_queue_item(
            &id,
            Some("downloading".to_string()),
            Some("Starting download...".to_string()),
            None,
            None,
        ).await;

        let res = self.download_item(&item, is_audio, is_image).await;

        match res {
            Ok(final_filename) => {
                info!("Download completed for {}", id);
                self.db.update_queue_item(&id, None, Some("Completed".to_string()), None, Some(final_filename)).await;
                self.db.move_to_library(&id).await;
                self.logs.add_log(format!("Completed download: {}", id), "info");
            }
            Err(e) => {
                error!("Download error for {}: {}", id, e);
                self.db.update_queue_item(
                    &id,
                    Some("error".to_string()),
                    None,
                    Some(e.to_string()),
                    None,
                ).await;
                self.logs.add_log(format!("Failed download {}: {}", id, e), "error");
            }
        }
    }

    async fn download_item(&self, item: &MediaItem, is_audio: bool, is_image: bool) -> anyhow::Result<String> {
        let id = &item.id;
        let url = &item.url;
        let library_dir = self.db.library_dir();

        // 1. Fast Native Scraper (Instagram, TikTok, Twitter/X, Reddit)
        if let Some(media) = try_fast_extract(self.downloader.client(), url).await {
            info!("Fast extractor succeeded for {}", url);
            if !media.title.is_empty() {
                self.db.rename_item(id, &media.title, None).await;
            }

            if media.is_photo && !media.images.is_empty() {
                let total = media.images.len();
                let post_title = if media.title.is_empty() { "Media Post".to_string() } else { media.title.clone() };

                // First image uses current queue item
                let img_url = &media.images[0];
                let first_ext = if media.media_types.as_ref().and_then(|t| t.first()).map(String::as_str) == Some("video") { "mp4" } else { "jpg" };
                let filename = format!("{}.{}", id, first_ext);
                let dest = library_dir.join(&filename);
                self.downloader.download_file(img_url, &dest, None, None).await?;

                // Download extra carousel images into library if present
                for (idx, extra_img_url) in media.images.iter().enumerate().skip(1) {
                    let extra_id = format!("{}_{}", id, idx);
                    let ext = if media.media_types.as_ref().and_then(|t| t.get(idx)).map(String::as_str) == Some("video") { "mp4" } else { "jpg" };
                    let extra_filename = format!("{}.{}", extra_id, ext);
                    let extra_dest = library_dir.join(&extra_filename);
                    if self.downloader.download_file(extra_img_url, &extra_dest, None, None).await.is_ok() {
                        let now = std::time::SystemTime::now()
                            .duration_since(std::time::UNIX_EPOCH)
                            .unwrap_or_default()
                            .as_millis() as i64;
                        let extra_item = MediaItem {
                            id: extra_id.clone(),
                            url: item.url.clone(),
                            title: format!("{} ({}/{})", post_title, idx + 1, total),
                            filename: extra_filename,
                            thumbnail: Some(extra_img_url.clone()),
                            duration: None,
                            status: "completed".to_string(),
                            added_at: now,
                            is_private: item.is_private,
                            owner_key: item.owner_key.clone(),
                            user_email: item.user_email.clone(),
                            progress: Some("Completed".to_string()),
                            error: None,
                        };
                        self.db.add_to_queue(extra_item).await;
                        self.db.move_to_library(&extra_id).await;
                    }
                }

                return Ok(filename);
            } else if let Some(v_url) = media.video_url {
                // Parallel chunked video download
                let filename = format!("{}.mp4", id);
                let dest = library_dir.join(&filename);
                let db_clone = self.db.clone();
                let id_clone = id.clone();

                let progress_cb = Arc::new(move |p: crate::downloader::chunked::DownloadProgress| {
                    let db = db_clone.clone();
                    let id_str = id_clone.clone();
                    tokio::spawn(async move {
                        let text = if let Some(pct) = p.percent {
                            if let Some(eta) = p.eta_seconds {
                                format!("Downloading {:.1}% ({:.1} MB/s, ETA {:02}:{:02})", pct, p.speed_mbps, eta / 60, eta % 60)
                            } else {
                                format!("Downloading {:.1}% ({:.1} MB/s)", pct, p.speed_mbps)
                            }
                        } else {
                            format!("Downloading ({:.1} MB/s)...", p.speed_mbps)
                        };
                        db.update_queue_item(&id_str, None, Some(text), None, None).await;
                    });
                });

                self.downloader.download_file(&v_url, &dest, None, Some(progress_cb)).await?;
                self.apply_watermark_if_enabled(&dest, is_audio).await;
                return Ok(filename);
            }
        }

        // 2. Fast Parallel HLS (.m3u8) Downloader
        if url.contains(".m3u8") {
            info!("Detected HLS playlist stream for {}", id);
            let filename = format!("{}.mp4", id);
            let dest = library_dir.join(&filename);

            let db_clone = self.db.clone();
            let id_clone = id.clone();
            let progress_cb = Arc::new(move |completed: usize, total: usize, pct: f32| {
                let db = db_clone.clone();
                let id_str = id_clone.clone();
                tokio::spawn(async move {
                    db.update_queue_item(
                        &id_str,
                        None,
                        Some(format!("Downloading HLS {:.1}% ({}/{})", pct, completed, total)),
                        None,
                        None,
                    ).await;
                });
            });

            self.hls_downloader.download_hls(url, &dest, None, Some(progress_cb)).await?;
            self.apply_watermark_if_enabled(&dest, is_audio).await;
            return Ok(filename);
        }

        // 3. Direct image or video
        let is_direct_image = url.ends_with(".jpg")
            || url.ends_with(".jpeg")
            || url.ends_with(".png")
            || url.ends_with(".webp")
            || is_image;

        let is_direct_video = (url.ends_with(".mp4") || url.ends_with(".webm")) && !url.contains("youtube.com");

        if is_direct_image || is_direct_video {
            let ext = if is_direct_image {
                url.split('?').next().unwrap_or(url).split('.').last().unwrap_or("jpg")
            } else {
                "mp4"
            };
            let filename = format!("{}.{}", id, ext);
            let dest_path = library_dir.join(&filename);

            let db_clone = self.db.clone();
            let id_clone = id.clone();
            let progress_cb = Arc::new(move |p: crate::downloader::chunked::DownloadProgress| {
                let db = db_clone.clone();
                let id_str = id_clone.clone();
                tokio::spawn(async move {
                    let text = if let Some(pct) = p.percent {
                        if let Some(eta) = p.eta_seconds {
                            format!("Downloading {:.1}% ({:.1} MB/s, ETA {:02}:{:02})", pct, p.speed_mbps, eta / 60, eta % 60)
                        } else {
                            format!("Downloading {:.1}% ({:.1} MB/s)", pct, p.speed_mbps)
                        }
                    } else {
                        format!("Downloading ({:.1} MB/s)...", p.speed_mbps)
                    };
                    db.update_queue_item(&id_str, None, Some(text), None, None).await;
                });
            });

            self.downloader.download_file(url, &dest_path, None, Some(progress_cb)).await?;
            self.apply_watermark_if_enabled(&dest_path, is_audio).await;
            return Ok(filename);
        }

        // 4. yt-dlp based download (YouTube, etc.)
        let ytdlp_bin = find_ytdlp(&self.root_dir)
            .ok_or_else(|| anyhow::anyhow!("yt-dlp binary not found in PATH or node_modules"))?;
        let ffmpeg_bin = find_ffmpeg(&self.root_dir);

        let ext = if is_audio { "mp3" } else { "mp4" };
        let output_template = library_dir.join(format!("{}.%(ext)s", id));

        let db_clone = self.db.clone();
        let id_clone = id.clone();
        let progress_cb = Arc::new(move |progress_msg: String| {
            let db = db_clone.clone();
            let id_str = id_clone.clone();
            tokio::spawn(async move {
                db.update_queue_item(&id_str, None, Some(progress_msg), None, None).await;
            });
        });

        let settings = self.db.get_settings().await;
        let cookies_path = if url.contains("instagram.com") {
            self.root_dir.join("data/instagram_cookies.txt")
        } else if url.contains("tiktok.com") {
            self.root_dir.join("data/tiktok_cookies.txt")
        } else if url.contains("tubitv.com") {
            self.root_dir.join("data/tubitv_cookies.txt")
        } else {
            self.root_dir.join("data/youtube_cookies.txt")
        };

        let options = ytdl::YtdlOptions {
            url: url.clone(),
            output_path: output_template,
            extract_audio: is_audio,
            audio_format: if is_audio { Some("mp3".to_string()) } else { None },
            quality: "1080".to_string(),
            embed_subs: false,
            cookies_file: if cookies_path.exists() { Some(cookies_path) } else { None },
            proxy_url: settings.proxy_url.clone(),
        };

        ytdl::run_ytdlp(&ytdlp_bin, ffmpeg_bin.as_deref(), options, Some(progress_cb)).await?;

        let final_filename = format!("{}.{}", id, ext);
        let final_path = library_dir.join(&final_filename);
        self.apply_watermark_if_enabled(&final_path, is_audio).await;

        Ok(final_filename)
    }

    async fn apply_watermark_if_enabled(&self, file_path: &std::path::Path, is_audio: bool) {
        let settings = self.db.get_settings().await;
        if settings.enable_watermark && !is_audio && file_path.exists() {
            if let Some(ffmpeg_bin) = find_ffmpeg(&self.root_dir) {
                let wm_png = self.root_dir.join("public/watermark.png");
                let _ = ffmpeg::apply_watermark(
                    &ffmpeg_bin,
                    file_path,
                    &wm_png,
                    settings.watermark_position.as_deref().unwrap_or("bottom-right"),
                    settings.watermark_opacity.unwrap_or(1.0),
                    settings.watermark_size.unwrap_or(120),
                ).await;
            }
        }

        // Guarantee MP4 faststart (moov atom at beginning) for instant scrubbing & playback
        if !is_audio && file_path.exists() && file_path.extension().and_then(|s| s.to_str()) == Some("mp4") {
            if let Some(ffmpeg_bin) = find_ffmpeg(&self.root_dir) {
                let _ = ffmpeg::optimize_mp4_faststart(&ffmpeg_bin, file_path).await;
            }
        }
    }
}
