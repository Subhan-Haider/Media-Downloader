pub mod instagram;
pub mod reddit;
pub mod tiktok;
pub mod twitter;

pub use instagram::extract_instagram;
pub use reddit::extract_reddit;
pub use tiktok::{extract_tiktok, ExtractedMedia};
pub use twitter::extract_twitter;

use reqwest::Client;

pub async fn try_fast_extract(client: &Client, url: &str) -> Option<ExtractedMedia> {
    if url.contains("instagram.com") {
        if let Ok(media) = extract_instagram(url).await {
            return Some(media);
        }
    } else if url.contains("tiktok.com") {
        if let Ok(media) = extract_tiktok(client, url).await {
            return Some(media);
        }
    } else if url.contains("twitter.com") || url.contains("x.com") {
        if let Ok(media) = extract_twitter(client, url).await {
            return Some(media);
        }
    } else if url.contains("reddit.com") || url.contains("redd.it") {
        if let Ok(media) = extract_reddit(client, url).await {
            return Some(media);
        }
    }
    None
}
