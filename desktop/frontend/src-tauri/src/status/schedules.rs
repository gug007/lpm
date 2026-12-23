//! Agents that will start a turn by themselves. Claude's /loop, and the tasks it
//! schedules for its own session, live in its process and fire only while that
//! runs, so a session waiting for one looks finished but closing it ends the
//! schedule. Each Stop says whether anything is scheduled. That outlives the
//! finish it came with, which is dismissed or archived long before the next run,
//! and is kept on disk for the terminals that outlive lpm.
use super::StatusStore;
use crate::config;
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::{Arc, LazyLock, Mutex};
use tauri::{Emitter, Manager};

/// The session on a terminal that has something scheduled.
#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
pub(super) struct Scheduled {
    project: String,
    key: String,
}

static WRITTEN: LazyLock<Mutex<Vec<u8>>> = LazyLock::new(Mutex::default);

fn path() -> PathBuf {
    config::lpm_dir().join("scheduled-agents.json")
}

/// Take back what the last run knew, before any agent can report.
pub(super) fn restore(store: &StatusStore) {
    let Ok(bytes) = std::fs::read(path()) else {
        return;
    };
    if let Ok(saved) = serde_json::from_slice(&bytes) {
        *store.scheduled.write().unwrap() = saved;
        *WRITTEN.lock().unwrap() = bytes;
    }
}

/// Forget the agents whose terminals didn't outlive the last run, once those
/// that did are back.
pub fn settle(app: &AppHandle) {
    let state = app.state::<crate::pty::PtyState>();
    let store = app.state::<Arc<StatusStore>>();
    for project in store.retain_scheduled(|pane| crate::pty::session_exists(&state, pane)) {
        let _ = app.emit("status-changed", project);
    }
}

pub fn save(store: &StatusStore) {
    let panes: BTreeMap<String, Scheduled> = store
        .scheduled
        .read()
        .unwrap()
        .iter()
        .map(|(pane, s)| (pane.clone(), s.clone()))
        .collect();
    let mut written = WRITTEN.lock().unwrap();
    if panes.is_empty() {
        if !written.is_empty() && std::fs::remove_file(path()).is_ok() {
            written.clear();
        }
        return;
    }
    let Ok(bytes) = serde_json::to_vec_pretty(&panes) else {
        return;
    };
    if *written == bytes {
        return;
    }
    let _ = std::fs::create_dir_all(config::lpm_dir());
    if crate::fsatomic::write(&path(), &bytes, crate::fsatomic::Mode::Exact(0o600)).is_ok() {
        *written = bytes;
    }
}

impl StatusStore {
    /// What the session `key` said as its turn stopped: whether it has anything
    /// scheduled. A terminal runs one session at a time, so this replaces what
    /// an earlier one there said. True when it changed.
    pub fn note_schedule(&self, project: &str, key: &str, pane: &str, scheduled: bool) -> bool {
        if pane.is_empty() {
            return false;
        }
        let mut panes = self.scheduled.write().unwrap();
        if !scheduled {
            return panes.remove(pane).is_some();
        }
        let now = Scheduled {
            project: project.to_string(),
            key: key.to_string(),
        };
        panes.insert(pane.to_string(), now.clone()) != Some(now)
    }

    /// The session `key` ended, and its schedule with it.
    pub fn end_schedule(&self, key: &str) -> bool {
        let mut panes = self.scheduled.write().unwrap();
        let before = panes.len();
        panes.retain(|_, s| s.key != key);
        panes.len() != before
    }

    /// `project`'s terminals whose agent will wake itself up, in a stable order.
    pub fn scheduled_panes(&self, project: &str) -> Vec<String> {
        let panes = self.scheduled.read().unwrap();
        let mut out: Vec<String> = panes
            .iter()
            .filter(|(_, s)| s.project == project)
            .map(|(pane, _)| pane.clone())
            .collect();
        out.sort();
        out
    }

    pub(super) fn unschedule_pane(&self, pane: &str) -> bool {
        self.scheduled.write().unwrap().remove(pane).is_some()
    }

    pub(super) fn repane_schedule(&self, old_pane: &str, new_pane: &str) -> bool {
        let mut panes = self.scheduled.write().unwrap();
        let Some(s) = panes.remove(old_pane) else {
            return false;
        };
        panes.insert(new_pane.to_string(), s);
        true
    }

    pub(super) fn rehome_schedule(&self, pane: &str, to: &str) -> bool {
        let mut panes = self.scheduled.write().unwrap();
        let Some(s) = panes.get_mut(pane) else {
            return false;
        };
        s.project = to.to_string();
        true
    }

    /// Drop the terminals `keep` turns down, returning the projects they were in.
    fn retain_scheduled(&self, keep: impl Fn(&str) -> bool) -> Vec<String> {
        let mut dropped = Vec::new();
        self.scheduled.write().unwrap().retain(|pane, s| {
            let kept = keep(pane);
            if !kept {
                dropped.push(s.project.clone());
            }
            kept
        });
        dropped.sort();
        dropped.dedup();
        dropped
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scheduled(panes: &[(&str, &str, &str)]) -> StatusStore {
        let store = StatusStore::new();
        for (project, key, pane) in panes {
            assert!(store.note_schedule(project, key, pane, true));
        }
        store
    }

    #[test]
    fn a_session_is_scheduled_until_a_stop_says_otherwise() {
        let s = scheduled(&[("web", "claude_code_a", "t1"), ("api", "claude_code_b", "t2")]);
        assert_eq!(s.scheduled_panes("web"), ["t1"]);
        assert!(!s.note_schedule("web", "claude_code_a", "t1", true), "nothing new");
        assert!(s.note_schedule("web", "claude_code_a", "t1", false));
        assert!(!s.note_schedule("web", "claude_code_a", "t1", false));
        assert!(s.scheduled_panes("web").is_empty());
        assert_eq!(s.scheduled_panes("api"), ["t2"]);
        assert!(!s.note_schedule("web", "claude_code_c", "", true), "no terminal");
    }

    #[test]
    fn dismissing_or_archiving_its_finish_leaves_the_schedule() {
        let s = scheduled(&[("web", "claude_code_a", "t1")]);
        s.set(
            "web",
            super::super::StatusEntry {
                key: "claude_code_a".into(),
                value: super::super::STATUS_DONE.into(),
                pane_id: "t1".into(),
                ..Default::default()
            },
        );
        assert!(s.clear_by_pane_value("web", "t1", super::super::STATUS_DONE));
        assert_eq!(s.scheduled_panes("web"), ["t1"]);
    }

    #[test]
    fn it_ends_with_its_session_or_its_tab() {
        let s = scheduled(&[("web", "claude_code_a", "t1"), ("web", "claude_code_b", "t2")]);
        assert!(s.end_schedule("claude_code_a"));
        assert!(!s.end_schedule("claude_code_a"));
        assert!(s.clear_pane("web", "t2"));
        assert!(s.scheduled_panes("web").is_empty());
    }

    #[test]
    fn it_follows_its_tab_to_a_new_terminal_and_another_project() {
        let s = scheduled(&[("web", "claude_code_a", "t1")]);
        assert!(s.move_pane("web", "t1", "t2"));
        assert!(s.move_pane_project("t2", "web", "api"));
        assert!(s.scheduled_panes("web").is_empty());
        assert_eq!(s.scheduled_panes("api"), ["t2"]);
    }

    #[test]
    fn a_terminal_that_did_not_come_back_is_forgotten() {
        let s = scheduled(&[("web", "claude_code_a", "t1"), ("api", "claude_code_b", "t2")]);
        assert_eq!(s.retain_scheduled(|pane| pane == "t1"), ["api"]);
        assert_eq!(s.scheduled_panes("web"), ["t1"]);
        assert!(s.scheduled_panes("api").is_empty());
    }
}
