// Service log streaming — port of desktop/log_streaming.go. A per-project
// poller thread captures each pane every 500ms and emits a `log-update` event
// when a pane's content changes. Keyed by project FILE name here, and by
// connection too for a paired Mac's windows (peerlogwatch.rs). Uses a std thread
// + AtomicBool cancel flag (PTY-style; no tokio).
use crate::rt::AppHandle;
use crate::{config, sessions};
use serde::Serialize;
use std::collections::{HashMap, HashSet};
use std::hash::Hash;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{Emitter, State};

const CAPTURE_LINES: i64 = 1000;
const POLL: Duration = Duration::from_millis(500);
/// The viewer a call that names none stands for.
pub(crate) const MAIN_VIEWER: &str = "main";

#[derive(Clone, Serialize)]
pub(crate) struct LogUpdate<'a> {
    pub(crate) project: &'a str,
    pub(crate) pane: usize,
    pub(crate) content: &'a str,
}

#[derive(Clone, Default)]
pub(crate) struct Flags {
    stop: Arc<AtomicBool>,
    // A window that joins a running poller starts with empty panes, and a pane
    // that hasn't changed since the last emit would never reach it.
    resend: Arc<AtomicBool>,
}

// One poller per key, refcounted by viewer. Both the main window and a
// detached mirror can watch the same project's logs; the poller must live while
// EITHER is watching, so a viewer set governs it instead of a bare cancel flag —
// otherwise one window pausing (hidden/deselected) would freeze the other's logs.
struct Stream {
    flags: Flags,
    viewers: HashSet<String>,
}

pub(crate) struct Streams<K>(Mutex<HashMap<K, Stream>>);

impl<K> Default for Streams<K> {
    fn default() -> Self {
        Self(Mutex::new(HashMap::new()))
    }
}

impl<K: Eq + Hash> Streams<K> {
    /// Adds `viewer` to `key`'s poller. The flags to run one by when there was
    /// none; never a second one, which would send every change twice.
    pub(crate) fn join(&self, key: K, viewer: String) -> Option<Flags> {
        let mut streams = self.0.lock().unwrap();
        if let Some(existing) = streams.get_mut(&key) {
            if existing.viewers.insert(viewer) {
                existing.flags.resend.store(true, Ordering::SeqCst);
            }
            return None;
        }
        let flags = Flags::default();
        streams.insert(
            key,
            Stream {
                flags: flags.clone(),
                viewers: HashSet::from([viewer]),
            },
        );
        Some(flags)
    }

    /// Stops the poller only when the last viewer leaves, so one window pausing
    /// doesn't freeze the other's live logs.
    pub(crate) fn leave(&self, key: &K, viewer: &str) {
        let mut streams = self.0.lock().unwrap();
        let Some(existing) = streams.get_mut(key) else {
            return;
        };
        existing.viewers.remove(viewer);
        if existing.viewers.is_empty() {
            existing.flags.stop.store(true, Ordering::SeqCst);
            streams.remove(key);
        }
    }

    pub(crate) fn stop_all(&self, gone: impl Fn(&K) -> bool) {
        self.0.lock().unwrap().retain(|key, stream| {
            let gone = gone(key);
            if gone {
                stream.flags.stop.store(true, Ordering::SeqCst);
            }
            !gone
        });
    }
}

/// What became of a pane's new text.
pub(crate) enum Sent {
    Yes,
    /// It couldn't be taken now; the pane goes out on the next tick.
    Later,
    /// Nobody is left to send to.
    Gone,
}

/// Captures `session`'s panes on a thread of its own and `send`s each one whose
/// text changed, until `flags` stop it.
pub(crate) fn spawn_poller(
    session: String,
    flags: Flags,
    send: impl Fn(usize, &str) -> Sent + Send + 'static,
) {
    std::thread::spawn(move || {
        let mut sent: HashMap<usize, String> = HashMap::new();
        while !flags.stop.load(Ordering::SeqCst) {
            if flags.resend.swap(false, Ordering::SeqCst) {
                sent.clear();
            }
            for (pane, pane_id) in sessions::list_pane_ids(&session).iter().enumerate() {
                let content = sessions::capture_pane(pane_id, CAPTURE_LINES).unwrap_or_default();
                if sent.get(&pane) == Some(&content) {
                    continue;
                }
                match send(pane, &content) {
                    Sent::Yes => {
                        sent.insert(pane, content);
                    }
                    Sent::Later => {}
                    Sent::Gone => return,
                }
            }
            std::thread::sleep(POLL);
        }
    });
}

// Keyed by project FILE name.
#[derive(Default)]
pub struct LogState {
    streams: Streams<String>,
}

#[tauri::command(async)]
pub fn start_log_streaming(
    app: AppHandle,
    state: State<'_, LogState>,
    project_name: String,
    viewer: Option<String>,
) -> Result<(), String> {
    // If the project can't be read, no-op.
    let Ok(info) = config::spawn_info(&project_name) else {
        return Ok(());
    };
    let viewer = viewer.unwrap_or_else(|| MAIN_VIEWER.to_string());
    if let Some(flags) = state.streams.join(project_name.clone(), viewer) {
        spawn_poller(info.session, flags, move |pane, content| {
            let _ = app.emit(
                "log-update",
                LogUpdate {
                    project: &project_name,
                    pane,
                    content,
                },
            );
            Sent::Yes
        });
    }
    Ok(())
}

#[tauri::command(async)]
pub fn stop_log_streaming(
    state: State<'_, LogState>,
    project_name: String,
    viewer: Option<String>,
) -> Result<(), String> {
    let viewer = viewer.as_deref().unwrap_or(MAIN_VIEWER);
    state.streams.leave(&project_name, viewer);
    Ok(())
}

#[tauri::command(async)]
pub fn get_service_logs(
    project_name: String,
    pane_index: i64,
    lines: i64,
) -> Result<String, String> {
    let info = config::spawn_info(&project_name)?;
    let idx = usize::try_from(pane_index).map_err(|_| "invalid pane index".to_string())?;
    capture_service_pane(&info.session, idx, lines)
}

/// The recent output of the `index`th pane of `session`, in pane order.
pub fn capture_service_pane(session: &str, index: usize, lines: i64) -> Result<String, String> {
    let pane_id = sessions::list_pane_ids(session)
        .into_iter()
        .nth(index)
        .ok_or_else(|| format!("pane index {index} out of range"))?;
    sessions::capture_pane(&pane_id, lines)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stopped(flags: &Flags) -> bool {
        flags.stop.load(Ordering::SeqCst)
    }

    #[test]
    fn viewers_share_a_poller_until_the_last_leaves() {
        let streams = Streams::default();
        let flags = streams.join("web", "main".into()).unwrap();
        assert!(streams.join("web", "detached:web".into()).is_none());
        streams.leave(&"web", "main");
        assert!(!stopped(&flags));
        streams.leave(&"web", "detached:web");
        assert!(stopped(&flags));
        assert!(streams.join("web", "main".into()).is_some());
    }

    #[test]
    fn only_a_viewer_that_joins_late_asks_for_every_pane_again() {
        let streams = Streams::default();
        let flags = streams.join("api", "main".into()).unwrap();
        streams.join("api", "main".into());
        assert!(!flags.resend.load(Ordering::SeqCst));
        streams.join("api", "detached:api".into());
        assert!(flags.resend.load(Ordering::SeqCst));
    }

    #[test]
    fn stopping_some_leaves_the_rest_running() {
        let streams = Streams::default();
        let mine = streams.join((1, "web"), "main".into()).unwrap();
        let theirs = streams.join((2, "web"), "main".into()).unwrap();
        streams.stop_all(|(conn, _)| *conn == 1);
        assert!(stopped(&mine) && !stopped(&theirs));
        assert!(streams.join((1, "web"), "main".into()).is_some());
        assert!(streams.join((2, "web"), "main".into()).is_none());
    }
}
