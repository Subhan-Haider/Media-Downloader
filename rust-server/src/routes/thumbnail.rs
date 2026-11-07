use axum::{
    body::Body,
    extract::Query,
    http::{header, HeaderMap, HeaderValue, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use serde::Deserialize;
use serde_json::json;

#[derive(Debug, Deserialize)]
pub struct ThumbnailQuery {
    pub url: String,
    pub title: Option<String>,
}

pub async fn get_thumbnail(Query(query): Query<ThumbnailQuery>) -> Response {
    if query.url.trim().is_empty() {
        return (StatusCode::BAD_REQUEST, Json(json!({ "error": "Missing url" }))).into_response();
    }

    let client = reqwest::Client::new();
    match client.get(&query.url).send().await {
        Ok(resp) if resp.status().is_success() => {
            let content_type = resp
                .headers()
                .get(header::CONTENT_TYPE)
                .and_then(|v| v.to_str().ok())
                .unwrap_or("image/jpeg")
                .to_string();

            let title = query.title.as_deref().unwrap_or("thumbnail");
            let safe_title: String = title
                .chars()
                .map(|c| if r#"/\?%*:|"<> "#.contains(c) { '-' } else { c })
                .collect();

            let ext = content_type.split('/').last().unwrap_or("jpg");
            let disposition = format!(r#"attachment; filename="{}-thumbnail.{}""#, safe_title, ext);

            let stream = resp.bytes_stream();
            let body = Body::from_stream(stream);

            let mut headers = HeaderMap::new();
            headers.insert(header::CONTENT_TYPE, HeaderValue::from_str(&content_type).unwrap());
            headers.insert(header::CONTENT_DISPOSITION, HeaderValue::from_str(&disposition).unwrap());

            (StatusCode::OK, headers, body).into_response()
        }
        _ => (StatusCode::BAD_GATEWAY, Json(json!({ "error": "Failed to fetch thumbnail" }))).into_response(),
    }
}

