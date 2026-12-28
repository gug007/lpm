//! An agent's terminal screen as the Mac's copy of its output draws it, for the
//! steps the Mac drives there for a phone (rewind.rs, agent_status.rs).
use super::RemoteHub;
use crate::agent_box::{BoxAgent, LEAVE_VIEW};
use crate::agent_dialog;
use crate::rt::AppHandle;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::Manager;

pub(super) const POLL: Duration = Duration::from_millis(60);

pub(super) fn on_screen(hub: &RemoteHub, terminal: &str) -> Vec<String> {
    hub.on_screen(terminal, crate::termgrid::Grid::drawn_rows)
        .unwrap_or_default()
}

/// What's typed in Claude's input box, None when it's empty: the suggestion
/// Claude shows faint in an empty box doesn't count.
pub(super) fn input_on_screen(hub: &RemoteHub, terminal: &str) -> Option<String> {
    let rows = hub.on_screen(terminal, crate::termgrid::Grid::screen_rows)?;
    crate::agent_rewind::input(&rows)
}

/// Everything Claude's input box holds, whatever it takes the text as; "" without one.
pub(super) fn box_text(hub: &RemoteHub, terminal: &str) -> String {
    hub.on_screen(terminal, crate::termgrid::Grid::screen_rows)
        .map(|rows| typed(&rows))
        .unwrap_or_default()
}

pub(super) fn typed(rows: &[String]) -> String {
    match crate::agent_rewind::shows_input(rows) {
        true => crate::agent_rewind::input_text(rows),
        false => String::new(),
    }
}

/// `text` without the spaces and line breaks another width draws it with.
pub(super) fn unwrapped(text: &str) -> String {
    text.split_whitespace().collect()
}

/// How long an agent may take to draw its box cleared.
const CLEAR_CEILING: Duration = Duration::from_millis(1000);

/// Leaves the agent's message box empty and taking messages, whatever its terminal
/// was left in, so a message goes out alone and to the agent.
pub(super) fn clear_box(
    hub: &RemoteHub,
    terminal: &str,
    agent: BoxAgent,
    press: impl Fn(&str) -> Result<(), String>,
) -> Result<(), String> {
    // An agent that has quit leaves its box on the screen, above the shell's prompt.
    if !hub.focus_reports(terminal) {
        return Ok(());
    }
    let typed = || {
        hub.on_screen(terminal, crate::termgrid::Grid::screen_rows)
            .unwrap_or_default()
    };
    let drawn = || on_screen(hub, terminal);
    let in_the_way = || agent.in_the_way(&typed(), &drawn());
    let mut tried = Vec::new();
    while let Some(key) = in_the_way().filter(|key| !tried.contains(key)) {
        tried.push(key);
        press(key)?;
        until(CLEAR_CEILING, || {
            let covered = key == LEAVE_VIEW && agent.row(&typed(), &drawn()).is_none();
            (in_the_way() != Some(key) && !covered).then_some(())
        });
    }
    Ok(())
}

/// How long Claude may take to show its question free to answer.
const PUT_AWAY_CEILING: Duration = Duration::from_millis(3000);
/// Claude draws the question before it listens for the answer: a key right after
/// the redraw is lost.
const LISTENS: Duration = Duration::from_millis(300);
static PUTTING_AWAY: Mutex<()> = Mutex::new(());

/// Puts away the text in Claude's message box that keeps what it asks from taking
/// an answer (agent_dialog_draft.rs). One at a time: the same key again would bring
/// the text back. It stays where it is when Claude asks something other than the
/// dialog being answered (`shown`, its id, where the answer names one).
pub(super) fn put_draft_away(
    hub: &RemoteHub,
    terminal: &str,
    shown: &str,
    press: impl Fn(&str) -> Result<(), String>,
) -> Result<(), String> {
    let _one = PUTTING_AWAY.lock().unwrap_or_else(|held| held.into_inner());
    let in_the_way = || agent_dialog::above_draft(&on_screen(hub, terminal)).is_some();
    if !in_the_way() {
        return Ok(());
    }
    let asked = || super::dialog::on_screen(hub, terminal);
    // One cut off by a short screen reads as another until it's drawn whole.
    let another = |now: agent_dialog::AgentDialog| {
        now.folded == 0 && now.unlisted == 0 && !agent_dialog::still_answers(&now, shown, None)
    };
    if !shown.is_empty() && asked().is_some_and(another) {
        return Err("The question changed. Check it again before answering.".into());
    }
    press(agent_dialog::PUT_AWAY)?;
    // Claude clears the question before it draws it again.
    until(PUT_AWAY_CEILING, || {
        (!in_the_way() && asked().is_some()).then_some(())
    })
    .ok_or("There is unsent text in the terminal. Open the tab to answer.")?;
    std::thread::sleep(LISTENS);
    Ok(())
}

/// Whether a panel the agent has open would take a message as keys.
pub(super) fn behind_panel(hub: &RemoteHub, terminal: &str, agent: BoxAgent) -> bool {
    hub.focus_reports(terminal) && agent.behind_panel(&on_screen(hub, terminal))
}

pub(super) fn cols(app: &AppHandle, terminal: &str) -> usize {
    dims(app, terminal).map_or(0, |(cols, _)| cols as usize)
}

fn dims(app: &AppHandle, terminal: &str) -> Option<(u16, u16)> {
    crate::pty::remote_dims(&app.state::<crate::pty::PtyState>(), terminal)
}

/// `read`'s first answer, or None once `within` has gone by.
pub(super) fn until<T>(within: Duration, read: impl Fn() -> Option<T>) -> Option<T> {
    let start = Instant::now();
    loop {
        if let Some(found) = read() {
            return Some(found);
        }
        if start.elapsed() > within {
            return None;
        }
        std::thread::sleep(POLL);
    }
}

pub(super) fn is_claude(hub: &RemoteHub, terminal: &str) -> bool {
    hub.inner
        .agent_sessions
        .lock()
        .unwrap()
        .get(terminal)
        .is_some_and(|s| s.provider == "claude")
}

pub(super) fn gone() -> String {
    "The terminal is closed.".into()
}
