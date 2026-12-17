//! Workspace settings: parts turned off, the default time zone and date format, an
//! announcement, the logo.

mod common;

#[tokio::test]
async fn workspace_admins_can_restrict_project_creation_and_cloning() {
    let app = spawn().await;
    let owner = app.setup(false).await;
    let (member, _) = app.user(&owner, "Mia", "mia@example.com", "member").await;
    let (admin, _) = app.user(&owner, "Ada", "ada@example.com", "admin").await;
    let (guest, _) = app.user(&owner, "Guest", "guest@example.com", "guest").await;
    let setting = |value| json!({"adminOnlyProjectCreation": value});
    let project = |key| json!({"key": key, "name": key});

    assert_eq!(get(&member, app.url("/me")).await["canCreateProjects"], true);
    assert_eq!(get(&guest, app.url("/me")).await["canCreateProjects"], false);
    assert_eq!(send(&member, Method::POST, app.url("/projects"), project("SOURCE")).await.0, 201);
    assert_eq!(send(&member, Method::POST, app.url("/projects/SOURCE/clone"), project("COPY")).await.0, 201);
    assert_eq!(send(&guest, Method::POST, app.url("/projects"), project("GUEST")).await.0, 403);
    assert_eq!(send(&member, Method::PUT, app.url("/admin/workspace"), setting(true)).await.0, 403);
    assert_eq!(send(&owner, Method::PUT, app.url("/admin/workspace"), json!({"adminOnlyProjectCreation": "yes"})).await.0, 400);
    assert_eq!(send(&admin, Method::PUT, app.url("/admin/workspace"), setting(true)).await.0, 204);
    assert_eq!(get(&member, app.url("/me")).await["canCreateProjects"], false);
    assert_eq!(get(&admin, app.url("/me")).await["canCreateProjects"], true);
    assert_eq!(send(&member, Method::POST, app.url("/projects"), project("NEW")).await.0, 403);
    assert_eq!(send(&member, Method::POST, app.url("/projects/SOURCE/clone"), project("CLONE")).await.0, 403);
    assert_eq!(send(&admin, Method::POST, app.url("/projects"), project("NEW")).await.0, 201);
    assert_eq!(send(&admin, Method::POST, app.url("/projects/NEW/clone"), project("CLONE")).await.0, 201);
    assert_eq!(send(&owner, Method::PUT, app.url("/admin/workspace"), setting(false)).await.0, 204);
    assert_eq!(send(&member, Method::POST, app.url("/projects"), project("AGAIN")).await.0, 201);
}

use common::*;
use reqwest::Method;
use serde_json::json;

#[tokio::test]
async fn features_announcement_and_logo() {
    let static_dir = tempfile::tempdir().unwrap();
    std::fs::write(static_dir.path().join("index.html"), include_bytes!("../../../web/index.html")).unwrap();
    let default_icon = include_bytes!("../../../web/public/favicon.svg");
    std::fs::write(static_dir.path().join("favicon.svg"), default_icon).unwrap();
    let aliases = ["/favicon.svg", "/favicon.png", "/favicon.ico", "/apple-touch-icon.png", "/apple-touch-icon-precomposed.png"];
    let app = spawn_with(|config| config.static_dir = static_dir.path().to_path_buf()).await;
    let c = app.setup(false).await;
    let (member, _) = app.user(&c, "Max Member", "max@example.com", "member").await;
    post(&c, app.url("/projects"), json!({"key": "WEB", "name": "Website", "template": "kanban"})).await;
    post(&c, app.url("/issues"), json!({"projectKey": "WEB", "title": "Login fails"})).await;
    assert_eq!(send(&member, Method::PUT, app.url("/admin/workspace"), json!({"features": {"votes": false}})).await.0, 403);

    let off = json!({"features": {"votes": false, "timeTracking": false, "portal": false, "automation": false},
                     "timeZone": "Europe/Zurich", "dateFormat": "dmy",
                     "announcement": {"text": "Maintenance tonight at 22:00", "tone": "warning"}});
    assert!(send(&c, Method::PUT, app.url("/admin/workspace"), off).await.0 < 300);
    let me = get(&member, app.url("/me")).await;
    let ws = &me["workspace"];
    assert_eq!(
        ws["features"],
        json!({"timeTracking": false, "votes": false, "portal": false, "automation": false, "sharing": true, "ai": true, "calendarFeeds": true, "agents": true, "assets": true, "tests": true})
    );
    assert_eq!((ws["timeZone"].as_str(), ws["dateFormat"].as_str()), (Some("Europe/Zurich"), Some("dmy")));
    assert_eq!(ws["announcement"]["text"], "Maintenance tonight at 22:00");
    assert_eq!(ws["announcement"]["tone"], "warning");

    // what's off is refused
    let (s, body) = send(&member, Method::PUT, app.url("/issues/WEB-1/vote"), json!({"voted": true})).await;
    assert_eq!(s, 400);
    assert!(body.to_string().contains("Voting is turned off"), "{body}");
    assert_eq!(send(&member, Method::POST, app.url("/issues/WEB-1/worklogs"), json!({"time": "1h"})).await.0, 400);
    assert_eq!(send(&c, Method::POST, app.url("/projects/WEB/automation"), json!({"name": "x", "trigger": {"type": "created"}, "actions": []})).await.0, 400);
    assert_eq!(reqwest::get(app.url("/portal")).await.unwrap().status(), 404, "the portal is gone");

    // and works again once it's on
    assert!(send(&c, Method::PUT, app.url("/admin/workspace"), json!({"features": {}, "announcement": null})).await.0 < 300);
    assert_eq!(send(&member, Method::PUT, app.url("/issues/WEB-1/vote"), json!({"voted": true})).await.0, 204);
    assert_eq!(send(&member, Method::POST, app.url("/issues/WEB-1/worklogs"), json!({"time": "1h"})).await.0, 201);
    assert_eq!(reqwest::get(app.url("/portal")).await.unwrap().status(), 200);
    assert_eq!(get(&member, app.url("/me")).await["workspace"]["announcement"], serde_json::Value::Null);

    // the logo: an image, not SVG
    let png = b"\x89PNG\r\n\x1a\n\0\0\0\rIHDRpretend".to_vec();
    let put = |client: &reqwest::Client, body: Vec<u8>| client.put(app.url("/admin/workspace/logo")).body(body).send();
    assert_eq!(put(&member, png.clone()).await.unwrap().status(), 403);
    assert_eq!(put(&c, b"<svg onload=\"alert(1)\"/>".to_vec()).await.unwrap().status(), 400);
    assert_eq!(put(&c, png.clone()).await.unwrap().status(), 204);
    let url = get(&member, app.url("/me")).await["workspace"]["logo"].as_str().unwrap().to_string();
    assert!(url.starts_with("/api/workspace/logo?v="), "{url}");
    let r = member.get(format!("{}{url}", app.base)).send().await.unwrap();
    assert_eq!(r.headers()["content-type"], "image/png");
    assert_eq!(r.bytes().await.unwrap().to_vec(), png);
    assert_eq!(reqwest::get(app.url("/workspace/logo")).await.unwrap().status(), 401, "for the workspace's people");
    let setup = reqwest::get(app.url("/setup")).await.unwrap().json::<serde_json::Value>().await.unwrap();
    let branding = &setup["branding"];
    let me = get(&member, app.url("/me")).await;
    assert_eq!(branding["name"], me["workspace"]["name"]);
    assert_eq!(branding["favicon"], me["workspace"]["favicon"]);
    let favicon = branding["favicon"].as_str().unwrap();
    assert!(favicon.starts_with("/api/workspace/favicon?v="), "{favicon}");
    for path in ["/", "/index.html", "/issues/WEB-1"] {
        let r = reqwest::get(format!("{}{path}", app.base)).await.unwrap().error_for_status().unwrap();
        assert_eq!(r.headers()["cache-control"], "no-cache");
        assert!(r.text().await.unwrap().contains(&format!(r#"<link rel="icon" href="{favicon}""#)), "{path}");
    }
    let anonymous = reqwest::Client::builder().redirect(reqwest::redirect::Policy::none()).build().unwrap();
    for path in aliases.into_iter().chain([favicon, "/api/workspace/favicon"]) {
        let r = anonymous.get(format!("{}{path}", app.base)).send().await.unwrap();
        assert_eq!(r.status(), 200, "{path}");
        assert_eq!(r.headers()["content-type"], "image/png", "{path}");
        assert_eq!(r.headers()["cache-control"], "no-cache", "{path}");
        assert_eq!(r.bytes().await.unwrap().as_ref(), png.as_slice(), "{path}");
    }
    // browsers revalidate the icon: the same logo is a 304, a new upload a new ETag
    let conditional = |path: &str, etag: &str| anonymous.get(format!("{}{path}", app.base)).header("if-none-match", etag).send();
    let etag = anonymous.get(format!("{}/favicon.ico", app.base)).send().await.unwrap().headers()["etag"].to_str().unwrap().to_string();
    for path in aliases.into_iter().chain(["/api/workspace/favicon"]) {
        let r = conditional(path, &etag).await.unwrap();
        assert_eq!(r.status(), 304, "{path}");
        assert_eq!(r.headers()["etag"], etag.as_str(), "{path}");
    }
    tokio::time::sleep(std::time::Duration::from_millis(5)).await;
    assert_eq!(put(&c, png.clone()).await.unwrap().status(), 204);
    let r = conditional("/favicon.ico", &etag).await.unwrap();
    assert_eq!(r.status(), 200);
    assert_ne!(r.headers()["etag"], etag.as_str());
    assert_eq!(send(&c, Method::DELETE, app.url("/admin/workspace/logo"), serde_json::Value::Null).await.0, 204);
    let me = get(&member, app.url("/me")).await;
    assert_eq!(me["workspace"]["logo"], serde_json::Value::Null);
    assert_eq!(me["workspace"]["favicon"], "/favicon.svg");
    let html = reqwest::get(&app.base).await.unwrap().text().await.unwrap();
    assert!(html.contains(r#"<link rel="icon" href="/favicon.svg""#));
    for path in aliases {
        let r = anonymous.get(format!("{}{path}", app.base)).send().await.unwrap();
        assert_eq!(r.status(), 200, "{path}");
        assert_eq!(r.headers()["content-type"], "image/svg+xml", "{path}");
        assert_eq!(r.headers()["cache-control"], "no-cache", "{path}");
        assert_eq!(r.bytes().await.unwrap().as_ref(), default_icon, "{path}");
    }
    let default_etag = anonymous.get(format!("{}/favicon.svg", app.base)).send().await.unwrap().headers()["etag"].to_str().unwrap().to_string();
    assert_ne!(default_etag, etag);
    for path in aliases {
        assert_eq!(conditional(path, &default_etag).await.unwrap().status(), 304, "{path}");
    }
    let r = anonymous.get(app.url("/workspace/favicon")).send().await.unwrap();
    assert_eq!(r.status(), 307);
    assert_eq!(r.headers()["location"], "/favicon.svg");
}

#[tokio::test]
async fn profile_photos() {
    let app = spawn().await;
    let c = app.setup(false).await;
    let (max, max_id) = app.user(&c, "Max Member", "max@example.com", "member").await;
    let (mia, _) = app.user(&c, "Mia", "mia@example.com", "member").await;
    let jpeg = b"\xff\xd8\xff\xe0\0\x10JFIFpretend".to_vec();
    let put = |client: &reqwest::Client, body: Vec<u8>| client.put(app.url("/me/photo")).body(body).send();
    assert_eq!(put(&max, b"<svg/>".to_vec()).await.unwrap().status(), 400, "images only");
    assert_eq!(put(&max, vec![0xff; 2 * 1024 * 1024]).await.unwrap().status(), 400, "1 MB at most");
    let r: serde_json::Value = put(&max, jpeg.clone()).await.unwrap().json().await.unwrap();
    let url = r["photo"].as_str().unwrap().to_string();
    assert!(url.starts_with(&format!("/api/users/{max_id}/photo?v=")), "{url}");
    // everyone in the workspace sees it with the people list
    let people = get(&mia, app.url("/people")).await;
    let entry = people.as_array().unwrap().iter().find(|p| p["id"] == max_id.as_str()).unwrap().clone();
    assert_eq!(entry["photo"], url.as_str());
    assert_eq!(get(&max, app.url("/me")).await["user"]["photo"], url.as_str());
    let r = mia.get(format!("{}{url}", app.base)).send().await.unwrap();
    assert_eq!(r.headers()["content-type"], "image/jpeg");
    assert_eq!(r.bytes().await.unwrap().to_vec(), jpeg);
    // admins take one down; people remove their own
    assert_eq!(send(&mia, Method::DELETE, app.url(&format!("/users/{max_id}/photo")), serde_json::Value::Null).await.0, 403);
    assert_eq!(send(&c, Method::DELETE, app.url(&format!("/users/{max_id}/photo")), serde_json::Value::Null).await.0, 204);
    assert_eq!(get(&max, app.url("/me")).await["user"]["photo"], serde_json::Value::Null);
    assert_eq!(mia.get(format!("{}{url}", app.base)).send().await.unwrap().status(), 404);
    put(&max, jpeg.clone()).await.unwrap();
    assert_eq!(send(&max, Method::DELETE, app.url("/me/photo"), serde_json::Value::Null).await.0, 204);
    // and it goes with a removed account
    put(&max, jpeg).await.unwrap();
    assert_eq!(send(&c, Method::DELETE, app.url(&format!("/users/{max_id}")), serde_json::Value::Null).await.0, 204);
    let photo: Option<chrono::DateTime<chrono::Utc>> =
        sqlx::query_scalar("SELECT photo_at FROM users WHERE id = $1::uuid").bind(&max_id).fetch_one(&app.state.db).await.unwrap();
    assert_eq!(photo, None);
}
