use serde::{Deserialize, Serialize};

fn default_auto_delete_days() -> i64 {
    2
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MediaItem {
    pub id: String,
    pub title: String,
    pub url: String,
    pub filename: String,
    pub status: String, // "queued" | "downloading" | "completed" | "error"
    #[serde(skip_serializing_if = "Option::is_none")]
    pub progress: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thumbnail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<String>,
    #[serde(rename = "addedAt")]
    pub added_at: i64,
    #[serde(rename = "isPrivate", default)]
    pub is_private: bool,
    #[serde(rename = "ownerKey", skip_serializing_if = "Option::is_none")]
    pub owner_key: Option<String>,
    #[serde(rename = "userEmail", skip_serializing_if = "Option::is_none")]
    pub user_email: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Subscription {
    pub id: String,
    pub url: String,
    pub title: String,
    #[serde(rename = "addedAt")]
    pub added_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AccessKey {
    pub key: String,
    pub name: String,
    #[serde(rename = "maxGb", default)]
    pub max_gb: f64,
    #[serde(rename = "usedGb", default)]
    pub used_gb: f64,
    #[serde(rename = "ownerEmail", skip_serializing_if = "Option::is_none")]
    pub owner_email: Option<String>,
    #[serde(rename = "allowedEmails", skip_serializing_if = "Option::is_none")]
    pub allowed_emails: Option<Vec<String>>,
    #[serde(rename = "isActive", default = "default_true")]
    pub is_active: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct FailedDownloadItem {
    pub id: String,
    pub url: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    pub error: String,
    #[serde(rename = "type", skip_serializing_if = "Option::is_none")]
    pub r#type: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub quality: Option<String>,
    #[serde(rename = "failedAt")]
    pub failed_at: i64,
    #[serde(rename = "retryCount", default)]
    pub retry_count: u32,
    #[serde(rename = "lastRetriedAt", skip_serializing_if = "Option::is_none")]
    pub last_retried_at: Option<i64>,
    #[serde(rename = "isPrivate", default)]
    pub is_private: bool,
    #[serde(rename = "ownerKey", skip_serializing_if = "Option::is_none")]
    pub owner_key: Option<String>,
    #[serde(rename = "userEmail", skip_serializing_if = "Option::is_none")]
    pub user_email: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Settings {
    #[serde(rename = "autoDeleteDays", default = "default_auto_delete_days")]
    pub auto_delete_days: i64,
    #[serde(rename = "enableWatermark", default = "default_true")]
    pub enable_watermark: bool,
    #[serde(rename = "enableImageZoomEnhance", default = "default_true")]
    pub enable_image_zoom_enhance: bool,
    #[serde(rename = "themeColor", skip_serializing_if = "Option::is_none")]
    pub theme_color: Option<String>,
    #[serde(rename = "siteTitle", skip_serializing_if = "Option::is_none")]
    pub site_title: Option<String>,
    #[serde(rename = "siteDescription", skip_serializing_if = "Option::is_none")]
    pub site_description: Option<String>,
    #[serde(rename = "announcementText", skip_serializing_if = "Option::is_none")]
    pub announcement_text: Option<String>,
    #[serde(rename = "bannedIps", skip_serializing_if = "Option::is_none")]
    pub banned_ips: Option<Vec<String>>,
    #[serde(rename = "maxFileSizeMB", skip_serializing_if = "Option::is_none")]
    pub max_file_size_mb: Option<f64>,
    #[serde(rename = "sponsorHtml", skip_serializing_if = "Option::is_none")]
    pub sponsor_html: Option<String>,
    #[serde(rename = "watermarkPosition", skip_serializing_if = "Option::is_none")]
    pub watermark_position: Option<String>,
    #[serde(rename = "watermarkOpacity", skip_serializing_if = "Option::is_none")]
    pub watermark_opacity: Option<f64>,
    #[serde(rename = "watermarkSize", skip_serializing_if = "Option::is_none")]
    pub watermark_size: Option<u32>,
    #[serde(rename = "proxyUrl", skip_serializing_if = "Option::is_none")]
    pub proxy_url: Option<String>,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            auto_delete_days: 2,
            enable_watermark: true,
            enable_image_zoom_enhance: true,
            theme_color: Some("#0070f3".to_string()),
            site_title: Some("Media Downloader".to_string()),
            site_description: Some("Download your favorite media easily.".to_string()),
            announcement_text: Some("".to_string()),
            banned_ips: Some(vec![]),
            max_file_size_mb: None,
            sponsor_html: None,
            watermark_position: Some("bottom-right".to_string()),
            watermark_opacity: Some(1.0),
            watermark_size: Some(120),
            proxy_url: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
pub struct DatabaseSchema {
    #[serde(default)]
    pub queue: Vec<MediaItem>,
    #[serde(default)]
    pub library: Vec<MediaItem>,
    #[serde(default)]
    pub subscriptions: Vec<Subscription>,
    #[serde(rename = "failedDownloads", default)]
    pub failed_downloads: Vec<FailedDownloadItem>,
    #[serde(default)]
    pub settings: Settings,
    #[serde(rename = "notificationPreferences", default)]
    pub notification_preferences: serde_json::Value,
    #[serde(default)]
    pub admins: Vec<serde_json::Value>,
    #[serde(default)]
    pub whitelist: Vec<serde_json::Value>,
    #[serde(rename = "accessKeys", default)]
    pub access_keys: Vec<AccessKey>,
    #[serde(default)]
    pub users: Vec<serde_json::Value>,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)]
pub struct AddQueueRequest {
    pub url: String,
    #[serde(rename = "type", default = "default_video_type")]
    pub r#type: String, // "video" | "audio" | "image"
    #[serde(default = "default_quality")]
    pub quality: String,
    #[serde(rename = "embedSubs", default)]
    pub embed_subs: bool,
    #[serde(rename = "browserAuth")]
    pub browser_auth: Option<String>,
    #[serde(rename = "isPrivate", default)]
    pub is_private: bool,
    #[serde(rename = "accessKey")]
    pub access_key: Option<String>,
    #[serde(rename = "userEmail")]
    pub user_email: Option<String>,
    #[serde(rename = "hlsHeaders")]
    pub hls_headers: Option<std::collections::HashMap<String, String>>,
    #[serde(rename = "hlsReferer")]
    pub hls_referer: Option<String>,
    #[serde(rename = "hlsUserAgent")]
    pub hls_user_agent: Option<String>,
}

fn default_video_type() -> String {
    "video".to_string()
}

fn default_quality() -> String {
    "1080".to_string()
}

#[derive(Debug, Deserialize)]
pub struct PatchQueueRequest {
    pub id: String,
    pub title: String,
}

#[derive(Debug, Deserialize)]
#[allow(dead_code)]
pub struct MetadataRequest {
    pub url: String,
    #[serde(rename = "browserAuth")]
    pub browser_auth: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
pub struct MetadataResponse {
    pub title: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub thumbnail: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub duration: Option<String>,
    #[serde(default)]
    pub qualities: Vec<String>,
    #[serde(rename = "isPhoto", default)]
    pub is_photo: bool,
    #[serde(rename = "photoCount", default)]
    pub photo_count: usize,
    #[serde(rename = "isDirect", default)]
    pub is_direct: bool,
    #[serde(rename = "directType", skip_serializing_if = "Option::is_none")]
    pub direct_type: Option<String>,
    #[serde(rename = "fileSizeMB", skip_serializing_if = "Option::is_none")]
    pub file_size_mb: Option<f64>,
}
