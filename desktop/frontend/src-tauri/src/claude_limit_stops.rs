//! The limit a Claude tab stopped at, kept while the tab shows it: the account
//! that ran out, why, and the account the conversation could carry on with. The
//! tab offers that move and makes it only on the user's click; nothing here
//! moves anything. Phones and paired Macs get the same stop with each terminal
//! they list.
use crate::agent_limits::now_secs;
use crate::claude_dirs::{MAIN_LOGIN, MAIN_LOGIN_NAME};
use crate::claude_limit_hits::Stop;
use crate::claude_pool_pick::{live, Member, Pick, PickKind, Skip, Win};
use crate::rt::AppHandle;
use serde::Serialize;
use std::collections::{BTreeSet, HashMap};
use std::sync::{Mutex, MutexGuard, OnceLock};
use tauri::{Emitter, Manager};

static APP: OnceLock<AppHandle> = OnceLock::new();
static STOPS: Mutex<Vec<TabStop>> = Mutex::new(Vec::new());
/// The projects waiting to be listed again.
static DUE: Mutex<BTreeSet<String>> = Mutex::new(BTreeSet::new());
static LISTING: Mutex<()> = Mutex::new(());

#[derive(Clone, Debug)]
struct TabStop {
    project: String,
    terminal: String,
    session: String,
    account: String,
    stop: Stop,
}

impl TabStop {
    /// Whether one limit stopped both: the same window of the same account.
    fn same_limit(&self, other: &TabStop) -> bool {
        match (&self.stop, &other.stop) {
            (Stop::Limit { window: a, .. }, Stop::Limit { window: b, .. }) => {
                a == b && self.account == other.account
            }
            _ => false,
        }
    }
}

pub fn init(app: &AppHandle) {
    let _ = APP.set(app.clone());
}

pub(crate) fn app() -> Option<&'static AppHandle> {
    APP.get()
}

/// Phones, paired Macs and the tab itself list terminals again on this. Off the
/// caller's thread: the listing runs in the event's listeners, and the callers
/// answer an agent's hook or move a tab. One limit stops many tabs at once, so
/// what comes in during a listing waits for the next one together.
fn changed(projects: BTreeSet<String>) {
    let Some(app) = APP.get().cloned() else {
        return;
    };
    let mut due = lock(&DUE);
    let asked = !due.is_empty();
    due.extend(projects);
    if asked || due.is_empty() {
        return;
    }
    std::thread::spawn(move || {
        let _one = lock(&LISTING);
        let projects = std::mem::take(&mut *lock(&DUE));
        for project in projects {
            let _ = app.emit(crate::remote::TERMINALS_CHANGED_EVENT, project);
        }
    });
}

fn lock<T>(shared: &'static Mutex<T>) -> MutexGuard<'static, T> {
    shared.lock().unwrap_or_else(|e| e.into_inner())
}

/// The projects that list a stop alike `stop`, its own included: each says how
/// many tabs the limit stopped.
fn sharing(stop: &TabStop, stops: &[TabStop]) -> BTreeSet<String> {
    let alike = stops.iter().filter(|s| s.same_limit(stop));
    std::iter::once(stop)
        .chain(alike)
        .map(|s| s.project.clone())
        .collect()
}

fn changed_by(stop: &TabStop) {
    let projects = sharing(stop, &stops());
    changed(projects);
}

fn stops() -> MutexGuard<'static, Vec<TabStop>> {
    lock(&STOPS)
}

pub(crate) fn add(project: &str, terminal: &str, session: &str, account: &str, stop: Stop) {
    if terminal.is_empty() {
        return;
    }
    let added = TabStop {
        project: project.to_string(),
        terminal: terminal.to_string(),
        session: session.to_string(),
        account: account.to_string(),
        stop,
    };
    {
        let mut stops = stops();
        stops.retain(|s| s.terminal != terminal && s.session != session);
        stops.push(added.clone());
    }
    changed_by(&added);
}

fn remove(matches: impl Fn(&TabStop) -> bool) -> Option<TabStop> {
    let mut stops = stops();
    let at = stops.iter().position(matches)?;
    Some(stops.remove(at))
}

/// A new turn started in the session `key` names, so its tab moved on.
pub fn on_running(key: &str) {
    let Some(sid) = key.strip_prefix(crate::agentkind::AgentKind::Claude.key_prefix()) else {
        return;
    };
    if let Some(gone) = remove(|s| s.session == sid) {
        changed_by(&gone);
    }
}

/// What a stop in `project` lists beside itself changed.
pub(crate) fn relist(project: &str) {
    let projects = {
        let stops = stops();
        let here = stops.iter().filter(|s| s.project == project);
        here.flat_map(|s| sharing(s, &stops)).collect()
    };
    changed(projects);
}

/// Retire the stop `terminal` showed: its tab moved to another account, or the
/// user put the bar away.
pub(crate) fn take(terminal: &str) {
    if let Some(gone) = remove(|s| s.terminal == terminal) {
        changed_by(&gone);
    }
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq)]
#[serde(rename_all = "lowercase")]
pub enum Kind {
    Limit,
    Hold,
    Model,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Offer {
    pub account: String,
    pub label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub five_hour: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub weekly: Option<f64>,
    /// Every account with room is close to a limit; this one has the most.
    pub near: bool,
}

/// With no account to move to: the one that resets first.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct FirstFree {
    pub account: String,
    pub label: String,
    pub resets_at: i64,
}

#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StopView {
    pub kind: Kind,
    pub account: String,
    pub account_label: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub window: Option<Win>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub model: Option<String>,
    /// Unix seconds; 0 when Claude Code gave none.
    pub resets_at: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub offer: Option<Offer>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub first_free: Option<FirstFree>,
    /// The agent whose plan ran out, for a run on Codex, Gemini or OpenCode;
    /// None for a Claude account.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub agent: Option<String>,
}

/// What `terminal`'s tab shows about the limit it stopped at, while that still
/// holds: the terminal runs, switching is on, the limit hasn't reset and a hold
/// hasn't been lifted. A stop that no longer holds is forgotten.
pub fn view(terminal: &str) -> Option<StopView> {
    let stop = stops().iter().find(|s| s.terminal == terminal).cloned()?;
    let shown = is_open(terminal).then(|| view_of(&stop)).flatten();
    if shown.is_none() {
        remove(|s| s.terminal == terminal);
    }
    shown
}

fn is_open(terminal: &str) -> bool {
    APP.get().is_some_and(|app| {
        crate::pty::session_exists(&app.state::<crate::pty::PtyState>(), terminal)
    })
}

/// The other tabs the limit that stopped `terminal` stopped too, in any project,
/// while its reset is known and each still holds: its project and its terminal.
pub(crate) fn alike(terminal: &str) -> Vec<(String, String)> {
    let now = now_secs();
    let mut found: Vec<TabStop> = {
        let stops = stops();
        let Some(own) = stops.iter().find(|s| s.terminal == terminal) else {
            return Vec::new();
        };
        let others = stops.iter().filter(|s| s.terminal != terminal);
        let alike = others.filter(|s| s.same_limit(own) && s.stop.resets_after(now));
        alike.cloned().collect()
    };
    found.retain(|s| is_open(&s.terminal));
    found.into_iter().map(|s| (s.project, s.terminal)).collect()
}

fn view_of(stop: &TabStop) -> Option<StopView> {
    let file = crate::claude_pool_store::load();
    if !crate::claude_pool::active(&file) {
        return None;
    }
    let now = now_secs();
    let names = crate::remote_claude::labels_with(&file.main_label);
    let label = |id: &str| label(id, &names);
    let base = |kind| StopView {
        kind,
        account: stop.account.clone(),
        account_label: label(&stop.account),
        window: None,
        model: None,
        resets_at: 0,
        offer: None,
        first_free: None,
        agent: None,
    };
    match &stop.stop {
        Stop::Hold => file.held.is_some().then(|| base(Kind::Hold)),
        Stop::Model { name, until } => (!passed(*until, now)).then(|| StopView {
            model: Some(name.clone()),
            resets_at: *until,
            ..base(Kind::Model)
        }),
        Stop::Limit { window, until } => {
            if passed(*until, now) {
                return None;
            }
            let picked = crate::claude_pool::pick_without(&stop.project, &stop.account, &file);
            let (offer, first_free) = offer_from(picked, now, label);
            Some(StopView {
                window: Some(*window),
                resets_at: *until,
                offer,
                first_free,
                ..base(Kind::Limit)
            })
        }
    }
}

fn passed(until: i64, now: i64) -> bool {
    until > 0 && until <= now
}

/// The name lpm shows for an account, as the desktop's account menus do.
pub(crate) fn label(id: &str, names: &HashMap<String, String>) -> String {
    let named = names.get(id).filter(|l| !l.is_empty()).cloned();
    if id == MAIN_LOGIN {
        return named.unwrap_or_else(|| MAIN_LOGIN_NAME.into());
    }
    named
        .or_else(|| {
            let email = crate::claude_pool_members::ident_of(id).email;
            (!email.is_empty()).then_some(email)
        })
        .unwrap_or_else(|| "Removed account".into())
}

pub(crate) fn offer_from(
    picked: Option<(Pick, Member)>,
    now: i64,
    label: impl Fn(&str) -> String,
) -> (Option<Offer>, Option<FirstFree>) {
    let Some((pick, member)) = picked else {
        return (None, None);
    };
    match pick.kind {
        PickKind::First | PickKind::MostRoom => (
            Some(Offer {
                label: label(&pick.id),
                five_hour: live(&member.five_hour, now).map(|w| w.used.round()),
                weekly: live(&member.weekly, now).map(|w| w.used.round()),
                near: pick.kind == PickKind::MostRoom,
                account: pick.id,
            }),
            None,
        ),
        PickKind::SoonestReset => {
            let resets_at = pick
                .skipped
                .iter()
                .find_map(|s| match &s.skip {
                    Skip::Hit { resets_at, .. } if s.id == pick.id => Some(*resets_at),
                    _ => None,
                })
                .unwrap_or(0);
            (
                None,
                Some(FirstFree {
                    label: label(&pick.id),
                    account: pick.id,
                    resets_at,
                }),
            )
        }
        PickKind::Fallback => (None, None),
    }
}

/// "Main login hit its weekly limit", "Main login was put on hold".
pub(crate) fn headline(v: &StopView) -> String {
    let who = &v.account_label;
    match v.kind {
        Kind::Hold => format!("{who} was put on hold"),
        Kind::Model => format!(
            "{who} hit its weekly {} limit",
            v.model.as_deref().unwrap_or("model")
        ),
        Kind::Limit => {
            let window = match v.window {
                Some(Win::FiveHour) => "5-hour",
                Some(Win::Weekly) => "weekly",
                None => "usage",
            };
            format!("{who} hit its {window} limit")
        }
    }
}

/// The stop as one line for a notification, `open` saying how to reach the tab
/// ("Open the tab", "Tap").
fn sentence(v: &StopView, now: i64, open: &str) -> String {
    let what = headline(v);
    match v.kind {
        Kind::Hold => format!("{what}. Account switching is paused."),
        Kind::Model => format!("{what}. {open} to switch models."),
        Kind::Limit => match (&v.offer, &v.first_free) {
            (Some(offer), _) => format!("{what}. {open} to continue on {}.", offer.label),
            (None, Some(first)) => match span(first.resets_at, now) {
                Some(span) => format!(
                    "{what}. Every account is at a limit; {} resets first, in {span}.",
                    first.label
                ),
                None => format!("{what}. Every account is at a limit."),
            },
            (None, None) => match span(v.resets_at, now) {
                Some(span) => format!("{what}. It resets in {span}."),
                None => format!("{what}."),
            },
        },
    }
}

/// "12m", "1h 20m", "2d 14h": how long until `resets_at`; None when unknown or
/// already past.
pub(crate) fn span(resets_at: i64, now: i64) -> Option<String> {
    let delta = resets_at - now;
    if resets_at <= 0 || delta <= 0 {
        return None;
    }
    let mins = (delta + 30) / 60;
    if mins < 60 {
        return Some(format!("{}m", mins.max(1)));
    }
    let (hours, rem) = (mins / 60, mins % 60);
    if hours < 24 {
        return Some(if rem > 0 {
            format!("{hours}h {rem}m")
        } else {
            format!("{hours}h")
        });
    }
    let (days, rem_h) = (hours / 24, hours % 24);
    Some(if rem_h > 0 {
        format!("{days}d {rem_h}h")
    } else {
        format!("{days}d")
    })
}

/// For a notification about the failed turn in the session `key` names: the
/// stop it ran into, once its transcript has been read. Blocks a few seconds at
/// most, so keep it off any thread someone is waiting on.
pub fn notice(key: &str, open: &str) -> Option<String> {
    let sid = key.strip_prefix(crate::agentkind::AgentKind::Claude.key_prefix())?;
    crate::claude_limit_hits::await_verdict(sid);
    let terminal = stops().iter().find(|s| s.session == sid)?.terminal.clone();
    view(&terminal).map(|v| sentence(&v, now_secs(), open))
}

/// The limit a Claude tab stopped at, for its bar; None when it shows none.
#[tauri::command(async)]
pub fn claude_limit_stop(terminal_id: String) -> Option<StopView> {
    view(&terminal_id)
}

/// Put a tab's limit bar away.
#[tauri::command(async)]
pub fn dismiss_claude_limit_stop(terminal_id: String) {
    take(&terminal_id);
}

#[cfg(test)]
#[path = "claude_limit_stops_tests.rs"]
mod tests;
