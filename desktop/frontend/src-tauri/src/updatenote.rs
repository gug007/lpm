// Which update lpm just came back from. The version that last ran is kept, and
// a different one at launch is an update — whoever started it: this window,
// `lpm update`, the idle setting, a phone or a paired Mac, or a downloaded
// installer. When this lpm installed it, the note also says what the restart did
// to the work running then: the agents the terminal host kept, counted again
// once it has handed them back, and whatever stopped with lpm.
use crate::pty::PtyState;
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::OnceLock;
use std::time::Duration;
use tauri::Manager;

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct UpdateNote {
    pub from: String,
    pub to: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub restart: Option<Outcome>,
}

/// The note as this computer's own window tells it.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NoteHere {
    #[serde(flatten)]
    note: UpdateNote,
    /// Nobody was at the computer when lpm came back, so the window keeps the
    /// note up for them.
    unattended: bool,
}

#[derive(Serialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Outcome {
    /// Agents mid-turn that the host kept, found running again.
    pub kept: usize,
    /// Agents stopped mid-turn: in terminals lpm ran itself, or kept ones that
    /// didn't come back.
    pub stopped: usize,
    /// Other programs in terminals lpm ran itself.
    pub ended: usize,
    /// Background actions, which run inside lpm.
    pub actions: usize,
}

/// Written on the way out of an install, for the lpm it installs.
#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct Restart {
    to: String,
    kept_panes: Vec<String>,
    stopped: usize,
    ended: usize,
    actions: usize,
}

/// Someone who pressed Update and watched last touched the computer this
/// recently.
const WATCHED_WITHIN: Duration = Duration::from_secs(60);

static NOTE: OnceLock<Option<UpdateNote>> = OnceLock::new();
static SHOWN: AtomicBool = AtomicBool::new(false);

fn path() -> PathBuf {
    crate::config::lpm_dir().join("last-version")
}

fn restart_path() -> PathBuf {
    crate::config::lpm_dir().join("update-restart.json")
}

/// The note, once per launch, to the first window that asks.
#[tauri::command(async)]
pub fn take_update_note(app: AppHandle) -> Option<NoteHere> {
    let note = landed(&app)?;
    (!SHOWN.swap(true, Ordering::SeqCst)).then(|| NoteHere {
        note,
        unattended: crate::away::away_for().is_some_and(|away| away > WATCHED_WITHIN),
    })
}

/// The note, for phones: each tells it once, however long after the restart it
/// is opened.
pub(crate) fn landed(app: &AppHandle) -> Option<UpdateNote> {
    NOTE.get_or_init(|| read(app)).clone()
}

fn read(app: &AppHandle) -> Option<UpdateNote> {
    let restart = take_restart();
    let to = crate::updates::current_version();
    if to == "dev" {
        return None;
    }
    let from = std::fs::read_to_string(path()).unwrap_or_default();
    let from = from.trim();
    if from == to {
        return None;
    }
    let _ = std::fs::write(path(), &to);
    if from.is_empty() {
        return None;
    }
    let restart = restart.filter(|r| r.to == to).map(|r| outcome(app, r));
    Some(UpdateNote {
        from: from.to_string(),
        to,
        restart,
    })
}

fn take_restart() -> Option<Restart> {
    let bytes = std::fs::read(restart_path()).ok()?;
    let _ = std::fs::remove_file(restart_path());
    serde_json::from_slice(&bytes).ok()
}

fn outcome(app: &AppHandle, restart: Restart) -> Outcome {
    crate::termkeep::wait_adopted();
    let ptys = app.state::<PtyState>();
    let kept = restart
        .kept_panes
        .iter()
        .filter(|pane| crate::pty::is_hosted(&ptys, pane))
        .count();
    Outcome {
        kept,
        stopped: restart.stopped + restart.kept_panes.len() - kept,
        ended: restart.ended,
        actions: restart.actions,
    }
}

/// Writes down, just before an install restarts lpm into `to`, what the
/// restart keeps and what it stops.
#[cfg_attr(not(any(target_os = "macos", windows)), allow(dead_code))]
pub(crate) fn note_restart(app: &AppHandle, to: &str) {
    let (places, kept) = crate::updatebusy::look(app, true);
    let restart = Restart {
        to: to.to_string(),
        kept_panes: kept.into_iter().collect(),
        stopped: places.iter().map(|p| p.agents).sum(),
        ended: places.iter().map(|p| p.terminals).sum(),
        actions: places.iter().map(|p| p.actions.len()).sum(),
    };
    if let Ok(bytes) = serde_json::to_vec(&restart) {
        let _ =
            crate::fsatomic::write(&restart_path(), &bytes, crate::fsatomic::Mode::Exact(0o600));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_note_without_a_restart_leaves_it_out() {
        let note = UpdateNote {
            from: "0.7.80".into(),
            to: "0.7.81".into(),
            restart: None,
        };
        let json = serde_json::to_value(&note).unwrap();
        assert!(json.get("restart").is_none());
    }

    #[test]
    fn the_window_reads_whether_anyone_was_here_beside_the_note() {
        let here = NoteHere {
            note: UpdateNote {
                from: "0.7.80".into(),
                to: "0.7.81".into(),
                restart: Some(Outcome {
                    stopped: 1,
                    ..Outcome::default()
                }),
            },
            unattended: true,
        };
        let json = serde_json::to_value(&here).unwrap();
        assert_eq!(json["to"], "0.7.81");
        assert_eq!(json["restart"]["stopped"], 1);
        assert_eq!(json["unattended"], true);
    }

    #[test]
    fn a_restart_reads_back_what_was_written() {
        let restart = Restart {
            to: "0.7.81".into(),
            kept_panes: vec!["p1".into()],
            stopped: 1,
            ended: 2,
            actions: 1,
        };
        let back: Restart = serde_json::from_slice(&serde_json::to_vec(&restart).unwrap()).unwrap();
        assert_eq!(back.to, "0.7.81");
        assert_eq!(back.kept_panes, vec!["p1".to_string()]);
        assert_eq!((back.stopped, back.ended, back.actions), (1, 2, 1));
    }
}
