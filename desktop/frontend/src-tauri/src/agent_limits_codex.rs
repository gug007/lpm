//! Codex's usage limits, for the main login and for each account added in
//! Settings. Codex writes a rate-limit snapshot into its session rollout on
//! every model turn, so a watcher on each login's `sessions` folder re-reads
//! the newest rollout when one changes. No setup needed, and nothing runs while
//! Codex doesn't.
use crate::agent_limits::{
    emit_snapshot, now_millis, now_secs, AgentLimitsStore, LimitWindow, ProviderLimits,
};
use crate::codex_accounts::{CodexHome, MAIN_LOGIN};
use crate::codex_login::identity_at;
use crate::rt::AppHandle;
use serde_json::Value;
use std::collections::BTreeMap;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{sync_channel, Receiver, RecvTimeoutError};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, SystemTime};
use tauri::Manager;

const TAIL_BYTES: u64 = 1 << 20; // read at most the last 1 MiB of a rollout
/// Enough of a rollout's first line for the account that started it.
const HEAD_BYTES: u64 = 2048;
const WATCH_SETTLE: Duration = Duration::from_millis(500);
const MAIN_KEY: &str = "codex";

static APP: OnceLock<AppHandle> = OnceLock::new();
/// The login folders being watched, by account id. Dropping a watcher ends its
/// thread.
static WATCHES: Mutex<BTreeMap<String, notify::RecommendedWatcher>> = Mutex::new(BTreeMap::new());
/// Whether a login had no `sessions` folder yet when its watch was due: Codex
/// makes it with the first conversation.
static WAITING: AtomicBool = AtomicBool::new(false);

/// The store key of a Codex login: `codex`, or `codex:<id>` for an account.
pub fn key_of(id: &str) -> String {
    if id == MAIN_LOGIN {
        MAIN_KEY.into()
    } else {
        format!("{MAIN_KEY}:{id}")
    }
}

/// The login a store key belongs to; None for another tool's key.
pub fn id_of(key: &str) -> Option<&str> {
    if key == MAIN_KEY {
        return Some(MAIN_LOGIN);
    }
    key.strip_prefix(MAIN_KEY)?.strip_prefix(':')
}

/// The account `id` is signed in as now, or None when that can't be told.
pub fn identity_of(id: &str) -> Option<String> {
    let home = crate::codex_accounts::homes()
        .into_iter()
        .find(|home| home.id == id)?;
    identity_at(&home.dir)
}

/// Watches every Codex login there is now, and stops watching, and showing, the
/// ones that are gone. Called at startup and when the list of accounts changes.
pub fn watch_all() {
    let Some(app) = APP.get() else { return };
    let homes = crate::codex_accounts::homes();
    let mut watches = WATCHES.lock().unwrap();
    watches.retain(|id, _| homes.iter().any(|home| home.id == *id));
    let mut waiting = false;
    for home in homes.iter() {
        if watches.contains_key(&home.id) {
            continue;
        }
        if !home.dir.join("sessions").is_dir() {
            waiting = true;
            continue;
        }
        if let Some(watcher) = watch(app, home) {
            watches.insert(home.id.clone(), watcher);
        }
    }
    drop(watches);
    WAITING.store(waiting, Ordering::Relaxed);
    let store = app.state::<Arc<AgentLimitsStore>>();
    let gone: Vec<String> = store
        .snapshot()
        .into_keys()
        .filter(|key| id_of(key).is_some_and(|id| !homes.iter().any(|home| home.id == id)))
        .collect();
    if store.remove(&gone) {
        emit_snapshot(app, &store);
    }
}

/// Starts the watches that had nothing to watch before. Called when Codex says
/// something and when the meters are read.
pub fn watch_new() {
    if WAITING.load(Ordering::Relaxed) {
        watch_all();
    }
}

pub fn start(app: AppHandle) {
    let _ = APP.set(app);
    std::thread::spawn(watch_all);
}

/// A recursive watcher on one login's sessions, with an initial scan. Non-fatal
/// on failure (logged), matching configwatch::start. All filesystem work runs
/// off the UI thread.
fn watch(app: &AppHandle, home: &CodexHome) -> Option<notify::RecommendedWatcher> {
    use notify::{RecursiveMode, Watcher};
    let (tx, rx) = sync_channel::<()>(1);
    let started = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        // A refresh read_dir's every directory in this watched tree and opens
        // the newest rollout — all opens, all of which would land back here and
        // refresh again.
        if res.is_ok_and(|ev| !crate::watchfilter::is_read_only(&ev)) {
            let _ = tx.try_send(());
        }
    })
    .and_then(|mut watcher| {
        watcher.watch(&home.dir.join("sessions"), RecursiveMode::Recursive)?;
        Ok(watcher)
    });
    match started {
        Ok(watcher) => {
            let (app, home) = (app.clone(), home.clone());
            std::thread::spawn(move || follow(&app, &home, &rx));
            Some(watcher)
        }
        Err(e) => {
            eprintln!("warning: codex limits watcher could not watch sessions: {e}");
            None
        }
    }
}

fn follow(app: &AppHandle, home: &CodexHome, changes: &Receiver<()>) {
    refresh(app, home);
    while changes.recv().is_ok() {
        // Drain the burst that a single turn's write triggers.
        loop {
            match changes.recv_timeout(WATCH_SETTLE) {
                Ok(()) => {}
                Err(RecvTimeoutError::Timeout) => break,
                Err(RecvTimeoutError::Disconnected) => return,
            }
        }
        refresh(app, home);
    }
}

/// Re-reads `home`'s newest rollout into the store, emitting on a real change.
fn refresh(app: &AppHandle, home: &CodexHome) {
    let login = identity_at(&home.dir);
    let Some(mut limits) = newest_reading(&home.dir.join("sessions"), login.as_deref()) else {
        return;
    };
    limits.identity = login;
    let store = app.state::<Arc<AgentLimitsStore>>();
    let now = now_secs();
    let mut changed = false;
    for id in shared_by(home, limits.identity.as_deref()) {
        let mut own = limits.clone();
        own.account_id = (id != MAIN_LOGIN).then(|| id.clone());
        changed |= store.set(&key_of(&id), own, now, false);
    }
    if changed {
        emit_snapshot(app, &store);
    }
}

/// The logins a reading of `home` is news for: its own, and any other signed in
/// as the same account, as they share one plan. None once it was removed.
fn shared_by(home: &CodexHome, identity: Option<&str>) -> Vec<String> {
    let homes = crate::codex_accounts::homes();
    if !homes.contains(home) {
        return Vec::new();
    }
    homes
        .into_iter()
        .filter(|other| {
            other == home || (identity.is_some() && identity_at(&other.dir).as_deref() == identity)
        })
        .map(|other| other.id)
        .collect()
}

/// The newest reading under `sessions` that isn't of another account than
/// `login`: signing in again leaves the conversations of the account before it
/// there, and their limits are that account's.
fn newest_reading(sessions: &Path, login: Option<&str>) -> Option<ProviderLimits> {
    let path = newest_rollout(sessions, |path| {
        login.is_none() || !crate::agent_limits_login::switched(started_by(path).as_deref(), login)
    })?;
    parse_codex_file(&path, now_secs(), now_millis())
}

/// The account a conversation was started by, as `Login::identity` spells it;
/// None from a Codex that didn't record it. It is in the first few fields of the
/// first line, ahead of the folder and the instructions, which are free text.
fn started_by(rollout: &Path) -> Option<String> {
    let mut head = Vec::new();
    std::fs::File::open(rollout)
        .ok()?
        .take(HEAD_BYTES)
        .read_to_end(&mut head)
        .ok()?;
    let head = String::from_utf8_lossy(&head);
    let fields = head.split("\"cwd\"").next()?;
    let field = |name: &str| {
        let (_, rest) = fields.split_once(&format!("\"{name}\":\""))?;
        rest.split('"').next().filter(|value| !value.is_empty())
    };
    let (user, workspace) = (field("creator_user_id")?, field("creator_account_id")?);
    Some(format!("{user}:{workspace}"))
}

/// One rate-limit window from Codex's `primary`/`secondary` object. Accepts both
/// `resets_at` (epoch seconds) and the older `resets_in_seconds` (relative), and
/// tolerates missing fields. `now` is injected so parsing stays testable.
fn parse_codex_window(v: &Value, now: i64) -> Option<(i64, LimitWindow)> {
    let obj = v.as_object()?;
    let used_percent = obj.get("used_percent").and_then(Value::as_f64)?;
    let window_minutes = obj.get("window_minutes").and_then(Value::as_i64)?;
    let resets_at = match obj.get("resets_at").and_then(Value::as_i64) {
        Some(ts) => ts,
        None => match obj.get("resets_in_seconds").and_then(Value::as_i64) {
            Some(secs) => now + secs,
            None => 0,
        },
    };
    Some((
        window_minutes,
        LimitWindow {
            used_percent,
            resets_at,
            ..Default::default()
        },
    ))
}

/// Map a window's `window_minutes` onto the 5-hour / weekly slots. 300 min = 5h,
/// 10080 min = weekly; anything else is ignored. Codex may report either window
/// in `primary` (the active one), so slotting is by duration, not position.
fn slot_codex_window(limits: &mut ProviderLimits, minutes: i64, window: LimitWindow) {
    match minutes {
        300 => limits.five_hour = Some(window),
        10080 => limits.weekly = Some(window),
        _ => {}
    }
}

/// Parse a single rollout JSONL line into Codex limits, or None when the line is
/// not a token_count event, has null/absent rate_limits, or yields no usable
/// window. `now`/`updated_at` are injected for testability.
fn parse_codex_line(line: &str, now: i64, updated_at: i64) -> Option<ProviderLimits> {
    let v: Value = serde_json::from_str(line).ok()?;
    let rl = v.get("payload")?.get("rate_limits")?;
    if rl.is_null() {
        return None;
    }
    let mut limits = ProviderLimits {
        provider: MAIN_KEY.into(),
        updated_at,
        ..Default::default()
    };
    if let Some(w) = rl.get("primary").and_then(|p| parse_codex_window(p, now)) {
        slot_codex_window(&mut limits, w.0, w.1);
    }
    if let Some(w) = rl.get("secondary").and_then(|s| parse_codex_window(s, now)) {
        slot_codex_window(&mut limits, w.0, w.1);
    }
    if limits.five_hour.is_none() && limits.weekly.is_none() {
        return None;
    }
    // Every line carries each window the plan has, so a weekly one alone means
    // the plan has no 5-hour window.
    limits.no_five_hour = limits.five_hour.is_none();
    limits.label = rl
        .get("plan_type")
        .and_then(Value::as_str)
        .filter(|s| !s.is_empty())
        .map(str::to_string);
    Some(limits)
}

/// Last usable limits from a rollout file, reading only its tail (rollouts grow
/// unbounded, and the freshest rate_limits line is always near the end).
fn parse_codex_file(path: &Path, now: i64, updated_at: i64) -> Option<ProviderLimits> {
    crate::jobs::read_log_tail(path, TAIL_BYTES)
        .lines()
        .rev()
        .find_map(|line| parse_codex_line(line, now, updated_at))
}

/// Most-recently-modified `rollout-*.jsonl` under the sessions tree that `counts`,
/// walking the YYYY/MM/DD layout without a walkdir dependency. `counts` opens a
/// file, so it is asked newest first and only until one does.
fn newest_rollout(dir: &Path, counts: impl Fn(&Path) -> bool) -> Option<PathBuf> {
    let mut found: Vec<(SystemTime, PathBuf)> = Vec::new();
    let mut stack = vec![dir.to_path_buf()];
    while let Some(d) = stack.pop() {
        let Ok(rd) = std::fs::read_dir(&d) else {
            continue;
        };
        for entry in rd.flatten() {
            let path = entry.path();
            let Ok(ft) = entry.file_type() else { continue };
            if ft.is_dir() {
                stack.push(path);
                continue;
            }
            let name = entry.file_name();
            let name = name.to_string_lossy();
            if !(name.starts_with("rollout-") && name.ends_with(".jsonl")) {
                continue;
            }
            let Ok(modified) = entry.metadata().and_then(|m| m.modified()) else {
                continue;
            };
            found.push((modified, path));
        }
    }
    found.sort_by_key(|(modified, _)| std::cmp::Reverse(*modified));
    found
        .into_iter()
        .map(|(_, path)| path)
        .find(|path| counts(path))
}

#[cfg(test)]
#[path = "agent_limits_codex_tests.rs"]
mod tests;
