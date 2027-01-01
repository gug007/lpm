//! "Tell Me When It Finishes", asked from a phone, or from a tab's menu on a
//! computer (tell_when/desktop.rs), about the command running in a terminal
//! (termrun.rs) or an action running in the background. It tells whoever asked
//! once, with how it went when that is known and how long it took, and is
//! then over. Whoever ends the command first says so: it finished, its tab was
//! closed, or lpm itself went away.
//!
//! The waits are kept in a file, as a command in a terminal the host keeps
//! (termkeep.rs) goes on while lpm restarts, and so that one lpm ended under can
//! still be told about.
use crate::actions::BgRunSnapshot;
use crate::config;
use crate::rt::AppHandle;
use crate::termrun::{End, Ended, Run};
use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::path::PathBuf;
use std::sync::{LazyLock, Mutex};
use std::time::{Duration, Instant};

pub(crate) mod desktop;

const CANCELLED: &str = "cancelled";
const MAX_LABEL: usize = 80;
const MAX_WHY: usize = 120;
const MISSED_FOR_MS: i64 = 7 * 24 * 60 * 60 * 1000;

#[derive(Serialize, Deserialize, Clone, Debug, Default, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Wait {
    /// The phone or computer that asked, the only one told.
    pub device: String,
    pub project: String,
    /// The terminal whose command it waits on, and which command (`Run::run`).
    #[serde(skip_serializing_if = "String::is_empty")]
    pub terminal: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub run: String,
    /// The background action it waits on instead.
    #[serde(skip_serializing_if = "String::is_empty")]
    pub run_id: String,
    /// What to call it: "npm test", or the action's button.
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub since: Option<i64>,
    /// How it ended, for a phone that could be told no other way than when it's back.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub news: Option<News>,
}

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct News {
    pub title: String,
    pub body: String,
    pub ts: i64,
    /// Its tab is still there to open.
    pub tab: bool,
}

impl Wait {
    fn same(&self, other: &Wait) -> bool {
        self.device == other.device
            && self.terminal == other.terminal
            && self.run_id == other.run_id
    }

    fn asks(&self) -> bool {
        self.news.is_none()
    }

    pub fn key(&self) -> String {
        format!("tellWhen:{}{}", self.terminal, self.run_id)
    }

    fn news(&self, outcome: &Outcome, took_ms: Option<i64>) -> News {
        News {
            title: config::project_display_name(&self.project),
            body: words(&self.name, outcome, took_ms),
            ts: crate::status::now_millis(),
            tab: !self.terminal.is_empty()
                && !matches!(
                    outcome,
                    Outcome::TabClosed | Outcome::WithShell | Outcome::LpmClosed
                ),
        }
    }
}

#[derive(Debug, PartialEq)]
pub enum Outcome {
    Succeeded,
    /// With what is known about why: "exit code 1".
    Failed(String),
    Stopped,
    /// Over, and nothing says how it went.
    Finished,
    TabClosed,
    WithShell,
    LpmClosed,
}

impl From<End> for Outcome {
    fn from(end: End) -> Self {
        match end {
            End::Code(0) => Self::Succeeded,
            // Ctrl-C, and a plain kill.
            End::Code(130 | 143) => Self::Stopped,
            End::Code(code) => Self::Failed(format!("exit code {code}")),
            End::Unknown => Self::Finished,
            End::TabClosed => Self::TabClosed,
            End::WithShell => Self::WithShell,
        }
    }
}

fn action_outcome(run: &BgRunSnapshot) -> Outcome {
    if run.success {
        return Outcome::Succeeded;
    }
    if run.error == CANCELLED {
        return Outcome::Stopped;
    }
    // "exit status 1: <the end of its output>", or why it never started.
    let first = run.error.lines().next().unwrap_or_default().trim();
    let code = first
        .strip_prefix("exit status ")
        .and_then(|rest| rest.split(':').next()?.trim().parse::<i32>().ok());
    Outcome::Failed(match code {
        Some(code) => format!("exit code {code}"),
        None => first.trim_end_matches('.').chars().take(MAX_WHY).collect(),
    })
}

fn words(name: &str, outcome: &Outcome, took_ms: Option<i64>) -> String {
    let took = took_ms
        .and_then(|ms| u64::try_from(ms).ok())
        .and_then(crate::statusbanner::took);
    let after = took.map(|t| format!(" after {t}")).unwrap_or_default();
    match outcome {
        Outcome::Succeeded => format!("{name} succeeded{after}."),
        Outcome::Failed(why) if why.is_empty() => format!("{name} failed{after}."),
        Outcome::Failed(why) => format!("{name} failed{after}: {why}."),
        Outcome::Stopped => format!("{name} was stopped{after}."),
        Outcome::Finished => format!("{name} finished{after}."),
        Outcome::TabClosed => format!("{name} was stopped{after}: its tab was closed."),
        Outcome::WithShell => format!("{name} ended with its terminal{after}."),
        Outcome::LpmClosed => format!("lpm closed before {name} finished."),
    }
}

static WAITS: LazyLock<Mutex<Vec<Wait>>> =
    LazyLock::new(|| Mutex::new(if cfg!(test) { Vec::new() } else { load() }));

/// A dev build and the app each run their own terminals.
fn store_path() -> PathBuf {
    config::lpm_dir().join(if cfg!(debug_assertions) {
        "tell-when-dev.json"
    } else {
        "tell-when.json"
    })
}

fn load() -> Vec<Wait> {
    std::fs::read(store_path())
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

fn save(waits: &[Wait]) {
    if cfg!(test) {
        return;
    }
    let path = store_path();
    if waits.is_empty() {
        let _ = std::fs::remove_file(path);
        return;
    }
    if let Ok(bytes) = serde_json::to_vec_pretty(waits) {
        let _ = std::fs::create_dir_all(config::lpm_dir());
        let _ = crate::fsatomic::write(&path, &bytes, crate::fsatomic::Mode::Exact(0o600));
    }
}

/// Change the list and save it. Terminals ask it about every chunk they print
/// (`waits_on`), so it isn't held through the write; `SAVING` keeps those in order.
fn change<T>(change: impl FnOnce(&mut Vec<Wait>) -> T) -> T {
    static SAVING: Mutex<()> = Mutex::new(());
    let _saving = SAVING.lock().unwrap();
    let (changed, now) = {
        let mut waits = WAITS.lock().unwrap();
        (change(&mut waits), waits.clone())
    };
    save(&now);
    changed
}

/// Take the waits `over` picks off the list.
fn take(over: impl Fn(&Wait) -> bool) -> Vec<Wait> {
    if !WAITS.lock().unwrap().iter().any(&over) {
        return Vec::new();
    }
    change(|waits| {
        let (taken, left) = std::mem::take(waits).into_iter().partition(|w| over(w));
        *waits = left;
        taken
    })
}

fn put(wait: Wait) {
    change(|waits| {
        waits.retain(|w| !(w.same(&wait) && w.asks() == wait.asks()));
        waits.push(wait);
    });
}

/// Keeps news that reached no phone for when its phone is back.
pub fn keep(wait: Wait) {
    put(wait);
}

/// What `device` still waits on.
pub fn list(device: &str) -> Vec<Wait> {
    let waits = WAITS.lock().unwrap();
    waits
        .iter()
        .filter(|w| w.device == device && w.asks())
        .cloned()
        .collect()
}

fn waits_by(device: &str, terminal: &str) -> bool {
    let waits = WAITS.lock().unwrap();
    waits
        .iter()
        .any(|w| w.device == device && w.terminal == terminal && w.asks())
}

pub fn waits_on(terminal: &str) -> bool {
    let waits = WAITS.lock().unwrap();
    waits.iter().any(|w| w.terminal == terminal && w.asks())
}

/// Tell `device` when the command `run` in `terminal` is over. It may be by the
/// time the tap arrives: then nothing waits, and this says how it went.
pub fn ask_command(
    app: &AppHandle,
    device: &str,
    project: &str,
    terminal: &str,
    run: &str,
) -> Result<Option<News>, String> {
    let running = crate::termrun::running(terminal).filter(|r| r.run == run);
    let ended = crate::termrun::ended(terminal, run);
    let Some(found) = running.or_else(|| ended.map(|e| e.run)) else {
        return Err("That command is already over.".into());
    };
    let wait = Wait {
        device: device.to_string(),
        project: project.to_string(),
        terminal: terminal.to_string(),
        run: run.to_string(),
        name: command_label(app, terminal, &found),
        since: found.since,
        ..Default::default()
    };
    put(wait.clone());
    // Ended before the wait was on the list, where its end would have found it.
    let over = crate::termrun::ended(terminal, run);
    Ok(over.and_then(|ended| {
        let wait = take(|w| w.same(&wait) && w.asks()).pop()?;
        Some(wait.news(&ended.how.into(), took(&ended)))
    }))
}

fn command_label(app: &AppHandle, terminal: &str, run: &Run) -> String {
    if !run.name.is_empty() {
        return run.name.clone();
    }
    match crate::remote::terminal_label(app, terminal) {
        Some(tab) => format!("The command in {tab}"),
        None => "The command".into(),
    }
}

fn took(ended: &Ended) -> Option<i64> {
    ended.run.since.map(|since| ended.at - since)
}

/// The same for the background action `run_id`, called `label` on the phone.
pub fn ask_action(device: &str, run_id: &str, label: &str) -> Result<Option<News>, String> {
    let gone = "That action is already over.";
    let run = crate::actions::background_run_output(run_id).ok_or(gone)?;
    let label = label.trim();
    let name = if label.is_empty() { &run.label } else { label };
    let wait = Wait {
        device: device.to_string(),
        project: run.project,
        run_id: run_id.to_string(),
        name: name.chars().take(MAX_LABEL).collect(),
        since: Some(run.started_at * 1000),
        ..Default::default()
    };
    put(wait.clone());
    let run = crate::actions::background_run_output(run_id).ok_or(gone)?;
    if run.running {
        return Ok(None);
    }
    let wait = take(|w| w.same(&wait) && w.asks()).pop();
    Ok(wait.map(|w| w.news(&action_outcome(&run), action_took(&w))))
}

fn action_took(wait: &Wait) -> Option<i64> {
    wait.since.map(|since| crate::status::now_millis() - since)
}

pub fn cancel(device: &str, terminal: &str, run_id: &str) -> bool {
    !take(|w| w.device == device && w.terminal == terminal && w.run_id == run_id && w.asks())
        .is_empty()
}

/// What ran in the terminal isn't a command after all.
pub fn forget(app: &AppHandle, terminal: &str) {
    for wait in take(|w| w.terminal == terminal && w.asks()) {
        crate::remote::tell_when::list_changed(app, &wait.device);
    }
}

/// What a phone closes: one tab, or tabs all over a project.
pub enum Closing {
    Tab(String),
    Project(String),
}

/// How long a close may take to end what runs there: the window offers an Undo first.
const CLOSING_FOR: Duration = Duration::from_secs(15);

static CLOSINGS: Mutex<Vec<(String, Closing, Instant)>> = Mutex::new(Vec::new());

/// `device` is closing tabs: what that cuts off is no news to it.
pub fn closes(device: &str, closing: Closing) {
    let mut closings = CLOSINGS.lock().unwrap();
    closings.retain(|(_, _, at)| at.elapsed() < CLOSING_FOR);
    closings.push((device.to_string(), closing, Instant::now()));
}

fn closed_by(device: &str, project: &str, terminal: &str) -> bool {
    CLOSINGS.lock().unwrap().iter().any(|(by, closing, at)| {
        by == device
            && at.elapsed() < CLOSING_FOR
            && match closing {
                Closing::Tab(id) => id == terminal,
                Closing::Project(name) => name == project,
            }
    })
}

pub fn command_ended(app: &AppHandle, project: &str, terminal: &str, ended: &Ended) {
    for mut wait in take(|w| w.terminal == terminal && w.asks()) {
        if desktop::ended_it(&wait.device, terminal, ended) {
            continue;
        }
        if ended.how == End::TabClosed && closed_by(&wait.device, project, terminal) {
            crate::remote::tell_when::list_changed(app, &wait.device);
            continue;
        }
        // The tab may have moved to another project since.
        wait.project = project.to_string();
        let news = wait.news(&ended.how.into(), took(ended));
        deliver(app, wait, news);
    }
}

pub fn action_ended(app: &AppHandle, run_id: &str) {
    let waits = take(|w| w.run_id == run_id && w.asks());
    if waits.is_empty() {
        return;
    }
    let Some(run) = crate::actions::background_run_output(run_id) else {
        return;
    };
    for wait in waits {
        let news = wait.news(&action_outcome(&run), action_took(&wait));
        deliver(app, wait, news);
    }
}

fn deliver(app: &AppHandle, mut wait: Wait, news: News) {
    wait.news = Some(news);
    tell(app, wait);
}

fn tell(app: &AppHandle, wait: Wait) {
    if let Some(wait) = desktop::tell(app, wait) {
        crate::remote::tell_when::tell(app, wait);
    }
}

/// News `device` couldn't be told when it happened.
pub fn take_missed(device: &str) -> Vec<Wait> {
    take(|w| w.device == device && !w.asks())
}

pub fn has_missed() -> bool {
    WAITS.lock().unwrap().iter().any(|w| !w.asks())
}

/// Tell every phone what it couldn't be told before; what still can't be waits
/// for the phone to connect, for a week.
pub fn tell_missed(app: &AppHandle) {
    let oldest = crate::status::now_millis() - MISSED_FOR_MS;
    for wait in take(|w| !w.asks()) {
        let fresh = wait.news.as_ref().is_some_and(|news| news.ts > oldest);
        if fresh {
            tell(app, wait);
        }
    }
}

/// lpm is closing: what it waits on is cut off, except a command in a terminal
/// the host keeps.
pub fn closing(app: &AppHandle, keeps_terminals: bool) {
    let state = tauri::Manager::state::<crate::pty::PtyState>(app);
    let cut =
        take(|w| w.asks() && !(keeps_terminals && crate::pty::is_hosted(&state, &w.terminal)));
    if cut.is_empty() {
        return;
    }
    let told: Vec<Wait> = cut
        .into_iter()
        .filter(|wait| !desktop::quits(wait))
        .map(|mut wait| {
            wait.news = Some(wait.news(&Outcome::LpmClosed, None));
            wait
        })
        .collect();
    let (computers, phones): (Vec<Wait>, _) = told
        .into_iter()
        .partition(|wait| desktop::is_desktop(&wait.device));
    let missed = computers
        .into_iter()
        .filter_map(|wait| desktop::told(app, wait));
    missed.for_each(put);
    for wait in crate::remote::tell_when::tell_now(app, phones) {
        put(wait);
    }
}

/// lpm is back, with the terminals the host kept: carry on with the commands
/// still running there, and tell about those that ended in the meantime.
pub fn restore(app: &AppHandle, kept: &HashSet<String>) {
    for wait in take(Wait::asks) {
        if wait.terminal.is_empty() || !kept.contains(&wait.terminal) {
            let news = wait.news(&Outcome::LpmClosed, None);
            put(Wait {
                news: Some(news),
                ..wait
            });
            continue;
        }
        // On the list before it's looked at, or its end could be missed.
        put(wait.clone());
        let resumed = crate::termrun::resume(app, &wait.terminal, &wait.run, wait.since);
        let Some(end) = resumed else {
            continue;
        };
        let Some(wait) = take(|w| w.same(&wait) && w.asks()).pop() else {
            continue;
        };
        let mut news = wait.news(&end.into(), None);
        news.body = format!("{} It ended while lpm was closed.", news.body);
        put(Wait {
            news: Some(news),
            ..wait
        });
    }
    desktop::tell_missed_here(app);
    crate::remote::tell_when::tell_missed_soon(app);
}

#[cfg(test)]
#[path = "tell_when_tests.rs"]
mod tests;
