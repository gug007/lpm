//! The small icon a link in a project's About shows in the sidebar: the site's
//! own favicon, asked of that site alone (never a third-party icon service) and
//! kept on disk so each site is asked about once a month.

use base64::Engine;
use reqwest::Url;
use std::collections::HashMap;
use std::io::Read;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime};

const MAX_BYTES: u64 = 512 * 1024;
const PAGE_BYTES: u64 = 256 * 1024;
const KEEP_FOUND: Duration = Duration::from_secs(30 * 24 * 3600);
const KEEP_MISSING: Duration = Duration::from_secs(24 * 3600);
const TIMEOUT: Duration = Duration::from_secs(6);

/// The phone may send `linkIcon`.
pub const PHONE_FEATURE: &str = "linkIcon";

fn cache_dir() -> PathBuf {
    crate::config::lpm_dir().join("link-icons")
}

/// The site a link belongs to, as a file name: host and any port.
fn site_key(url: &Url) -> Option<String> {
    let host = url.host_str()?.to_ascii_lowercase();
    if host.is_empty()
        || !host
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '[' | ']' | ':'))
    {
        return None;
    }
    let host = host.replace([':', '[', ']'], "_");
    Some(match url.port() {
        Some(port) => format!("{host}_{port}"),
        None => host,
    })
}

fn image_mime(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        return Some("image/png");
    }
    if bytes.starts_with(&[0, 0, 1, 0]) {
        return Some("image/x-icon");
    }
    if bytes.starts_with(b"GIF8") {
        return Some("image/gif");
    }
    if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        return Some("image/jpeg");
    }
    if bytes.len() > 12 && &bytes[..4] == b"RIFF" && &bytes[8..12] == b"WEBP" {
        return Some("image/webp");
    }
    let head = String::from_utf8_lossy(&bytes[..bytes.len().min(1024)]).to_ascii_lowercase();
    let head = head.trim_start_matches('\u{feff}').trim_start();
    if head.starts_with("<svg") || (head.starts_with("<?xml") && head.contains("<svg")) {
        return Some("image/svg+xml");
    }
    None
}

fn data_url(bytes: &[u8]) -> Option<String> {
    let mime = image_mime(bytes)?;
    Some(format!(
        "data:{mime};base64,{}",
        base64::engine::general_purpose::STANDARD.encode(bytes)
    ))
}

fn fresh(path: &PathBuf, keep: Duration) -> bool {
    std::fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|at| SystemTime::now().duration_since(at).ok())
        .is_some_and(|age| age < keep)
}

/// One `<link …>` tag's attributes, lowercased names, values as written.
fn tag_attrs(tag: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    let chars: Vec<char> = tag.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        while i < chars.len() && (chars[i].is_whitespace() || chars[i] == '/') {
            i += 1;
        }
        let start = i;
        while i < chars.len() && !chars[i].is_whitespace() && chars[i] != '=' && chars[i] != '/' {
            i += 1;
        }
        let name: String = chars[start..i]
            .iter()
            .collect::<String>()
            .to_ascii_lowercase();
        if name.is_empty() {
            i += 1;
            continue;
        }
        while i < chars.len() && chars[i].is_whitespace() {
            i += 1;
        }
        if i >= chars.len() || chars[i] != '=' {
            out.push((name, String::new()));
            continue;
        }
        i += 1;
        while i < chars.len() && chars[i].is_whitespace() {
            i += 1;
        }
        let value = if i < chars.len() && (chars[i] == '"' || chars[i] == '\'') {
            let quote = chars[i];
            i += 1;
            let begin = i;
            while i < chars.len() && chars[i] != quote {
                i += 1;
            }
            let v: String = chars[begin..i].iter().collect();
            i += 1;
            v
        } else {
            let begin = i;
            while i < chars.len() && !chars[i].is_whitespace() {
                i += 1;
            }
            chars[begin..i].iter().collect()
        };
        out.push((name, value));
    }
    out
}

/// The icon a page names for itself: a plain `icon` before an
/// `apple-touch-icon`, the first of each kind.
fn icon_href(html: &str) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let mut best: Option<(u8, String)> = None;
    let mut from = 0;
    while let Some(at) = lower[from..].find("<link") {
        let start = from + at + 5;
        let end = lower[start..].find('>').map_or(lower.len(), |e| start + e);
        from = end;
        let attrs = tag_attrs(&html[start..end]);
        let get = |k: &str| {
            attrs
                .iter()
                .find(|(n, _)| n == k)
                .map(|(_, v)| v.trim().to_string())
        };
        let (Some(rel), Some(href)) = (get("rel"), get("href")) else {
            continue;
        };
        if href.is_empty() {
            continue;
        }
        let rel = rel.to_ascii_lowercase();
        let rank = if rel.split_whitespace().any(|w| w == "icon") {
            0
        } else if rel.contains("apple-touch-icon") {
            1
        } else {
            continue;
        };
        if best.as_ref().is_none_or(|(r, _)| rank < *r) {
            best = Some((rank, href));
        }
    }
    best.map(|(_, href)| href)
}

fn inline_icon(href: &str) -> Option<Vec<u8>> {
    let rest = href.strip_prefix("data:")?;
    let (meta, body) = rest.split_once(',')?;
    if meta.ends_with(";base64") {
        base64::engine::general_purpose::STANDARD
            .decode(body.trim())
            .ok()
    } else {
        Some(urlencoding::decode(body).ok()?.into_owned().into_bytes())
    }
}

fn read_capped(resp: reqwest::blocking::Response, cap: u64) -> Option<Vec<u8>> {
    let mut bytes = Vec::new();
    resp.take(cap + 1).read_to_end(&mut bytes).ok()?;
    (bytes.len() as u64 <= cap).then_some(bytes)
}

fn http_client() -> Option<&'static reqwest::blocking::Client> {
    static CLIENT: OnceLock<Option<reqwest::blocking::Client>> = OnceLock::new();
    CLIENT
        .get_or_init(|| {
            reqwest::blocking::Client::builder()
                .timeout(TIMEOUT)
                .user_agent("lpm")
                .build()
                .ok()
        })
        .as_ref()
}

fn get(client: &reqwest::blocking::Client, url: Url) -> Option<reqwest::blocking::Response> {
    let resp = client.get(url).send().ok()?;
    resp.status().is_success().then_some(resp)
}

fn fetch_icon(origin: &Url) -> Option<Vec<u8>> {
    let client = http_client()?;
    if let Some(resp) = origin
        .join("/favicon.ico")
        .ok()
        .and_then(|u| get(client, u))
    {
        if let Some(bytes) = read_capped(resp, MAX_BYTES).filter(|b| image_mime(b).is_some()) {
            return Some(bytes);
        }
    }
    let page = get(client, origin.clone())?;
    let base = page.url().clone();
    let html = read_capped_lossy(page, PAGE_BYTES);
    let href = icon_href(&html)?;
    if href.starts_with("data:") {
        return inline_icon(&href).filter(|b| image_mime(b).is_some());
    }
    let icon = base
        .join(&href)
        .ok()
        .filter(|u| matches!(u.scheme(), "http" | "https"))?;
    read_capped(get(client, icon)?, MAX_BYTES).filter(|b| image_mime(b).is_some())
}

fn read_capped_lossy(resp: reqwest::blocking::Response, cap: u64) -> String {
    let mut bytes = Vec::new();
    let _ = resp.take(cap).read_to_end(&mut bytes);
    String::from_utf8_lossy(&bytes).into_owned()
}

/// Held while a site is looked up, so the sidebar and a phone asking at once
/// share one fetch.
fn site_lock(key: &str) -> Arc<Mutex<()>> {
    static LOCKS: OnceLock<Mutex<HashMap<String, Arc<Mutex<()>>>>> = OnceLock::new();
    let mut locks = LOCKS
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner());
    locks.entry(key.to_string()).or_default().clone()
}

/// The icon for `link`'s site as a data URL, or None when it has none (the
/// caller draws a letter instead). Blocking: a cache miss goes to the network.
pub fn icon_for(link: &str) -> Option<String> {
    let url = Url::parse(link.trim()).ok()?;
    if !matches!(url.scheme(), "http" | "https") {
        return None;
    }
    let key = site_key(&url)?;
    let lock = site_lock(&key);
    let _held = lock.lock().unwrap_or_else(|e| e.into_inner());
    let dir = cache_dir();
    let found = dir.join(format!("{key}.icon"));
    let missing = dir.join(format!("{key}.none"));
    let cached = std::fs::read(&found).ok().and_then(|b| data_url(&b));
    if cached.is_some() && fresh(&found, KEEP_FOUND) {
        return cached;
    }
    if fresh(&missing, KEEP_MISSING) {
        return None;
    }
    let mut origin = url.clone();
    origin.set_path("/");
    origin.set_query(None);
    origin.set_fragment(None);
    let _ = std::fs::create_dir_all(&dir);
    match fetch_icon(&origin) {
        Some(bytes) => {
            let _ = std::fs::remove_file(&missing);
            let _ = std::fs::write(&found, &bytes);
            data_url(&bytes)
        }
        None if cached.is_some() => cached,
        None => {
            let _ = std::fs::write(&missing, b"");
            None
        }
    }
}

#[tauri::command]
pub async fn link_icon(url: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || icon_for(&url))
        .await
        .ok()
        .flatten()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn picks_the_page_icon_before_a_touch_icon() {
        let html = r#"<head><link rel="apple-touch-icon" href="/touch.png">
            <LINK REL='shortcut icon' HREF='/static/fav.ico'><link rel=icon href=/x.png></head>"#;
        assert_eq!(icon_href(html).as_deref(), Some("/static/fav.ico"));
        assert_eq!(
            icon_href(r#"<link href="/t.png" rel="apple-touch-icon-precomposed">"#).as_deref(),
            Some("/t.png")
        );
        assert_eq!(icon_href(r#"<link rel="stylesheet" href="/a.css">"#), None);
        assert_eq!(icon_href(r#"<link rel="iconic" href="/a.png">"#), None);
    }

    #[test]
    fn knows_images_from_pages() {
        assert_eq!(image_mime(b"\x89PNG\r\n\x1a\nrest"), Some("image/png"));
        assert_eq!(image_mime(&[0, 0, 1, 0, 1]), Some("image/x-icon"));
        assert_eq!(image_mime(b"  <svg xmlns='x'/>"), Some("image/svg+xml"));
        assert_eq!(image_mime(b"<!doctype html><html>"), None);
    }

    #[test]
    fn site_keys_are_plain_file_names() {
        let key = |u: &str| site_key(&Url::parse(u).unwrap());
        assert_eq!(
            key("https://Acme.Atlassian.net/browse/AND-1").as_deref(),
            Some("acme.atlassian.net")
        );
        assert_eq!(
            key("http://localhost:3000/x").as_deref(),
            Some("localhost_3000")
        );
        assert_eq!(key("http://[::1]:8080/").as_deref(), Some("___1__8080"));
    }

    #[test]
    fn reads_an_inline_icon() {
        let png = base64::engine::general_purpose::STANDARD.encode(b"\x89PNG\r\n\x1a\nxx");
        let bytes = inline_icon(&format!("data:image/png;base64,{png}")).unwrap();
        assert_eq!(image_mime(&bytes), Some("image/png"));
        let svg = inline_icon("data:image/svg+xml,%3Csvg%20xmlns%3D'x'%2F%3E").unwrap();
        assert_eq!(image_mime(&svg), Some("image/svg+xml"));
    }

    #[test]
    fn other_schemes_get_no_icon() {
        assert_eq!(icon_for("ftp://example.com/file"), None);
        assert_eq!(icon_for("not a url"), None);
    }
}
