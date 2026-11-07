use anyhow::{anyhow, Result};
use reqwest::header::{HeaderMap, HeaderName, HeaderValue, USER_AGENT};
use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use tokio::fs::OpenOptions;
use tokio::io::AsyncWriteExt;
use tokio::sync::Semaphore;
use tokio::task::JoinSet;
use tracing::info;
use url::Url;

pub type HlsProgressCallback = Arc<dyn Fn(usize, usize, f32) + Send + Sync>;

pub struct HlsDownloader {
    client: reqwest::Client,
}

impl HlsDownloader {
    pub fn new() -> Self {
        let client = reqwest::Client::builder()
            .timeout(std::time::Duration::from_secs(60))
            .build()
            .unwrap_or_default();
        Self { client }
    }

    pub async fn download_hls(
        &self,
        m3u8_url: &str,
        dest_path: &Path,
        custom_headers: Option<HashMap<String, String>>,
        progress_cb: Option<HlsProgressCallback>,
    ) -> Result<u64> {
        let base_url = Url::parse(m3u8_url)?;

        let mut headers = HeaderMap::new();
        headers.insert(
            USER_AGENT,
            HeaderValue::from_static(
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
            ),
        );

        if let Some(h) = custom_headers {
            for (k, v) in h {
                if let (Ok(name), Ok(val)) = (HeaderName::from_bytes(k.as_bytes()), HeaderValue::from_str(&v)) {
                    headers.insert(name, val);
                }
            }
        }

        // 1. Fetch the playlist
        let playlist_resp = self.client.get(m3u8_url).headers(headers.clone()).send().await?;
        let playlist_text = playlist_resp.text().await?;

        // 2. Check if master playlist
        let mut target_playlist_url = m3u8_url.to_string();
        let mut target_playlist_text = playlist_text.clone();

        if playlist_text.contains("#EXT-X-STREAM-INF") {
            // Find highest bandwidth variant
            let mut best_bandwidth = 0u64;
            let mut best_uri: Option<String> = None;
            let mut current_bw = 0u64;

            for line in playlist_text.lines() {
                let trimmed = line.trim();
                if trimmed.starts_with("#EXT-X-STREAM-INF") {
                    if let Some(pos) = trimmed.find("BANDWIDTH=") {
                        let sub = &trimmed[pos + 10..];
                        let num_str: String = sub.chars().take_while(|c| c.is_ascii_digit()).collect();
                        current_bw = num_str.parse().unwrap_or(0);
                    }
                } else if !trimmed.starts_with('#') && !trimmed.is_empty() {
                    if current_bw >= best_bandwidth || best_uri.is_none() {
                        best_bandwidth = current_bw;
                        best_uri = Some(trimmed.to_string());
                    }
                }
            }

            if let Some(uri) = best_uri {
                let resolved = base_url.join(&uri)?;
                target_playlist_url = resolved.to_string();
                let sub_resp = self.client.get(&target_playlist_url).headers(headers.clone()).send().await?;
                target_playlist_text = sub_resp.text().await?;
            }
        }

        // 3. Parse segments
        let media_base = Url::parse(&target_playlist_url)?;
        let mut segment_urls: Vec<Url> = Vec::new();

        for line in target_playlist_text.lines() {
            let trimmed = line.trim();
            if !trimmed.starts_with('#') && !trimmed.is_empty() {
                if let Ok(seg_url) = media_base.join(trimmed) {
                    segment_urls.push(seg_url);
                }
            }
        }

        let total_segments = segment_urls.len();
        if total_segments == 0 {
            return Err(anyhow!("No HLS segments found in playlist"));
        }

        info!("Starting parallel HLS download of {} segments", total_segments);

        // 4. Download segments in parallel (up to 8 concurrent segments)
        const CONCURRENT_DOWNLOADS: usize = 8;
        let semaphore = Arc::new(Semaphore::new(CONCURRENT_DOWNLOADS));
        let completed_counter = Arc::new(AtomicUsize::new(0));

        let mut join_set = JoinSet::new();

        for (idx, seg_url) in segment_urls.into_iter().enumerate() {
            let client = self.client.clone();
            let seg_headers = headers.clone();
            let sem = semaphore.clone();
            let counter = completed_counter.clone();
            let cb = progress_cb.clone();

            join_set.spawn(async move {
                let _permit = sem.acquire().await.map_err(|e| anyhow!("{}", e))?;

                let resp = client
                    .get(seg_url.as_str())
                    .headers(seg_headers)
                    .send()
                    .await
                    .map_err(|e| anyhow!("Segment {} fetch error: {}", idx, e))?;

                if !resp.status().is_success() {
                    return Err(anyhow!("Segment {} failed with status: {}", idx, resp.status()));
                }

                let bytes = resp.bytes().await.map_err(|e| anyhow!("Segment {} body error: {}", idx, e))?;
                let completed = counter.fetch_add(1, Ordering::Relaxed) + 1;

                if let Some(ref progress) = cb {
                    let pct = (completed as f32 / total_segments as f32) * 100.0;
                    progress(completed, total_segments, pct);
                }

                Ok::<(usize, bytes::Bytes), anyhow::Error>((idx, bytes))
            });
        }

        let mut segments_data: Vec<Option<bytes::Bytes>> = (0..total_segments).map(|_| None).collect();

        while let Some(res) = join_set.join_next().await {
            match res {
                Ok(Ok((idx, bytes))) => {
                    segments_data[idx] = Some(bytes);
                }
                Ok(Err(e)) => return Err(e),
                Err(e) => return Err(anyhow!("Task failed: {}", e)),
            }
        }

        // 5. Sequentially write out the concatenated segments in exact order
        let mut file = OpenOptions::new()
            .create(true)
            .write(true)
            .truncate(true)
            .open(dest_path)
            .await?;

        let mut total_bytes = 0u64;
        for (idx, seg_opt) in segments_data.into_iter().enumerate() {
            let data = seg_opt.ok_or_else(|| anyhow!("Missing segment {}", idx))?;
            file.write_all(&data).await?;
            total_bytes += data.len() as u64;
        }

        file.flush().await?;
        info!("HLS download complete: {} bytes written to {:?}", total_bytes, dest_path);

        Ok(total_bytes)
    }
}

