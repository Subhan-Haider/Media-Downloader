use serde::Serialize;
use std::collections::VecDeque;
use std::sync::{Arc, Mutex};

const MAX_LOGS: usize = 200;

#[derive(Debug, Clone, Serialize)]
pub struct LogEntry {
    pub timestamp: i64,
    pub message: String,
    #[serde(rename = "type")]
    pub log_type: String, // "info" | "error" | "warn"
}

#[derive(Clone, Default)]
pub struct LogBuffer {
    buffer: Arc<Mutex<VecDeque<LogEntry>>>,
}

impl LogBuffer {
    pub fn new() -> Self {
        Self {
            buffer: Arc::new(Mutex::new(VecDeque::with_capacity(MAX_LOGS + 10))),
        }
    }

    pub fn add_log(&self, message: impl Into<String>, log_type: &str) {
        let entry = LogEntry {
            timestamp: chrono::Utc::now().timestamp_millis(),
            message: message.into(),
            log_type: log_type.to_string(),
        };

        let mut buf = self.buffer.lock().unwrap();
        buf.push_back(entry);
        if buf.len() > MAX_LOGS {
            buf.pop_front();
        }
    }

    pub fn get_logs(&self) -> Vec<LogEntry> {
        let buf = self.buffer.lock().unwrap();
        buf.iter().cloned().collect()
    }

    pub fn clear(&self) {
        let mut buf = self.buffer.lock().unwrap();
        buf.clear();
    }
}

