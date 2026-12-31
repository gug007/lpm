//! What the app is told of a browser tab's page: where it is and what it's called.
use crate::rt::AppHandle;
use serde::Serialize;
use tauri::Emitter;

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct UrlChanged {
    id: String,
    url: String,
}

/// What a page may call itself, which it can make as long as it likes.
const MAX_TITLE: usize = 200;

#[derive(Clone, Serialize)]
struct TitleChanged {
    id: String,
    url: String,
    title: String,
}

/// What the tab's page is called now, for the address field to suggest it by.
pub(super) fn tell_title(wv: crate::rt::Webview, title: &str) {
    let title: String = crate::untrusted::one_line(title)
        .chars()
        .take(MAX_TITLE)
        .collect();
    if title.is_empty() {
        return;
    }
    // Asking the page for its address waits for the main thread, which is where
    // this comes from.
    std::thread::spawn(move || {
        let Ok(url) = wv.url().map(String::from) else {
            return;
        };
        let id = wv.label().to_string();
        let _ = wv.emit_to(
            "main",
            "browser-title-changed",
            TitleChanged { id, url, title },
        );
    });
}

/// Where the tab's page is now, for its address field.
pub(crate) fn tell_url(app: &AppHandle, id: &str, url: &str) {
    let _ = app.emit(
        "browser-url-changed",
        UrlChanged {
            id: id.to_string(),
            url: url.to_string(),
        },
    );
}
