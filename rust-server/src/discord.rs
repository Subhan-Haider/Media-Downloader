use reqwest::Client;
use serde_json::json;
use tracing::warn;

pub struct DiscordNotifier {
    client: Client,
    webhook_url: Option<String>,
}

impl DiscordNotifier {
    pub fn new() -> Self {
        let webhook_url = std::env::var("DISCORD_WEBHOOK_URL").ok().filter(|s| !s.is_empty());
        Self {
            client: Client::new(),
            webhook_url,
        }
    }

    pub fn notify(&self, event: &str, title: &str, url: &str, id: &str) {
        let webhook = match &self.webhook_url {
            Some(w) => w.clone(),
            None => return,
        };

        let color = match event {
            "queued" => 0x5865F2,
            "started" => 0xF59E0B,
            "completed" => 0x22C55E,
            "error" => 0xEF4444,
            "cancelled" => 0x6B7280,
            _ => 0x3B82F6,
        };

        let client = self.client.clone();
        let event = event.to_string();
        let title = title.to_string();
        let url = url.to_string();
        let id = id.to_string();

        tokio::spawn(async move {
            let payload = json!({
                "embeds": [{
                    "title": format!("[{}] {}", event.to_uppercase(), title),
                    "description": format!("**ID:** `{}`\n**URL:** {}", id, url),
                    "color": color,
                    "timestamp": chrono::Utc::now().to_rfc3339(),
                    "footer": {
                        "text": "Media Downloader (Rust Engine)"
                    }
                }]
            });

            if let Err(e) = client.post(&webhook).json(&payload).send().await {
                warn!("Discord webhook notification failed: {}", e);
            }
        });
    }
}

