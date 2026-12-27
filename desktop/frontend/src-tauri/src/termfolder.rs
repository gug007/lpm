//! The folder a terminal's shell is in now. zsh and bash say it before each
//! prompt (shellwrap.rs), which is what Windows has to go by; for a shell that
//! doesn't, the system is asked about the process in front, then the shell's.
use crate::pty::{PtySession, PtyState};
use std::path::Path;
use tauri::State;

/// None for a terminal on a remote host, whose folder is on another machine, and
/// when it can't be told or is gone.
#[tauri::command(async)]
pub fn terminal_folder(state: State<'_, PtyState>, id: String) -> Option<String> {
    folder_of(&state, &id)
}

pub(crate) fn folder_of(state: &PtyState, id: &str) -> Option<String> {
    let sess = crate::pty::session(state, id)?;
    if sess.remote {
        return None;
    }
    let told = sess.command_marks.lock().unwrap().folder();
    told.or_else(|| asked(state, &sess))
        .filter(|folder| Path::new(folder).is_dir())
}

#[cfg(unix)]
fn asked(state: &PtyState, sess: &PtySession) -> Option<String> {
    let front = crate::pty::foreground_leader(sess);
    let shell = crate::pty::local_session_pid(state, &sess.id);
    let pids: Vec<i32> = front.into_iter().chain(shell).collect();
    let folders = crate::procinfo::cwds(&pids);
    pids.iter().find_map(|pid| folders.get(pid).cloned())
}

#[cfg(windows)]
fn asked(_state: &PtyState, _sess: &PtySession) -> Option<String> {
    None
}

/// A folder as the shell spells it, spelled as the system does: Git Bash says
/// `/c/Users/me` for `C:\Users\me`. None for one that only exists inside it.
pub(crate) fn native(told: &str) -> Option<String> {
    #[cfg(windows)]
    return crate::phonefile::msys_to_windows(told);
    #[cfg(not(windows))]
    return told.starts_with('/').then(|| told.to_string());
}
