use crate::models::MetadataResponse;
use std::collections::HashMap;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::RwLock;

#[derive(Clone)]
struct CacheEntry<T: Clone> {
    data: T,
    created_at: Instant,
    ttl: Duration,
}

#[derive(Clone, Default)]
pub struct FastCache {
    metadata_store: Arc<RwLock<HashMap<String, CacheEntry<MetadataResponse>>>>,
}

impl FastCache {
    pub fn new() -> Self {
        Self {
            metadata_store: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    pub async fn get_metadata(&self, key: &str) -> Option<MetadataResponse> {
        let store = self.metadata_store.read().await;
        if let Some(entry) = store.get(key) {
            if entry.created_at.elapsed() < entry.ttl {
                return Some(entry.data.clone());
            }
        }
        None
    }

    pub async fn set_metadata(&self, key: impl Into<String>, data: MetadataResponse, ttl: Duration) {
        let mut store = self.metadata_store.write().await;
        // Evict expired entries if size gets large
        if store.len() > 500 {
            store.retain(|_, v| v.created_at.elapsed() < v.ttl);
        }
        store.insert(
            key.into(),
            CacheEntry {
                data,
                created_at: Instant::now(),
                ttl,
            },
        );
    }
}

