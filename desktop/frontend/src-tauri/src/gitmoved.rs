//! Telling everyone that lpm itself just moved a branch. The git watcher covers
//! only the project open on this machine, so a pull, merge or push run on any
//! other project — an auto pull, a tap on a phone, a click on a connected Mac —
//! went unseen here, on connected Macs and on phones until their next origin
//! check, and their ↓/↑ marks kept offering what was already done.
use crate::rt::AppHandle;
use serde_json::json;
use std::sync::OnceLock;
use tauri::Emitter;

pub(crate) const TURN_SAVED_EVENT: &str = "agent-turn-saved";

static APP: OnceLock<AppHandle> = OnceLock::new();

pub fn init(app: &AppHandle) {
    let _ = APP.set(app.clone());
}

/// The watcher's own `git-changed` for the project at `cwd`, as an unknown
/// change. It reaches connected Macs and phones the way the watcher's does.
pub fn announce(cwd: &str) {
    if let Some(app) = APP.get() {
        let _ = app.emit("git-changed", json!({ "path": cwd, "files": null }));
    }
}

/// An agent's turn in `project` was saved as over. It moved no file, so only a review
/// of that turn hears of it.
pub(crate) fn announce_turn(project: &str) {
    let (Some(app), Ok((root, _))) = (APP.get(), crate::config::project_root(project)) else {
        return;
    };
    let _ = app.emit(TURN_SAVED_EVENT, json!({ "path": root }));
}
