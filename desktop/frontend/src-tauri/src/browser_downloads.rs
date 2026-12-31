//! The files a browser tab's page downloads. They go to the Downloads folder
//! under a name of their own, and the app is told as each starts and ends
//! (src/browserDownloads.ts). WebKit downloads nothing for a page unless someone
//! takes this on, and WebView2 shows its own list otherwise.
use crate::rt::{AppHandle, Webview};
use crate::untrusted::one_line;
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;
use tauri::webview::DownloadEvent;
use tauri::{Emitter, Manager};

#[cfg(target_os = "macos")]
mod macos;

const TOLD: &str = "browser-download";

#[derive(Debug, Clone, Copy, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
enum Phase {
    Started,
    Done,
    Failed,
    /// Called off, by the page or with its tab.
    Dropped,
}

#[derive(Debug, Clone, Serialize)]
struct Told {
    key: u32,
    /// The browser tab whose page it's for.
    tab: String,
    name: String,
    path: String,
    phase: Phase,
    /// Why it failed, in the engine's words; empty where it gives none.
    reason: String,
}

/// How a download that failed ended, where the engine says.
#[cfg_attr(not(target_os = "macos"), allow(dead_code))]
struct Failure {
    called_off: bool,
    reason: String,
}

struct Running {
    key: u32,
    tab: String,
    url: String,
    path: PathBuf,
    /// Nothing was there before, so what's left of one that fails is its own.
    fresh: bool,
}

static RUNNING: Mutex<Vec<Running>> = Mutex::new(Vec::new());
static NEXT: AtomicU32 = AtomicU32::new(1);

fn tell(app: &AppHandle, (key, tab): (u32, &str), path: &Path, phase: Phase, reason: String) {
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy())
        .unwrap_or_default();
    let told = Told {
        key,
        tab: tab.to_string(),
        name: one_line(&name),
        path: path.to_string_lossy().into_owned(),
        phase,
        reason: one_line(&reason),
    };
    let _ = app.emit_to("main", TOLD, told);
}

/// Keeps a file whose name the page made up inside the folder it's meant for.
fn inside(folder: &Path, asked: &Path) -> PathBuf {
    if asked.parent() == Some(folder) && asked.file_name().is_some() {
        return asked.to_path_buf();
    }
    folder.join(asked.file_name().unwrap_or("download".as_ref()))
}

fn failure() -> Failure {
    #[cfg(target_os = "macos")]
    if let Some(failure) = macos::last_failure() {
        return failure;
    }
    Failure {
        called_off: false,
        reason: String::new(),
    }
}

/// Half a file would pass for the whole one in the Downloads folder.
fn clear_away(download: &Running) {
    if download.fresh {
        let _ = std::fs::remove_file(&download.path);
    }
}

/// Lets each download start, and tells of it.
pub(crate) fn heard(page: Webview, event: DownloadEvent<'_>) -> bool {
    let app = page.app_handle();
    let tab = page.label();
    match event {
        DownloadEvent::Requested { url, destination } => {
            #[cfg(target_os = "macos")]
            macos::listen_for_failures();
            if let Ok(folder) = app.path().download_dir() {
                *destination = inside(&folder, destination);
            }
            let key = NEXT.fetch_add(1, Ordering::Relaxed);
            RUNNING.lock().unwrap().push(Running {
                key,
                tab: tab.to_string(),
                url: url.to_string(),
                path: destination.clone(),
                fresh: std::fs::symlink_metadata(&*destination).is_err(),
            });
            tell(app, (key, tab), destination, Phase::Started, String::new());
        }
        DownloadEvent::Finished { url, path, success } => {
            let ended = {
                let mut running = RUNNING.lock().unwrap();
                running
                    .iter()
                    .position(|r| r.tab == tab && r.url == url.as_str())
                    .map(|at| running.remove(at))
            };
            let Some(ended) = ended else {
                return true;
            };
            let path = path.unwrap_or_else(|| ended.path.clone());
            if success {
                tell(app, (ended.key, tab), &path, Phase::Done, String::new());
            } else {
                let Failure { called_off, reason } = failure();
                let phase = if called_off {
                    Phase::Dropped
                } else {
                    Phase::Failed
                };
                clear_away(&ended);
                tell(app, (ended.key, tab), &path, phase, reason);
            }
        }
        _ => {}
    }
    true
}

/// Nothing more is heard of the downloads of a tab that closed.
pub(crate) fn forget(app: &AppHandle, tab: &str) {
    let gone: Vec<Running> = {
        let mut running = RUNNING.lock().unwrap();
        let (gone, rest) = running.drain(..).partition(|r| r.tab == tab);
        *running = rest;
        gone
    };
    for download in gone {
        tell(
            app,
            (download.key, tab),
            &download.path,
            Phase::Dropped,
            String::new(),
        );
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_file_stays_in_the_folder_it_is_meant_for() {
        let folder = Path::new("/home/ada/Downloads");
        let at = |asked: &str| inside(folder, Path::new(asked));
        assert_eq!(
            at("/home/ada/Downloads/orders (1).csv"),
            folder.join("orders (1).csv")
        );
        assert_eq!(at("/home/ada/Downloads/../.zshrc"), folder.join(".zshrc"));
        assert_eq!(at("/etc/hosts"), folder.join("hosts"));
        assert_eq!(at("/home/ada/Downloads/.."), folder.join("download"));
    }

    #[test]
    fn what_is_left_of_a_failed_download_goes_but_never_a_file_that_was_there() {
        let dir = tempfile::tempdir().unwrap();
        let running = |name: &str, fresh| {
            let path = dir.path().join(name);
            std::fs::write(&path, "id,am").unwrap();
            Running {
                key: 1,
                tab: "browser-1".into(),
                url: "http://localhost:3000/orders.csv".into(),
                path,
                fresh,
            }
        };
        let half = running("orders.csv", true);
        clear_away(&half);
        assert!(!half.path.exists());
        let theirs = running("notes.csv", false);
        clear_away(&theirs);
        assert!(theirs.path.exists());
    }
}
