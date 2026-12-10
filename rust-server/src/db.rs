use crate::models::{AccessKey, DatabaseSchema, MediaItem, Settings};
use std::path::{Path, PathBuf};
use std::sync::Arc;
use tokio::sync::RwLock;
use tracing::warn;

#[derive(Clone)]
pub struct DbManager {
    db_path: PathBuf,
    library_dir: PathBuf,
    state: Arc<RwLock<DatabaseSchema>>,
}

impl DbManager {
    pub async fn new(root_dir: &Path) -> Self {
        let data_dir = root_dir.join("data");
        let library_dir = data_dir.join("library");
        let db_path = data_dir.join("db.json");

        if !data_dir.exists() {
            let _ = tokio::fs::create_dir_all(&data_dir).await;
        }
        if !library_dir.exists() {
            let _ = tokio::fs::create_dir_all(&library_dir).await;
        }

        let schema = if db_path.exists() {
            match tokio::fs::read_to_string(&db_path).await {
                Ok(content) => match serde_json::from_str::<DatabaseSchema>(&content) {
                    Ok(s) => s,
                    Err(e) => {
                        warn!("Failed to parse db.json ({}), using defaults", e);
                        DatabaseSchema::default()
                    }
                },
                Err(e) => {
                    warn!("Failed to read db.json ({}), using defaults", e);
                    DatabaseSchema::default()
                }
            }
        } else {
            let default_s = DatabaseSchema::default();
            if let Ok(json) = serde_json::to_string_pretty(&default_s) {
                let _ = tokio::fs::write(&db_path, json).await;
            }
            default_s
        };

        Self {
            db_path,
            library_dir,
            state: Arc::new(RwLock::new(schema)),
        }
    }

    pub fn library_dir(&self) -> &Path {
        &self.library_dir
    }

    pub async fn get_schema(&self) -> DatabaseSchema {
        self.state.read().await.clone()
    }

    pub async fn reload(&self) {
        if self.db_path.exists() {
            if let Ok(content) = tokio::fs::read_to_string(&self.db_path).await {
                if let Ok(s) = serde_json::from_str::<DatabaseSchema>(&content) {
                    let mut schema = self.state.write().await;
                    *schema = s;
                }
            }
        }
    }

    pub async fn save(&self) -> Result<(), std::io::Error> {
        let schema = self.state.read().await;
        let json = serde_json::to_string_pretty(&*schema)
            .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;

        let temp_path = self.db_path.with_extension("tmp");
        tokio::fs::write(&temp_path, json).await?;
        tokio::fs::rename(&temp_path, &self.db_path).await?;
        Ok(())
    }

    pub async fn get_queue(&self, access_key: Option<&str>) -> Vec<MediaItem> {
        let schema = self.state.read().await;
        if let Some(key) = access_key {
            schema.queue.iter().filter(|i| i.owner_key.as_deref() == Some(key)).cloned().collect()
        } else {
            schema.queue.clone()
        }
    }

    pub async fn add_to_queue(&self, item: MediaItem) {
        {
            let mut schema = self.state.write().await;
            schema.queue.push(item);
        }
        let _ = self.save().await;
    }

    pub async fn update_queue_item(
        &self,
        id: &str,
        status: Option<String>,
        progress: Option<String>,
        error_msg: Option<String>,
        filename: Option<String>,
    ) {
        {
            let mut schema = self.state.write().await;
            if let Some(item) = schema.queue.iter_mut().find(|i| i.id == id) {
                if let Some(s) = status {
                    item.status = s;
                }
                if let Some(p) = progress {
                    item.progress = Some(p);
                }
                if let Some(e) = error_msg {
                    item.error = Some(e);
                }
                if let Some(f) = filename {
                    item.filename = f;
                }
            }
        }
        let _ = self.save().await;
    }

    pub async fn move_to_library(&self, id: &str) {
        {
            let mut schema = self.state.write().await;
            if let Some(pos) = schema.queue.iter().position(|i| i.id == id) {
                let mut item = schema.queue.remove(pos);
                item.status = "completed".to_string();
                item.progress = Some("Completed".to_string());
                item.error = None;
                schema.library.insert(0, item);
            }
        }
        let _ = self.save().await;
    }

    pub async fn get_library(&self, access_key: Option<&str>) -> Vec<MediaItem> {
        self.cleanup_old_media().await;
        let schema = self.state.read().await;
        if let Some(key) = access_key {
            schema.library.iter().filter(|i| i.owner_key.as_deref() == Some(key)).cloned().collect()
        } else {
            schema.library.clone()
        }
    }

    pub async fn update_library_privacy(&self, id: &str, is_private: bool) -> bool {
        let mut updated = false;
        {
            let mut schema = self.state.write().await;
            if let Some(item) = schema.library.iter_mut().find(|i| i.id == id) {
                item.is_private = is_private;
                updated = true;
            }
            if let Some(item) = schema.queue.iter_mut().find(|i| i.id == id) {
                item.is_private = is_private;
                updated = true;
            }
        }
        if updated {
            let _ = self.save().await;
        }
        updated
    }

    pub async fn delete_library_item(&self, id: &str) -> bool {
        let mut removed_filename: Option<String> = None;
        {
            let mut schema = self.state.write().await;
            if let Some(pos) = schema.library.iter().position(|i| i.id == id) {
                let item = schema.library.remove(pos);
                removed_filename = Some(item.filename);
            }
        }

        if let Some(filename) = removed_filename {
            let file_path = self.library_dir.join(&filename);
            if file_path.exists() {
                let _ = tokio::fs::remove_file(file_path).await;
            }
            let _ = self.save().await;
            true
        } else {
            false
        }
    }

    pub async fn clear_library(&self) -> usize {
        let filenames: Vec<String>;
        {
            let mut schema = self.state.write().await;
            filenames = schema.library.iter().map(|i| i.filename.clone()).collect();
            schema.library.clear();
        }

        for filename in filenames.iter() {
            let file_path = self.library_dir.join(filename);
            if file_path.exists() {
                let _ = tokio::fs::remove_file(file_path).await;
            }
        }
        let _ = self.save().await;
        filenames.len()
    }

    pub async fn clear_errors_from_queue(&self) {
        {
            let mut schema = self.state.write().await;
            schema.queue.retain(|i| i.status != "error" && i.status != "completed");
        }
        let _ = self.save().await;
    }

    pub async fn clear_all_queue(&self) {
        {
            let mut schema = self.state.write().await;
            schema.queue.clear();
        }
        let _ = self.save().await;
    }

    pub async fn cancel_queue_item(&self, id: &str) {
        self.update_queue_item(
            id,
            Some("error".to_string()),
            Some("Cancelled".to_string()),
            Some("Cancelled by user".to_string()),
            None,
        )
        .await;
    }

    pub async fn rename_item(&self, id: &str, new_title: &str, new_filename: Option<&str>) -> bool {
        let mut found = false;
        let mut rename_file_pair: Option<(String, String)> = None;

        {
            let mut schema = self.state.write().await;
            if let Some(item) = schema.queue.iter_mut().find(|i| i.id == id) {
                item.title = new_title.to_string();
                if let Some(nf) = new_filename {
                    rename_file_pair = Some((item.filename.clone(), nf.to_string()));
                    item.filename = nf.to_string();
                }
                found = true;
            }
            if let Some(item) = schema.library.iter_mut().find(|i| i.id == id) {
                item.title = new_title.to_string();
                if let Some(nf) = new_filename {
                    rename_file_pair = Some((item.filename.clone(), nf.to_string()));
                    item.filename = nf.to_string();
                }
                found = true;
            }
        }

        if let Some((old_name, new_name)) = rename_file_pair {
            let old_path = self.library_dir.join(&old_name);
            let new_path = self.library_dir.join(&new_name);
            if old_path.exists() {
                let _ = tokio::fs::rename(old_path, new_path).await;
            }
        }

        if found {
            let _ = self.save().await;
        }
        found
    }

    pub async fn get_settings(&self) -> Settings {
        if let Ok(contents) = tokio::fs::read(self.db_path.with_file_name("settings.json")).await {
            if let Ok(settings) = serde_json::from_slice::<Settings>(&contents) {
                return settings;
            }
        }
        if let Ok(contents) = tokio::fs::read(&self.db_path).await {
            if let Ok(schema) = serde_json::from_slice::<DatabaseSchema>(&contents) {
                return schema.settings;
            }
        }
        self.state.read().await.settings.clone()
    }

    pub async fn update_settings<F>(&self, update_fn: F) -> Result<(), std::io::Error>
    where
        F: FnOnce(&mut Settings),
    {
        let mut settings = self.get_settings().await;
        let mut schema = self.state.write().await;
        update_fn(&mut settings);
        let json = serde_json::to_vec_pretty(&settings)
            .map_err(|error| std::io::Error::new(std::io::ErrorKind::InvalidData, error))?;
        let temporary_path = self.db_path.with_file_name("settings.rust.tmp");
        tokio::fs::write(&temporary_path, json).await?;
        tokio::fs::rename(&temporary_path, self.db_path.with_file_name("settings.json")).await?;
        schema.settings = settings;
        Ok(())
    }

    pub async fn check_access_key(&self, key: &str) -> Option<AccessKey> {
        let schema = self.state.read().await;
        schema.access_keys.iter().find(|k| k.key == key).cloned()
    }

    pub async fn has_access_keys(&self) -> bool {
        let schema = self.state.read().await;
        !schema.access_keys.is_empty()
    }

    pub async fn add_subscription(&self, sub: crate::models::Subscription) {
        {
            let mut schema = self.state.write().await;
            schema.subscriptions.push(sub);
        }
        let _ = self.save().await;
    }

    pub async fn remove_subscription(&self, id: &str) {
        {
            let mut schema = self.state.write().await;
            schema.subscriptions.retain(|s| s.id != id);
        }
        let _ = self.save().await;
    }

    pub async fn get_subscriptions(&self) -> Vec<crate::models::Subscription> {
        self.state.read().await.subscriptions.clone()
    }

    pub async fn cleanup_old_media(&self) {
        let days = self.get_settings().await.auto_delete_days;

        if days <= 0 {
            return;
        }

        let now = chrono::Utc::now().timestamp_millis();
        let max_age_ms = days * 24 * 60 * 60 * 1000;
        let mut expired_filenames: Vec<String> = Vec::new();

        {
            let mut schema = self.state.write().await;
            schema.library.retain(|item| {
                let is_expired = (now - item.added_at) > max_age_ms;
                if is_expired {
                    expired_filenames.push(item.filename.clone());
                    false
                } else {
                    true
                }
            });
        }

        for filename in expired_filenames {
            let file_path = self.library_dir.join(&filename);
            if file_path.exists() {
                let _ = tokio::fs::remove_file(file_path).await;
            }
        }
        let _ = self.save().await;
    }
}
