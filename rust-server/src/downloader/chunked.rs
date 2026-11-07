use anyhow::{anyhow, Result};
use futures_util::StreamExt;
use reqwest::header::{HeaderMap, ACCEPT_RANGES, CONTENT_LENGTH, RANGE, USER_AGENT};
use std::path::Path;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::Instant;
use tokio::fs::OpenOptions;
use tokio::io::{AsyncSeekExt, AsyncWriteExt};
use tokio::task::JoinSet;
use tracing::info;

#[allow(dead_code)]
pub struct DownloadProgress {
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub percent: Option<f32>,
    pub speed_mbps: f32,
    pub eta_seconds: Option<u64>,
}

pub type ProgressCallback = Arc<dyn Fn(DownloadProgress) + Send + Sync>;

pub struct FastDownloader {
    client: reqwest::Client,
}

impl FastDownloader {
    pub fn new() -> Self {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(300))
            .build()
            .unwrap_or_default();
        Self { client }
    }

    pub fn client(&self) -> &reqwest::Client {
        &self.client
    }

    pub async fn download_file(
        &self,
        url: &str,
        dest_path: &Path,
        headers: Option<HeaderMap>,
        progress_cb: Option<ProgressCallback>,
    ) -> Result<u64> {
        let mut req = self.client.get(url);
        if let Some(h) = headers {
            req = req.headers(h);
        } else {
            req = req.header(
                USER_AGENT,
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
            );
        }

        let resp = req.send().await.map_err(|e| anyhow!("Request failed: {}", e))?;
        if !resp.status().is_success() {
            return Err(anyhow!("HTTP error status: {}", resp.status()));
        }

        let total_size = resp.headers().get(CONTENT_LENGTH)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.parse::<u64>().ok());

        let accepts_ranges = resp.headers().get(ACCEPT_RANGES)
            .and_then(|v| v.to_str().ok())
            .map(|v| v.to_lowercase().contains("bytes"))
            .unwrap_or(false);

        // For large files (> 5MB) that support byte-ranges, use concurrent chunked downloading
        const MIN_CHUNK_THRESHOLD: u64 = 5 * 1024 * 1024;
        const NUM_CHUNKS: u64 = 4;

        if let Some(total) = total_size {
            if accepts_ranges && total >= MIN_CHUNK_THRESHOLD {
                return self.download_parallel_chunks(url, dest_path, total, NUM_CHUNKS, progress_cb).await;
            }
        }

        // Single connection high-speed streaming
        self.stream_to_file(resp, dest_path, total_size, progress_cb).await
    }

    async fn stream_to_file(
        &self,
        resp: reqwest::Response,
        dest_path: &Path,
        total_size: Option<u64>,
        progress_cb: Option<ProgressCallback>,
    ) -> Result<u64> {
        let mut file = OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(true)
            .open(dest_path)
            .await?;

        let start_time = Instant::now();
        let mut downloaded: u64 = 0;
        let mut stream = resp.bytes_stream();

        while let Some(chunk_res) = stream.next().await {
            let chunk = chunk_res.map_err(|e| anyhow!("Stream read error: {}", e))?;
            file.write_all(&chunk).await?;
            downloaded += chunk.len() as u64;

            if let Some(ref cb) = progress_cb {
                let elapsed = start_time.elapsed().as_secs_f32().max(0.01);
                let speed_mbps = (downloaded as f32 / elapsed) / 1_048_576.0;
                let percent = total_size.map(|t| (downloaded as f32 / t as f32) * 100.0);
                let eta = total_size.and_then(|t| {
                    if speed_mbps > 0.05 && t > downloaded {
                        Some(((t - downloaded) as f32 / (speed_mbps * 1_048_576.0)) as u64)
                    } else {
                        None
                    }
                });

                cb(DownloadProgress {
                    downloaded_bytes: downloaded,
                    total_bytes: total_size,
                    percent,
                    speed_mbps,
                    eta_seconds: eta,
                });
            }
        }

        file.flush().await?;
        Ok(downloaded)
    }

    async fn download_parallel_chunks(
        &self,
        url: &str,
        dest_path: &Path,
        total_size: u64,
        num_chunks: u64,
        progress_cb: Option<ProgressCallback>,
    ) -> Result<u64> {
        info!("Starting parallel segmented download: {} bytes across {} connections", total_size, num_chunks);

        // Pre-allocate the file to size
        {
            let file = OpenOptions::new()
                .create(true)
                .write(true)
                .truncate(true)
                .open(dest_path)
                .await?;
            file.set_len(total_size).await?;
        }

        let start_time = Instant::now();
        let chunk_size = total_size / num_chunks;
        let shared_downloaded = Arc::new(AtomicU64::new(0));
        let mut set = JoinSet::new();

        for i in 0..num_chunks {
            let start = i * chunk_size;
            let end = if i == num_chunks - 1 {
                total_size - 1
            } else {
                (i + 1) * chunk_size - 1
            };

            let client = self.client.clone();
            let url = url.to_string();
            let dest_path = dest_path.to_path_buf();
            let downloaded_counter = shared_downloaded.clone();
            let cb = progress_cb.clone();

            set.spawn(async move {
                let range_header = format!("bytes={}-{}", start, end);
                let resp = client
                    .get(&url)
                    .header(RANGE, range_header)
                    .header(
                        USER_AGENT,
                        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
                    )
                    .send()
                    .await
                    .map_err(|e| anyhow!("Chunk {} failed: {}", i, e))?;

                if !resp.status().is_success() {
                    return Err(anyhow!("Chunk {} returned status: {}", i, resp.status()));
                }

                let mut file = OpenOptions::new().write(true).open(&dest_path).await?;
                file.seek(std::io::SeekFrom::Start(start)).await?;

                let mut stream = resp.bytes_stream();
                while let Some(chunk_res) = stream.next().await {
                    let chunk = chunk_res?;
                    file.write_all(&chunk).await?;
                    let current = downloaded_counter.fetch_add(chunk.len() as u64, Ordering::Relaxed) + chunk.len() as u64;

                    if let Some(ref progress) = cb {
                        let elapsed = start_time.elapsed().as_secs_f32().max(0.01);
                        let speed_mbps = (current as f32 / elapsed) / 1_048_576.0;
                        let percent = (current as f32 / total_size as f32) * 100.0;
                        let eta = if speed_mbps > 0.05 && total_size > current {
                            Some(((total_size - current) as f32 / (speed_mbps * 1_048_576.0)) as u64)
                        } else {
                            None
                        };

                        progress(DownloadProgress {
                            downloaded_bytes: current,
                            total_bytes: Some(total_size),
                            percent: Some(percent),
                            speed_mbps,
                            eta_seconds: eta,
                        });
                    }
                }

                file.flush().await?;
                Ok::<(), anyhow::Error>(())
            });
        }

        while let Some(res) = set.join_next().await {
            match res {
                Ok(chunk_res) => chunk_res?,
                Err(join_err) => return Err(anyhow!("Chunk task error: {}", join_err)),
            }
        }

        Ok(total_size)
    }
}
