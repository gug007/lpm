//! Serves an HTML file and the files it links, for the file viewer's rendered
//! view and for action popups. The page sits in an iframe and loads its
//! stylesheets, scripts and images by relative URL, so it needs an origin to
//! resolve them against, and one that isn't the app's.
//!
//! Tauri answers any page it counts as the app's own, and a page from one of
//! the app's schemes is one. So a preview loads over loopback HTTP, like any
//! web page, and can call nothing. `lpm-preview://` is left with the files a
//! popup links, and a page opened from there in an app window runs no scripts.
//! On Windows Tauri goes by a page's origin, not its address, so previews stay
//! on the scheme with their origin taken away.
//!
//! A previewed page runs its own scripts, so it reaches only the folder it was
//! opened from, the way a browser keeps a local page to its folder: each
//! preview registers that folder under a random token, and a path that leaves
//! it is refused.

use std::collections::VecDeque;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use crate::loopbackhttp::empty;
use tauri::http::{header, HeaderValue, Request, Response, StatusCode};
use tauri::{AppHandle, Manager, Runtime, UriSchemeContext, UriSchemeResponder};

pub const SCHEME: &str = "lpm-preview";

/// Folders open to previews at once; the least recently opened goes first.
const MAX_ROOTS: usize = 32;

/// wry hands the webview a response body in one allocation.
const MAX_BYTES: u64 = 64 * 1024 * 1024;

#[derive(Default)]
pub struct PreviewRoots(Mutex<VecDeque<(String, PathBuf)>>);

impl PreviewRoots {
    pub(crate) fn token_for(&self, dir: PathBuf) -> String {
        let mut roots = self.0.lock().unwrap();
        if let Some(i) = roots.iter().position(|(_, d)| *d == dir) {
            let entry = roots.remove(i).expect("position is in range");
            let token = entry.0.clone();
            roots.push_back(entry);
            return token;
        }
        let token = uuid::Uuid::new_v4().simple().to_string();
        if roots.len() == MAX_ROOTS {
            roots.pop_front();
        }
        roots.push_back((token.clone(), dir));
        token
    }

    pub(crate) fn root(&self, token: &str) -> Option<PathBuf> {
        let roots = self.0.lock().unwrap();
        roots
            .iter()
            .find(|(t, _)| t == token)
            .map(|(_, d)| d.clone())
    }
}

/// The address an HTML file's folder is served at, or `None` for a file this
/// machine doesn't hold (an SSH project's, a paired computer's), which the
/// viewer renders from its text instead.
#[tauri::command(async)]
pub fn html_preview_root(app: crate::rt::AppHandle, path: String) -> Option<String> {
    if crate::mediapeer::split_peer_path(&path).is_some() {
        return None;
    }
    let file = PathBuf::from(crate::config::expand_home(&path));
    let dir = file.parent()?;
    if crate::sshexec::remote_project_for_path(&dir.to_string_lossy()).is_some() {
        return None;
    }
    let dir = dir.canonicalize().ok()?;
    folder_address(&app, app.state::<PreviewRoots>().token_for(dir))
}

/// WebView2 routes a scheme as `http://<scheme>.localhost/`.
#[cfg(windows)]
fn folder_address(_app: &crate::rt::AppHandle, token: String) -> Option<String> {
    Some(format!("http://{SCHEME}.localhost/{token}"))
}

/// The first preview starts the server.
#[cfg(not(windows))]
fn folder_address(app: &crate::rt::AppHandle, token: String) -> Option<String> {
    static PORT: std::sync::OnceLock<Option<u16>> = std::sync::OnceLock::new();
    let port = *PORT.get_or_init(|| {
        let app = app.clone();
        crate::loopbackhttp::start("html-preview", move |asked| {
            let path = asked.target.split(['?', '#']).next().unwrap_or_default();
            file(&app.state::<PreviewRoots>(), path)
        })
        .inspect_err(|why| eprintln!("{why}"))
        .ok()
    });
    Some(format!("http://127.0.0.1:{}/{token}", port?))
}

/// What a page from the scheme may do in an app window. Either way it has no
/// origin.
const SHUT_IN: &str = if cfg!(windows) {
    "sandbox allow-scripts allow-forms"
} else {
    "sandbox"
};

pub fn handle<R: Runtime>(
    ctx: UriSchemeContext<'_, R>,
    request: Request<Vec<u8>>,
    responder: UriSchemeResponder,
) {
    let label = ctx.webview_label().to_string();
    let app = ctx.app_handle().clone();
    // WKWebView calls the scheme handler on the main thread.
    std::thread::spawn(move || responder.respond(serve(&app, &label, request.uri().path())));
}

fn serve<R: Runtime>(app: &AppHandle<R>, label: &str, path: &str) -> Response<Vec<u8>> {
    if !crate::ipc_gate::can_read_previews(label) {
        return empty(StatusCode::FORBIDDEN);
    }
    let mut response = file(&app.state::<PreviewRoots>(), path);
    let headers = response.headers_mut();
    let any = HeaderValue::from_static("*");
    headers.insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, any);
    if crate::ipc_gate::is_app_webview(label) {
        let shut_in = HeaderValue::from_static(SHUT_IN);
        headers.insert(header::CONTENT_SECURITY_POLICY, shut_in);
    }
    response
}

/// The file at `/<token>/<path>`.
fn file(roots: &PreviewRoots, path: &str) -> Response<Vec<u8>> {
    let path = path.trim_start_matches('/');
    let (token, rel) = path.split_once('/').unwrap_or((path, ""));
    let Some(root) = roots.root(token) else {
        return empty(StatusCode::NOT_FOUND);
    };
    let Ok(rel) = urlencoding::decode(rel) else {
        return empty(StatusCode::BAD_REQUEST);
    };
    match read(&root, &rel) {
        // No caching, so a page reloaded after the file changed shows the change.
        Ok((bytes, mime)) => Response::builder()
            .header(header::CONTENT_TYPE, mime)
            .header(header::CACHE_CONTROL, "no-store")
            .body(bytes)
            .unwrap_or_else(|_| empty(StatusCode::INTERNAL_SERVER_ERROR)),
        Err(status) => empty(status),
    }
}

/// A file under `root` (canonical); a folder answers with its `index.html`.
/// Resolved through symlinks before the check, so neither `..` nor a link
/// reaches outside.
pub(crate) fn resolve(root: &Path, rel: &str) -> Result<(PathBuf, u64), StatusCode> {
    let mut path = root.join(rel);
    if path.is_dir() {
        path.push("index.html");
    }
    let path = path.canonicalize().map_err(|_| StatusCode::NOT_FOUND)?;
    if !path.starts_with(root) {
        return Err(StatusCode::FORBIDDEN);
    }
    // Checked before opening: opening a FIFO waits for a writer that may never come.
    let meta = std::fs::metadata(&path).map_err(|_| StatusCode::NOT_FOUND)?;
    if !meta.is_file() {
        return Err(StatusCode::FORBIDDEN);
    }
    Ok((path, meta.len()))
}

/// A file under `root` (canonical) and its type.
fn read(root: &Path, rel: &str) -> Result<(Vec<u8>, String), StatusCode> {
    let (path, len) = resolve(root, rel)?;
    if len > MAX_BYTES {
        return Err(StatusCode::PAYLOAD_TOO_LARGE);
    }
    let bytes = std::fs::read(&path).map_err(|_| StatusCode::NOT_FOUND)?;
    Ok((bytes, content_type(&path)))
}

/// WebKit reads text with no charset, from a page that names none, as Latin-1.
fn content_type(path: &Path) -> String {
    let mime = mime_guess::from_path(path).first_or_octet_stream();
    let essence = mime.essence_str();
    if essence.starts_with("text/") || essence.ends_with("/javascript") {
        format!("{essence}; charset=utf-8")
    } else {
        essence.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn site() -> (tempfile::TempDir, PathBuf) {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("site");
        std::fs::create_dir_all(root.join("css")).unwrap();
        std::fs::write(root.join("index.html"), "<h1>hi</h1>").unwrap();
        std::fs::write(root.join("css/app.css"), "h1{}").unwrap();
        std::fs::write(tmp.path().join("secret.txt"), "key").unwrap();
        let root = root.canonicalize().unwrap();
        (tmp, root)
    }

    #[test]
    fn serves_files_under_the_root_with_their_type() {
        let (_tmp, root) = site();
        let (bytes, mime) = read(&root, "css/app.css").unwrap();
        assert_eq!(bytes, b"h1{}");
        assert_eq!(mime, "text/css; charset=utf-8");
    }

    #[test]
    fn a_folder_answers_with_its_index() {
        let (_tmp, root) = site();
        let (bytes, mime) = read(&root, "").unwrap();
        assert_eq!(bytes, b"<h1>hi</h1>");
        assert_eq!(mime, "text/html; charset=utf-8");
    }

    #[test]
    fn refuses_paths_outside_the_root() {
        let (_tmp, root) = site();
        assert_eq!(read(&root, "../secret.txt"), Err(StatusCode::FORBIDDEN));
        let outside = root.parent().unwrap().join("secret.txt");
        assert_eq!(
            read(&root, &outside.to_string_lossy()),
            Err(StatusCode::FORBIDDEN)
        );
        assert_eq!(read(&root, "missing.js"), Err(StatusCode::NOT_FOUND));
    }

    #[cfg(unix)]
    #[test]
    fn refuses_a_link_out_of_the_root() {
        let (_tmp, root) = site();
        let outside = root.parent().unwrap().join("secret.txt");
        std::os::unix::fs::symlink(&outside, root.join("leak.txt")).unwrap();
        assert_eq!(read(&root, "leak.txt"), Err(StatusCode::FORBIDDEN));
    }

    #[test]
    fn a_preview_answers_only_under_its_folders_token() {
        let (_tmp, root) = site();
        let roots = PreviewRoots::default();
        let token = roots.token_for(root);
        let page = file(&roots, &format!("/{token}/index.html"));
        assert_eq!(page.body(), b"<h1>hi</h1>");
        let cors = page.headers().get(header::ACCESS_CONTROL_ALLOW_ORIGIN);
        assert!(cors.is_none(), "no other site may read it");
        for refused in ["/index.html", "/nope/index.html", "/", ""] {
            assert_eq!(file(&roots, refused).status(), StatusCode::NOT_FOUND);
        }
        let outside = file(&roots, &format!("/{token}/..%2Fsecret.txt"));
        assert_eq!(outside.status(), StatusCode::FORBIDDEN);
    }

    #[test]
    fn a_folder_keeps_its_token_and_the_oldest_goes_first() {
        let roots = PreviewRoots::default();
        let first = roots.token_for(PathBuf::from("/a"));
        assert_eq!(roots.token_for(PathBuf::from("/a")), first);
        for i in 0..MAX_ROOTS {
            roots.token_for(PathBuf::from(format!("/b{i}")));
        }
        assert_eq!(roots.root(&first), None);
    }
}
