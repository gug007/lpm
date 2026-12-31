//! The errors and failed requests of a browser tab's page, or a mini app's, for
//! the count in its bar. A script of lpm's own (mobile/shared/web/popup/page-errors.js,
//! which the phones' mini apps use too) is in the page before the page's scripts
//! and posts a short list as they happen, so nothing polls. The
//! message goes to a listener that knows nothing but this list: the tabs'
//! webviews stay out of every capability and ipc_gate.rs still turns away their
//! calls. The page could post one itself, so what arrives is untrusted text,
//! capped in size, number and rate here whatever the script did. A mini app's
//! page drawn in a frame posts to the window around it, which hands it on.
use crate::rt::{AppHandle, Webview};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};
use tauri::webview::PageLoadEvent;
use tauri::{Emitter, Manager};

use crate::page_messages::{self, From};
use crate::untrusted::{one_line, plain};

const SCRIPT: &str = include_str!("../../../../mobile/shared/web/popup/page-errors.js");
const KEY_SLOT: &str = "__LPM_ERRORS_KEY__";
const CHANNEL_SLOT: &str = "__LPM_ERRORS_CHANNEL__";
const PAGE_SLOT: &str = "__LPM_ERRORS_PAGE__";
/// What the page posts to, and the one field of what it posts.
const CHANNEL: &str = "lpmPageErrors";
const CHANGED: &str = "browser-errors-changed";

/// In UTF-16 units, as both engines count a message.
const MAX_REPORT: usize = 64 * 1024;
const MAX_ERRORS: usize = 50;
const MAX_MESSAGE: usize = 1000;
/// The method and address of a failed request, as the script cuts them.
const MAX_REQUEST: usize = 521;
const MAX_FILE: usize = 500;
const MAX_STACK: usize = 4000;
const MAX_PAGE: usize = 64;
/// The script sends two a second at most.
const REPORTS: u32 = 8;
const PER: Duration = Duration::from_secs(1);

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ErrorKind {
    Error,
    Rejection,
    Console,
    Request,
}

/// One error, however many times it came.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PageError {
    pub key: u32,
    pub kind: ErrorKind,
    pub message: String,
    /// What a failed request asked for, "GET https://…"; empty for the rest.
    pub request: String,
    pub file: String,
    pub line: Option<u32>,
    pub column: Option<u32>,
    pub stack: String,
    pub count: u32,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PageErrors {
    pub errors: Vec<PageError>,
    /// How many came that aren't in `errors`.
    pub more: u32,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Changed {
    id: String,
    count: usize,
}

#[derive(Deserialize)]
struct Message {
    #[serde(rename = "lpmPageErrors")]
    report: Report,
}

#[derive(Deserialize)]
struct Report {
    /// Made up anew by each document, so two pages' keys never mix.
    page: String,
    errors: Vec<Reported>,
    #[serde(default)]
    more: u32,
}

/// The first report of an error is whole; a later one says only how many times
/// it came by then.
#[derive(Deserialize)]
struct Reported {
    key: u32,
    count: u32,
    kind: Option<ErrorKind>,
    #[serde(default)]
    message: String,
    #[serde(default)]
    request: String,
    #[serde(default)]
    file: String,
    line: Option<u32>,
    column: Option<u32>,
    #[serde(default)]
    stack: String,
}

/// A mini app's page within the document lpm wrote it into, for its script
/// (src/popup/pageOrigin.ts).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PageOrigin {
    name: String,
    /// Where the files beside it are served, when it has any.
    base: String,
    at: u32,
    added: u32,
    shift: u32,
}

#[derive(Default)]
struct Tab {
    /// The script's name on this tab's pages.
    key: String,
    /// The window that shows it, when that isn't the main one.
    window: Option<String>,
    page: String,
    list: PageErrors,
    since: Option<Instant>,
    reports: u32,
}

impl Tab {
    /// Whether another report may be read now. A page that posts in a loop is
    /// turned away before its text is even copied.
    fn admits(&mut self, now: Instant) -> bool {
        if self
            .since
            .is_none_or(|since| now.duration_since(since) >= PER)
        {
            self.since = Some(now);
            self.reports = 0;
        }
        self.reports += 1;
        self.reports <= REPORTS
    }

    /// Whether the list is any different for it.
    fn take(&mut self, report: Report) -> bool {
        let mut changed = false;
        let page: String = report.page.chars().take(MAX_PAGE).collect();
        if page != self.page {
            self.page = page;
            changed = self.empty();
        }
        for error in report.errors.into_iter().take(MAX_ERRORS) {
            if let Some(known) = self.list.errors.iter_mut().find(|e| e.key == error.key) {
                let count = error.count.max(1);
                changed |= known.count != count;
                known.count = count;
            } else if self.list.errors.len() < MAX_ERRORS {
                if let Some(new) = tidy(error) {
                    self.list.errors.push(new);
                    changed = true;
                }
            }
        }
        changed |= self.list.more != report.more;
        self.list.more = report.more;
        changed
    }

    fn empty(&mut self) -> bool {
        std::mem::take(&mut self.list) != PageErrors::default()
    }
}

fn cut(text: String, max: usize) -> String {
    match text.char_indices().nth(max) {
        Some((at, _)) => format!("{}…", &text[..at]),
        None => text,
    }
}

fn tidy(error: Reported) -> Option<PageError> {
    let kind = error.kind?;
    let message = cut(plain(&error.message), MAX_MESSAGE);
    Some(PageError {
        key: error.key,
        kind,
        message: if message.is_empty() {
            "An error with no message".to_string()
        } else {
            message
        },
        request: cut(one_line(&error.request), MAX_REQUEST),
        file: cut(one_line(&error.file), MAX_FILE),
        line: error.line,
        column: error.column,
        stack: cut(plain(&error.stack), MAX_STACK),
        count: error.count.max(1),
    })
}

fn tabs() -> MutexGuard<'static, HashMap<String, Tab>> {
    static TABS: OnceLock<Mutex<HashMap<String, Tab>>> = OnceLock::new();
    TABS.get_or_init(Default::default).lock().unwrap()
}

fn changed(app: &AppHandle, id: &str, count: usize) {
    let window = tabs().get(id).and_then(|tab| tab.window.clone());
    let _ = app.emit_to(
        window.as_deref().unwrap_or("main"),
        CHANGED,
        Changed {
            id: id.to_string(),
            count,
        },
    );
}

/// The script for a new tab's pages, or for the mini app's `page`.
pub(crate) fn script(id: &str, page: Option<&PageOrigin>) -> String {
    let key = format!("__lpmErrors_{}", uuid::Uuid::new_v4().simple());
    let script = SCRIPT
        .replace(KEY_SLOT, &format!("{key:?}"))
        .replace(CHANNEL_SLOT, &format!("{CHANNEL:?}"))
        .replace(PAGE_SLOT, &serde_json::json!(page).to_string());
    tabs().insert(
        id.to_string(),
        Tab {
            key,
            ..Tab::default()
        },
    );
    script
}

/// Starts taking the reports of a tab that just opened.
pub(crate) fn listen(page: &Webview) {
    let (app, id) = (page.app_handle().clone(), page.label().to_string());
    page_messages::listen(page, CHANNEL, From::Page, move |size, body| {
        received(&app, &id, size, body)
    });
    // Its first page may have had something to say before anyone listened.
    ask(page, "again");
}

/// A message from the tab `id`'s page, `size` long and read only if it's wanted.
fn received(app: &AppHandle, id: &str, size: usize, body: impl FnOnce() -> String) {
    let count = {
        let mut tabs = tabs();
        let Some(tab) = tabs.get_mut(id) else {
            return;
        };
        if !tab.admits(Instant::now()) || size > MAX_REPORT {
            return;
        }
        let Ok(message) = serde_json::from_str::<Message>(&body()) else {
            return;
        };
        if !tab.take(message.report) {
            return;
        }
        tab.list.errors.len()
    };
    changed(app, id, count);
}

/// The errors go with the page that had them. A page that only changes its own
/// address keeps them, as it loads nothing anew.
pub(crate) fn page_load(app: &AppHandle, id: &str, event: PageLoadEvent) {
    if event == PageLoadEvent::Started && tabs().get_mut(id).is_some_and(Tab::empty) {
        changed(app, id, 0);
    }
}

pub(crate) fn forget(id: &str) {
    tabs().remove(id);
}

fn ask(page: &Webview, what: &str) {
    let key = tabs().get(page.label()).map(|tab| tab.key.clone());
    if let Some(key) = key {
        let _ = page.eval(format!("window[{key:?}]?.{what}()"));
    }
}

/// A report from a mini app's page that `webview` draws in a frame, as the page
/// posted it; its `id` is one no browser tab has.
#[tauri::command(async)]
pub fn framed_page_errors(webview: Webview, id: String, report: String) -> Result<(), String> {
    if !crate::popup_view::is_tab_label(&id) {
        return Err(format!("invalid page id {id:?}"));
    }
    let app = webview.app_handle();
    let count = {
        let mut tabs = tabs();
        let tab = tabs.entry(id.clone()).or_insert_with(|| Tab {
            window: Some(webview.label().to_string()),
            ..Tab::default()
        });
        if !tab.admits(Instant::now()) || report.len() > MAX_REPORT {
            return Ok(());
        }
        let report = serde_json::from_str(&report).map_err(|e| e.to_string())?;
        if !tab.take(report) {
            return Ok(());
        }
        tab.list.errors.len()
    };
    changed(app, &id, count);
    Ok(())
}

/// A mini app's page drawn in a frame is gone.
#[tauri::command(async)]
pub fn forget_page_errors(id: String) {
    if crate::popup_view::is_tab_label(&id) {
        forget(&id);
    }
}

#[tauri::command(async)]
pub fn page_errors(id: String) -> PageErrors {
    tabs()
        .get(&id)
        .map(|tab| tab.list.clone())
        .unwrap_or_default()
}

#[tauri::command(async)]
pub fn clear_page_errors(app: AppHandle, id: String) {
    if let Some(page) = app.get_webview(&id) {
        ask(&page, "clear");
    }
    if tabs().get_mut(&id).is_some_and(Tab::empty) {
        changed(&app, &id, 0);
    }
}

#[cfg(test)]
#[path = "browser_errors_tests.rs"]
mod tests;
