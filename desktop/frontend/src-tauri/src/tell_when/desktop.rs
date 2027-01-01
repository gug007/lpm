//! "Tell me when it finishes" in a tab's menu: this computer, or a paired one
//! showing a terminal here, asks as a phone does, and is told with one banner
//! whatever its alert settings, since someone there asked for this one. A tab
//! closed or a command stopped with Ctrl-C by whoever asked is no news.
use super::{ask_command, cancel, put, take, waits_by, End, Ended, News, Wait, CLOSING_FOR};
use crate::bannerclick::Place;
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::sync::Mutex;
use std::time::Instant;

/// Who asks, where a phone gives its id: this computer's own windows.
const HERE: &str = "here";
const PAIRED: &str = "paired:";

pub(crate) const SET_CMD: &str = "set_tell_when";
pub(crate) const WAITING_CMD: &str = "tell_when_waiting";
pub(crate) const DONE_FRAME: &str = "tellWhenDone";

fn paired(device_id: &str) -> String {
    format!("{PAIRED}{device_id}")
}

pub(super) fn is_desktop(asker: &str) -> bool {
    asker == HERE || asker.starts_with(PAIRED)
}

fn set(
    app: &AppHandle,
    asker: &str,
    project: &str,
    terminal: &str,
    on: bool,
) -> Result<(), String> {
    if !on {
        cancel(asker, terminal, "");
        return Ok(());
    }
    let run = crate::termrun::running(terminal).ok_or("That command is already over.")?;
    match ask_command(app, asker, project, terminal, &run.run)? {
        Some(news) => Err(news.body),
        None => Ok(()),
    }
}

/// Tell this computer once when the command running in the terminal ends, or
/// take that back.
#[tauri::command]
pub fn set_tell_when(
    app: AppHandle,
    project_name: String,
    terminal_id: String,
    on: bool,
) -> Result<(), String> {
    set(&app, HERE, &project_name, &terminal_id, on)
}

#[tauri::command]
pub fn tell_when_waiting(terminal_id: String) -> bool {
    waits_by(HERE, &terminal_id)
}

pub(crate) fn is_cmd(cmd: &str) -> bool {
    matches!(cmd, SET_CMD | WAITING_CMD)
}

/// The same two, asked from the paired computer `device_id`.
pub(crate) fn serve(
    app: &AppHandle,
    device_id: &str,
    cmd: &str,
    args: &Value,
) -> Result<Value, String> {
    let field = |k: &str| args.get(k).and_then(Value::as_str).unwrap_or_default();
    let (asker, terminal) = (paired(device_id), field("terminalId"));
    if cmd == WAITING_CMD {
        return Ok(json!(waits_by(&asker, terminal)));
    }
    let on = args.get("on").and_then(Value::as_bool) == Some(true);
    set(app, &asker, field("projectName"), terminal, on).map(|()| Value::Null)
}

static INTERRUPTS: Mutex<Vec<(String, String, Instant)>> = Mutex::new(Vec::new());

/// Something was typed into the terminal here.
pub(crate) fn typed_here(terminal: &str, data: &str) {
    typed(HERE, terminal, data);
}

pub(crate) fn typed_from(device_id: &str, terminal: &str, data: &str) {
    if is_ctrl_c(data) {
        typed(&paired(device_id), terminal, data);
    }
}

fn typed(asker: &str, terminal: &str, data: &str) {
    if !is_ctrl_c(data) || !waits_by(asker, terminal) {
        return;
    }
    let mut interrupts = INTERRUPTS.lock().unwrap();
    interrupts.retain(|(_, _, at)| at.elapsed() < CLOSING_FOR);
    interrupts.push((asker.to_string(), terminal.to_string(), Instant::now()));
}

/// As a terminal sends it, or as one whose program asked for whole keys does.
fn is_ctrl_c(data: &str) -> bool {
    data.contains('\u{3}') || data.contains("\u{1b}[99;5u")
}

/// Whether `asker` ended the command itself, in lpm.
pub(super) fn ended_it(asker: &str, terminal: &str, ended: &Ended) -> bool {
    is_desktop(asker)
        && (ended.how == End::TabClosed
            || INTERRUPTS
                .lock()
                .unwrap()
                .iter()
                .any(|(by, id, at)| by == asker && id == terminal && at.elapsed() < CLOSING_FOR))
}

/// Whoever quits lpm here knows what that cuts off.
pub(super) fn quits(wait: &Wait) -> bool {
    wait.device == HERE
}

/// Gives the wait back when it is a phone's to tell.
pub(super) fn tell(app: &AppHandle, wait: Wait) -> Option<Wait> {
    if !is_desktop(&wait.device) {
        return Some(wait);
    }
    if let Some(wait) = told(app, wait) {
        put(wait);
    }
    None
}

/// Gives back what can't be told now: the paired computer isn't connected.
pub(super) fn told(app: &AppHandle, wait: Wait) -> Option<Wait> {
    let news = wait.news.clone()?;
    let Some(device_id) = wait.device.strip_prefix(PAIRED) else {
        banner(app, &news, &wait.project, &wait.terminal, false);
        return None;
    };
    let frame = json!({
        "t": DONE_FRAME,
        "project": wait.project,
        "terminal": wait.terminal,
        "title": news.title,
        "body": news.body,
        "ts": news.ts,
        "tab": news.tab,
    });
    let sent = crate::peer::send_to_device(app, device_id, &frame.to_string());
    (!sent).then_some(wait)
}

/// What the kept terminals and this computer's own waits came to while lpm was away.
pub(super) fn tell_missed_here(app: &AppHandle) {
    for wait in take(|w| !w.asks() && w.device == HERE) {
        tell(app, wait);
    }
}

/// A paired computer is connected again: what it couldn't be told before.
pub(crate) fn back(app: &AppHandle, device_id: &str) {
    let asker = paired(device_id);
    for wait in take(|w| !w.asks() && w.device == asker) {
        tell(app, wait);
    }
}

/// News from the paired computer `slug`, called `alias` here, about a command
/// this one asked about.
pub(crate) fn from_peer(app: &AppHandle, slug: &str, alias: &str, frame: &Value) {
    let Ok(news) = serde_json::from_value::<News>(frame.clone()) else {
        return;
    };
    let here = |k: &str| {
        let name = frame.get(k).and_then(Value::as_str).unwrap_or_default();
        crate::projectnotify::peer_name(slug, name)
    };
    let title = match alias {
        "" => news.title.clone(),
        alias => format!("{} on {alias}", news.title),
    };
    banner(
        app,
        &News { title, ..news },
        &here("project"),
        &here("terminal"),
        true,
    );
}

fn banner(app: &AppHandle, news: &News, project: &str, terminal: &str, elsewhere: bool) {
    let tab = if news.tab { terminal } else { "" };
    let place = Place::tab(project, tab, elsewhere);
    crate::statusnotify::notify_asked(app, &news.title, &news.body, place);
}

#[cfg(test)]
#[path = "desktop_tests.rs"]
mod tests;
