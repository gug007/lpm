//! The videos being made on this computer, for the sidebar and the Gallery:
//! those explaining an answer (answervideo) and those agents in lpm's terminals
//! make (folders.rs), with how each is going. One that ended stays listed for a
//! day, for whoever was away.
pub(crate) mod chat;
mod folders;
pub(crate) mod progress_file;

#[cfg(not(target_os = "macos"))]
pub(crate) use folders::is_any_running;

use crate::pty::PtyState;
use crate::rt::AppHandle;
use crate::status::{now_millis, StatusStore};
use folders::{Agent, Folders};
use notify::{RecommendedWatcher, RecursiveMode, Watcher};
use progress_file::{Now, Progress};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::mpsc::{channel, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, LazyLock, Mutex, OnceLock};
use std::time::Duration;
use tauri::{Emitter, Manager};

/// What `videos_making` answers changed.
pub(crate) const CHANGED_EVENT: &str = "videos-making-changed";

pub(crate) const RECENT_MS: i64 = 24 * 60 * 60 * 1000;
/// Files are written several at a time.
const SETTLE: Duration = Duration::from_millis(250);
/// While a video is being made: whether its run or its agent went away.
const LOOK: Duration = Duration::from_secs(10);

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Stage {
    Making,
    Ready,
    Failed,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MakingVideo {
    /// The answer's video, or the folder it's made in.
    pub(crate) id: String,
    pub(crate) project: String,
    pub(crate) title: String,
    pub(crate) stage: Stage,
    /// Which of its four steps it's on.
    pub(crate) step: usize,
    /// In ms since the epoch, as is `ended_at`.
    pub(crate) started_at: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) ended_at: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) now: Option<Now>,
    /// A picture of it so far.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) still: Option<String>,
    /// The finished file, once it's ready, and how long that is in seconds.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) path: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) duration: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) error: Option<String>,
    /// The tab its agent, or the answer it explains, is in.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) terminal_id: Option<String>,
    /// Whether it explains an answer, whose chat shows it.
    pub(crate) answer: bool,
}

enum Note {
    Folder(PathBuf),
    Look,
}

static NOTES: OnceLock<Sender<Note>> = OnceLock::new();
static FOLDERS: LazyLock<Mutex<Folders>> = LazyLock::new(Default::default);
static WATCHED: Mutex<Option<(PathBuf, RecommendedWatcher)>> = Mutex::new(None);

/// Something about an answer's video changed.
pub(crate) fn changed() {
    if let Some(notes) = NOTES.get() {
        let _ = notes.send(Note::Look);
    }
}

#[tauri::command(async)]
pub fn videos_making(app: AppHandle) -> Vec<MakingVideo> {
    let first = NOTES.get().is_none();
    let notes = NOTES.get_or_init(|| {
        let (send, receive) = channel();
        let app = app.clone();
        std::thread::spawn(move || follow(&app, &receive));
        send
    });
    if watch(notes) || first {
        settle(&app);
    }
    list(&app)
}

/// Starts watching explaincast's folder once there is one. Whether it did now.
fn watch(notes: &Sender<Note>) -> bool {
    let mut watched = WATCHED.lock().unwrap();
    if watched.as_ref().is_some_and(|(root, _)| root.is_dir()) {
        return false;
    }
    let Some(root) = crate::gallery::videos::root() else {
        return false;
    };
    // Changes are told by where a linked folder really is.
    let Ok(from) = root.canonicalize() else {
        return false;
    };
    let (notes, real, videos) = (notes.clone(), from.clone(), root.clone());
    let started = notify::recommended_watcher(move |event: notify::Result<notify::Event>| {
        let Ok(event) = event else {
            return;
        };
        if crate::watchfilter::is_read_only(&event) {
            return;
        }
        for path in &event.paths {
            if let Some(slug) = folders::slug_of(&from, path) {
                let _ = notes.send(Note::Folder(videos.join(slug)));
            } else if path.parent() == Some(&from) {
                let _ = notes.send(Note::Look);
            }
        }
    });
    let Ok(mut watcher) = started else {
        return false;
    };
    if watcher.watch(&real, RecursiveMode::Recursive).is_err() {
        return false;
    }
    FOLDERS.lock().unwrap().scan(&root, now_millis());
    *watched = Some((root, watcher));
    true
}

fn follow(app: &AppHandle, notes: &Receiver<Note>) {
    let mut last = Vec::new();
    let mut making = true;
    loop {
        let first = if making {
            notes.recv_timeout(LOOK)
        } else {
            notes.recv().map_err(RecvTimeoutError::from)
        };
        let mut next = match first {
            Ok(note) => Some(note),
            Err(RecvTimeoutError::Timeout) => None,
            Err(RecvTimeoutError::Disconnected) => return,
        };
        while let Some(note) = next {
            if let Note::Folder(path) = note {
                FOLDERS.lock().unwrap().read(path);
            }
            next = notes.recv_timeout(SETTLE).ok();
        }
        making = settle(app);
        let now = list(app);
        if now != last {
            let _ = app.emit(CHANGED_EVENT, ());
            last = now;
        }
    }
}

fn settle(app: &AppHandle) -> bool {
    let mut folders = FOLDERS.lock().unwrap();
    folders.settle(now_millis(), |progress| agent(app, progress))
}

/// What the agent in the tab a video is made from is doing.
fn agent(app: &AppHandle, progress: &Progress) -> Agent {
    if progress.tab.is_empty() {
        return Agent::Unknown;
    }
    let status = app.state::<Arc<StatusStore>>();
    let tab = status.current_pane(&progress.tab);
    if !crate::pty::session_exists(&app.state::<PtyState>(), &tab) {
        return Agent::Idle;
    }
    let on_tab = |entry: &crate::status::StatusEntry| {
        entry.pane_id == tab && crate::status::is_agent_key(&entry.key)
    };
    let entries = status.list(&progress.project);
    if !entries.iter().any(on_tab) {
        return Agent::Unknown;
    }
    let live = status.live_agent_entries_on(&progress.project, &tab);
    if live.is_empty() {
        Agent::Idle
    } else {
        Agent::Busy
    }
}

fn list(app: &AppHandle) -> Vec<MakingVideo> {
    let mut videos = crate::answervideo::listed(app, now_millis() - RECENT_MS);
    videos.extend(FOLDERS.lock().unwrap().list());
    let status = app.state::<Arc<StatusStore>>();
    for tab in videos.iter_mut().filter_map(|v| v.terminal_id.as_mut()) {
        *tab = status.current_pane(tab);
    }
    videos.sort_by(|a, b| (a.started_at, &a.id).cmp(&(b.started_at, &b.id)));
    videos
}
