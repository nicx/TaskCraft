//! The web app (`web/dist`): served from `TASKCRAFT_STATIC_DIR` when that directory holds a
//! build, otherwise from the copy compiled into the binary (release builds embed `web/dist` as it
//! was at build time; debug builds read it from disk), so a single binary is enough to run
//! TaskCraft.
//!
//! Vite's hashed files under `assets/` are cached for a year (`immutable`); the app HTML is
//! generated on every navigation so browsers see the current workspace favicon up front.

use std::path::Path;

use axum::Router;
use axum::body::Body;
use axum::extract::{Request, State};
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use axum::routing::{get, get_service};
use sha2::{Digest, Sha256};
use sqlx::PgPool;
use tower_http::services::ServeDir;

use crate::app::AppState;

#[derive(rust_embed::RustEmbed)]
#[folder = "../../web/dist"]
#[allow_missing = true]
struct Embedded;

const IMMUTABLE: &str = "public, max-age=31536000, immutable";
const REVALIDATE: &str = "no-cache";

/// The packaged default icon, without going through the workspace favicon routes or the SPA fallback.
pub async fn default_favicon(static_dir: &Path, headers: &HeaderMap) -> Response {
    let file = if static_dir.join("index.html").is_file() { tokio::fs::read(static_dir.join("favicon.svg")).await.ok() } else { None };
    let file = file.or_else(|| Embedded::get("favicon.svg").map(|icon| icon.data.into_owned()));
    let Some(bytes) = file else { return (StatusCode::NOT_FOUND, [(header::CACHE_CONTROL, REVALIDATE)]).into_response() };
    let etag = format!("\"{}\"", hex::encode(&Sha256::digest(&bytes)[..16]));
    if etag_matches(headers, &etag) {
        return (StatusCode::NOT_MODIFIED, [(header::ETAG, etag), (header::CACHE_CONTROL, REVALIDATE.into())]).into_response();
    }
    ([(header::CONTENT_TYPE, "image/svg+xml".to_string()), (header::CACHE_CONTROL, REVALIDATE.into()), (header::ETAG, etag)], bytes).into_response()
}

/// Whether the request's `If-None-Match` names `etag`.
pub fn etag_matches(headers: &HeaderMap, etag: &str) -> bool {
    headers.get(header::IF_NONE_MATCH).and_then(|v| v.to_str().ok()).is_some_and(|v| v.split(',').any(|t| t.trim() == etag || t.trim() == "*"))
}

fn cache_control(path: &str) -> &'static str {
    if path.trim_start_matches('/').starts_with("assets/") { IMMUTABLE } else { REVALIDATE }
}

/// Where the web app comes from (for the startup log).
pub fn source(static_dir: &Path) -> String {
    if static_dir.join("index.html").is_file() {
        format!("directory {}", static_dir.display())
    } else if Embedded::get("index.html").is_some() {
        "embedded in the binary".into()
    } else {
        "missing (build web/ or set TASKCRAFT_STATIC_DIR)".into()
    }
}

/// The web app and fallback for everything that isn't an API or legacy route.
pub fn router(static_dir: &Path, db: PgPool) -> Router<AppState> {
    let index_path = static_dir.join("index.html");
    if index_path.is_file() {
        let index = get(move || {
            let (path, db) = (index_path.clone(), db.clone());
            async move {
                match tokio::fs::read(path).await {
                    Ok(html) => render_index(&db, &html).await,
                    Err(_) => StatusCode::NOT_FOUND.into_response(),
                }
            }
        });
        let spa = ServeDir::new(static_dir).fallback(index.clone());
        Router::new()
            .route_service("/", index.clone())
            .route_service("/index.html", index)
            .fallback_service(get_service(spa).layer(axum::middleware::from_fn(disk_cache_headers)))
    } else {
        Router::new().fallback_service(get(embedded).with_state::<()>(db))
    }
}

async fn render_index(db: &PgPool, html: &[u8]) -> Response {
    // Safari can keep the icon it found in the first HTML even when JavaScript updates the link.
    let settings: Option<serde_json::Value> =
        sqlx::query_scalar("SELECT settings FROM workspaces ORDER BY created_at LIMIT 1").fetch_optional(db).await.unwrap_or_else(|error| {
            tracing::warn!(%error, "could not load workspace branding for the web app");
            None
        });
    let favicon = settings.as_ref().map(crate::features::favicon_url).unwrap_or_else(|| "/favicon.svg".into());
    // made fresh for each request, so there's nothing to keep; no-cache (not no-store) leaves the back/forward cache working
    ([(header::CACHE_CONTROL, REVALIDATE)], axum::response::Html(with_favicon(&String::from_utf8_lossy(html), &favicon))).into_response()
}

/// The app HTML with `favicon` as its icon (index.html links the placeholder `/api/workspace/favicon`).
fn with_favicon(html: &str, favicon: &str) -> String {
    html.replacen(r#"href="/api/workspace/favicon""#, &format!(r#"href="{favicon}""#), 1)
}

async fn disk_cache_headers(req: Request, next: Next) -> Response {
    let cc = cache_control(req.uri().path());
    let mut res = next.run(req).await;
    if res.status().is_success() && !res.headers().contains_key(header::CACHE_CONTROL) {
        res.headers_mut().insert(header::CACHE_CONTROL, HeaderValue::from_static(cc));
    }
    res
}

async fn embedded(State(db): State<PgPool>, req: Request) -> Response {
    let path = req.uri().path().trim_start_matches('/');
    let file = match Embedded::get(path).filter(|_| !path.is_empty() && path != "index.html") {
        Some(f) => f,
        // a missing hashed asset is a 404, not the app (a stale tab after an upgrade)
        None if path.starts_with("assets/") => return StatusCode::NOT_FOUND.into_response(),
        // client-side routes (/projects/…, /issues/…) get the app
        None => match Embedded::get("index.html") {
            Some(f) => return render_index(&db, &f.data).await,
            None => return (StatusCode::NOT_FOUND, "The web app isn't built: run `npm run build` in web/ or set TASKCRAFT_STATIC_DIR.").into_response(),
        },
    };
    let etag = format!("\"{}\"", hex::encode(&file.metadata.sha256_hash()[..16]));
    if etag_matches(req.headers(), &etag) {
        return Response::builder().status(StatusCode::NOT_MODIFIED).header(header::ETAG, etag).body(Body::empty()).unwrap_or_default();
    }
    Response::builder()
        .header(header::CONTENT_TYPE, file.metadata.mimetype())
        .header(header::CACHE_CONTROL, cache_control(path))
        .header(header::ETAG, etag)
        .body(Body::from(file.data.into_owned()))
        .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Both ways of serving the app (from disk and embedded in the binary) put the icon in through this.
    #[test]
    fn the_app_html_links_the_workspace_favicon() {
        let html = with_favicon(include_str!("../../../web/index.html"), "/api/workspace/favicon?v=42");
        assert!(html.contains(r#"<link rel="icon" href="/api/workspace/favicon?v=42""#), "{html}");
        assert_eq!(html.matches("rel=\"icon\"").count(), 1);
    }

    #[test]
    fn hashed_assets_are_immutable_the_rest_revalidates() {
        assert_eq!(cache_control("/assets/index-DzalhLSO.js"), IMMUTABLE);
        assert_eq!(cache_control("/index.html"), REVALIDATE);
        assert_eq!(cache_control("/pages/123"), REVALIDATE);
        assert_eq!(cache_control("/projects/WEB/board"), REVALIDATE);
    }
}
