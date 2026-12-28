// The question behind the one just answered.
//
// Sub-agents and the main thread can ask while a question is open. The agent
// shows the first and keeps the rest behind it, and no hook says when the next
// one comes up. So once the first is answered — its asker reports going on, or
// the key that answered it brings up another question — the wait is dated anew
// and told like any other: a chime, a banner, a phone alert with its own
// command. Until its question is seen on screen it's told to nobody, as an
// answered one can stay drawn for a while; one the screen can't be read for is
// told when Claude itself reminds of it, some 6 s after it came up.
use crate::remote::Asked;
use crate::rt::AppHandle;
use crate::status::{Asker, StatusEntry, StatusStore, STATUS_RUNNING, STATUS_WAITING};
use std::sync::Arc;
use tauri::Manager;

/// A report left `askers` waiting: the Waiting stays, for them.
pub fn reported(
    app: &AppHandle,
    store: &StatusStore,
    project: &str,
    report: &StatusEntry,
    askers: Vec<Asker>,
    prompt: bool,
) {
    let Some(last) = store.get(project, &report.key) else {
        return;
    };
    // A call that needed no answer finished beside the question (nextask.rs).
    let beside = report.value == STATUS_RUNNING && !prompt && askers.first() != last.askers.first();
    if beside && crate::nextask::still_open(app, &last) {
        return;
    }
    if reminds(&last, report) {
        return tell(app, &last);
    }
    wait_for(app, store, project, report, askers);
}

/// Claude's reminder of a dialog names nobody: it is about the one on screen.
fn reminds(last: &StatusEntry, report: &StatusEntry) -> bool {
    last.untold && report.value == STATUS_WAITING && report.askers.is_empty()
}

/// `key` now waits for `askers` alone: the others ask nothing any more.
pub fn left_with(
    app: &AppHandle,
    store: &StatusStore,
    project: &str,
    key: &str,
    askers: Vec<Asker>,
) {
    let nothing = StatusEntry {
        key: key.into(),
        ..Default::default()
    };
    wait_for(app, store, project, &nothing, askers);
}

fn wait_for(
    app: &AppHandle,
    store: &StatusStore,
    project: &str,
    report: &StatusEntry,
    askers: Vec<Asker>,
) {
    let mut next = None;
    store.amend(project, &report.key, |e| {
        e.held |= report.held;
        e.form |= report.form;
        if e.wait_for(askers) {
            next = Some(e.clone());
        }
    });
    if let Some(next) = next {
        look(app, next, true);
    }
}

/// The keys that went to `pane` answered its question at `since`: another is up now.
pub fn answered_since(app: &AppHandle, pane: &str, since: i64) {
    let Some(project) = project_of(app, pane) else {
        return;
    };
    let store = app.state::<Arc<StatusStore>>();
    for waiting in store.live_agent_entries_on(&project, pane) {
        if waiting.timestamp <= since && !waiting.form && !waiting.held {
            store.next_in_line(&project, &waiting, false);
        }
    }
}

/// What the screen says became of the question a key was meant for.
#[derive(Debug, PartialEq)]
enum Went {
    /// It's still up, or wasn't when the key went in.
    Nowhere,
    /// Another took its place.
    Next,
    /// It's gone, and nothing that can be read took its place.
    Gone,
    /// No screen is kept to tell by.
    Unseen,
}

fn went(kept: bool, before: Option<&Asked>, now: Option<&Asked>) -> Went {
    match (kept, before, now) {
        (false, ..) => Went::Unseen,
        (_, Some(before), Some(now)) if now.another(before) => Went::Next,
        (_, _, Some(_)) => Went::Nowhere,
        (_, _, None) => Went::Gone,
    }
}

/// Whether others wait behind the question `seen` waits for.
pub fn queued(store: &StatusStore, project: &str, seen: &StatusEntry) -> bool {
    store
        .get(project, &seen.key)
        .is_some_and(|now| now.same_question(seen) && now.askers.len() > 1)
}

/// The terminal settled after a key that can answer what `seen` waits for.
/// Whether the wait goes on, for that question or for the next. A key that
/// `stopped` the asker ended all it asked.
pub fn settled(
    app: &AppHandle,
    project: &str,
    seen: &StatusEntry,
    click: bool,
    stopped: bool,
) -> bool {
    let store = app.state::<Arc<StatusStore>>();
    let Some(waiting) = store
        .get(project, &seen.key)
        .filter(|now| now.same_question(seen))
    else {
        return false;
    };
    let kept = crate::remote::records_output(app);
    let went = went(
        kept,
        crate::nextask::last_asked(&seen.pane_id).as_ref(),
        crate::remote::asked_on_screen(app, &seen.pane_id).as_ref(),
    );
    if waiting.askers.len() < 2 {
        if went == Went::Next {
            tell(app, &waiting);
        }
        return went == Went::Next;
    }
    match went {
        Went::Nowhere => {}
        Went::Next => {
            let next = store
                .next_in_line(project, &waiting, stopped)
                .or_else(|| store.next_in_line(project, &waiting, false));
            if let Some(next) = next {
                tell(app, &next);
            }
        }
        // It may have picked an answer or landed anywhere.
        Went::Unseen if click => {
            store.next_in_line(project, &waiting, false);
            store.amend(project, &seen.key, |e| e.untold = false);
        }
        Went::Gone => return over(app, project, &waiting, stopped),
        Went::Unseen => return passed_on(app, project, &waiting, stopped, false),
    }
    true
}

/// The question `seen` waits for is over, and with it all its asker asked when
/// that was `stopped`: the next in line has its turn. Whether there is one.
pub fn over(app: &AppHandle, project: &str, seen: &StatusEntry, stopped: bool) -> bool {
    passed_on(app, project, seen, stopped, true)
}

fn passed_on(
    app: &AppHandle,
    project: &str,
    seen: &StatusEntry,
    stopped: bool,
    gone: bool,
) -> bool {
    let store = app.state::<Arc<StatusStore>>();
    let next = store.next_in_line(project, seen, stopped);
    let waits = next.is_some();
    if let Some(next) = next {
        look(app, next, gone);
    }
    waits
}

/// Tells of the question `waiting` is for once it's on screen, or at once where
/// no screen can be looked at. `gone` is whether the one before it is known to be
/// over.
fn look(app: &AppHandle, waiting: StatusEntry, gone: bool) {
    if !crate::remote::sees_screens(app) {
        return tell(app, &waiting);
    }
    let app = app.clone();
    std::thread::spawn(move || {
        for (n, pause) in crate::nextask::LOOKS.into_iter().enumerate() {
            std::thread::sleep(pause);
            let last = n + 1 == crate::nextask::LOOKS.len();
            let open = project_of(&app, &waiting.pane_id)
                .and_then(|project| app.state::<Arc<StatusStore>>().get(&project, &waiting.key))
                .is_some_and(|now| now.same_question(&waiting));
            if !open {
                return;
            }
            let anew = crate::nextask::asks_next(&app, &waiting.pane_id);
            if is_up(anew, gone && last, || {
                crate::remote::asks_on_screen(&app, &waiting.pane_id)
            }) {
                return tell(&app, &waiting);
            }
        }
    });
}

/// Two agents can ask the very same thing, and nothing on screen tells the second
/// from the first still drawn. Once the first had time to go (`left`), whatever is
/// asked is the second.
fn is_up(anew: bool, left: bool, asks: impl FnOnce() -> bool) -> bool {
    anew || (left && asks())
}

/// Tells of the question `waiting` is for as a wait of its own, once.
fn tell(app: &AppHandle, waiting: &StatusEntry) {
    let store = app.state::<Arc<StatusStore>>();
    let Some(project) = project_of(app, &waiting.pane_id) else {
        return;
    };
    if let Some(now) = store.ask_anew(&project, waiting) {
        if !store.is_closing(&now.pane_id) {
            crate::socketsrv::tell(app, &project, &now);
        }
    }
}

fn project_of(app: &AppHandle, pane: &str) -> Option<String> {
    crate::pty::project_of(&app.state::<crate::pty::PtyState>(), pane)
}

#[cfg(test)]
#[path = "nextinline_tests.rs"]
mod tests;
