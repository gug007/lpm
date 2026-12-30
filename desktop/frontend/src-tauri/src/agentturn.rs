// Turns that end, or resume, without the agent saying so.
//
// Hooks are how an agent tells lpm what it is doing, and some turns change
// state without one: Claude Code runs no hook when a turn is interrupted (Esc,
// Ctrl+C) or a dialog is answered with "No", Codex none when a turn dies on an
// error, neither when its process is killed, and answering a permission prompt
// fires nothing either — so the Waiting it raised outlived the dialog for as
// long as the approved tool ran. The pane itself says what the hooks don't: a
// working agent animates several times a second, while a dialog, an idle prompt
// and a dead process draw nothing.
//
// - A watch follows a key that can end a turn — an interrupt to a working agent,
//   an answer to a waiting one. Output that goes quiet after it means the turn
//   ended, and the entry is cleared (not Done: nothing finished, so no chime or
//   banner). Output that keeps flowing at a working agent's pace after an
//   answer means the agent went back to work, so Waiting becomes Running. A
//   dialog that is still open draws too — a Bash approval blinks its bullet —
//   but slower, and a watch that sees neither leaves the entry alone.
// - A sweep, running only while some agent is live, retires an entry whose
//   terminal is gone or back at its shell prompt, a working one whose terminal
//   has drawn nothing for SILENCE_MS since the agent last reported — unless its
//   transcript shows the turn still going, as it does while Claude's fullscreen
//   view is scrolled away from its spinner (claude_turn.rs) — and any entry
//   whose reported pid is dead. A Claude turn that a busy computer stopped only
//   after the watch, or whose prompt a hook of the user's refused, is over as soon
//   as its pane goes quiet, its transcript telling. A Codex turn that died on an
//   error is said to have failed then, by its rollout (codex_turn.rs). A session
//   whose finish is being held (donehold.rs) or whose sub-agents still work draws
//   nothing while it waits, and is left alone.
//
// Either way an entry changes only if it still holds the report that was
// observed: a hook that reported in the meantime always wins.
use crate::agentkind::AgentKind;
use crate::claude_turn::QueueWatch;
use crate::pty::{PtySession, PtyState};
use crate::rt::AppHandle;
use crate::status::{
    now_millis, same_report, StatusEntry, StatusStore, STATUS_ERROR, STATUS_RUNNING, STATUS_WAITING,
};
use serde_json::json;
use std::collections::{BTreeSet, HashMap};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::Duration;
use tauri::{Emitter, Manager};

/// Longer than any working agent goes between frames (Claude ≤0.34 s, Codex
/// ≤0.11 s, a background-agent footer 1 s); shorter than a person notices.
const QUIET_MS: i64 = 2_000;
/// How long output must keep flowing after an answer to count as work resumed.
const WINDOW_MS: i64 = 4_000;
/// A click is no answer we can read: it may pick an option or land anywhere,
/// and a Bash approval still open blinks its bullet every 0.6 s. So work resumed
/// after a click is a working agent's pace — Claude's spinner draws at most
/// 0.45 s apart — kept up through the last CADENCE_MS.
const CADENCE_MS: i64 = 2_000;
const CADENCE_GAP_MS: i64 = 500;
/// A watch that has seen neither the quiet of an ended turn nor work resuming
/// by then leaves the entry as it is.
const GIVE_UP_MS: i64 = 30_000;
/// A click this close to the pane taking focus is what focused it.
const FOCUS_CLICK_MS: i64 = 300;
/// A working agent silent this long has stopped, hook or not. Generous, because
/// an agent in a tmux window that isn't showing draws nothing either.
const SILENCE_MS: i64 = 30_000;
/// A tool call draws nothing of its own, and Claude's fullscreen view scrolled
/// away from its spinner draws nothing at all: a call, or a turn its transcript
/// shows going on, silent this long — Bash's own timeout — has stopped.
const TOOL_SILENCE_MS: i64 = 600_000;
/// While any background agent or teammate works, Claude redraws its footer
/// every second: a pane silent this long has none left, whatever their stops
/// said — Ctrl+C at the prompt can stop them all without one. (Codex's sub-agents
/// work without drawing anything.)
const CHILDREN_SILENCE_MS: i64 = 120_000;
/// A stop key reached an agent at work, from wherever it was pressed. What waits
/// for the turn to end (sendLater/stopKeys.ts) learns from it that a turn which
/// ends now was cut short.
const STOP_KEY_EVENT: &str = "agent-stop-key";
const SWEEP_EVERY: Duration = Duration::from_secs(5);

#[derive(Clone, Copy, PartialEq)]
enum Key {
    /// Stops a working agent: Esc and Ctrl+C, raw or in the kitty keyboard
    /// encoding Claude Code switches the terminal to.
    Interrupt,
    /// Ctrl+C, which at Claude's idle prompt also stops every background agent,
    /// not always with a SubagentStop — unless Claude holds a selection, which
    /// it copies instead. The pane tells the two apart (`settle`) where whoever
    /// sent it doesn't say that it copies.
    CtrlC,
    /// Picks an answer in a dialog: Enter, after any arrow keys the chat moved to
    /// it with, an option number, or Shift+Tab where its hint offers that.
    Answer,
    /// A left click (SGR mouse report), on an option or anywhere else.
    Click,
    /// Codex's approval hotkeys (y/n/a). Only an answer to Codex: in a Claude
    /// dialog with a text field they are just letters being typed.
    CodexAnswer,
    /// The Ctrl+X chords Claude's sandbox takes, whose letter comes apart when
    /// typed. Only an answer to Claude: Ctrl+X is OpenCode's leader key.
    ClaudeChord,
}

fn past_arrows(mut input: &[u8]) -> &[u8] {
    while let Some(rest) = [b"\x1b[A", b"\x1b[B"]
        .iter()
        .find_map(|key| input.strip_prefix(*key))
    {
        input = rest;
    }
    input
}

fn classify(input: &[u8]) -> Option<Key> {
    match past_arrows(input) {
        b"\x1b" | b"\x1b[27u" => Some(Key::Interrupt),
        b"\x03" | b"\x1b[99;5u" => Some(Key::CtrlC),
        b"\r" | b"\x1b[13u" | b"\x1b[Z" => Some(Key::Answer),
        b"y" | b"Y" | b"n" | b"N" | b"a" => Some(Key::CodexAnswer),
        [digit] if (b'1'..=b'9').contains(digit) => Some(Key::Answer),
        [0x18] | [0x18, b'a'..=b'z'] => Some(Key::ClaudeChord),
        _ if input.starts_with(b"\x1b[<0;") && input.ends_with(b"M") => Some(Key::Click),
        _ => None,
    }
}

/// The key `input` is. `copy`: sent to have the agent copy what's selected in its
/// own screen, a Ctrl+C that ends nothing.
fn pressed(input: &[u8], copy: bool) -> Option<Key> {
    classify(input).filter(|key| !(copy && *key == Key::CtrlC))
}

const FOCUS_IN: &[u8] = b"\x1b[I";

/// Whether `key` can end or answer what `entry` reports. An MCP dialog only its
/// own hooks end; an interrupt closes it too — and is the way out of one whose
/// agent died.
fn concerns(key: Key, entry: &StatusEntry) -> bool {
    match key {
        Key::Interrupt | Key::CtrlC => true,
        _ if entry.held => false,
        Key::Answer | Key::Click => entry.value == STATUS_WAITING,
        Key::CodexAnswer => {
            entry.value == STATUS_WAITING && AgentKind::of_key(&entry.key) == Some(AgentKind::Codex)
        }
        Key::ClaudeChord => {
            entry.value == STATUS_WAITING
                && !entry.form
                && AgentKind::of_key(&entry.key) == Some(AgentKind::Claude)
        }
    }
}

/// Whether `key` leaves `entry` alone because its session is idle at the prompt
/// while its finish is held for background work: Esc interrupts nothing there.
/// Ctrl+C can — it stops the background agents, when it doesn't copy.
fn idle_key(key: Key, project: &str, entry: &StatusEntry) -> bool {
    key == Key::Interrupt
        && entry.value == crate::status::STATUS_RUNNING
        && crate::donehold::idle(project, &entry.key)
}

struct Watch {
    project: String,
    since: i64,
    seen: Vec<StatusEntry>,
    click: bool,
    ctrl_c: bool,
    interrupt: bool,
}

impl Watch {
    /// The Claude session a stop key reached with prompts queued behind its
    /// turn: the next of them starts as that turn stops.
    fn queued(&self) -> Option<&str> {
        self.seen
            .iter()
            .find(|e| {
                e.value == STATUS_RUNNING
                    && e.queued > 0
                    && AgentKind::of_key(&e.key) == Some(AgentKind::Claude)
            })
            .map(|e| e.key.as_str())
    }
}

fn watches() -> &'static Mutex<HashMap<String, Watch>> {
    static WATCHES: OnceLock<Mutex<HashMap<String, Watch>>> = OnceLock::new();
    WATCHES.get_or_init(Default::default)
}

/// When each terminal last took focus.
fn focused() -> &'static Mutex<HashMap<String, i64>> {
    static FOCUSED: OnceLock<Mutex<HashMap<String, i64>>> = OnceLock::new();
    FOCUSED.get_or_init(Default::default)
}

/// Called with every input written to a terminal. Costs a byte comparison for
/// anything but a turn key, and a store lookup for those.
pub fn on_input(app: &AppHandle, sess: &PtySession, input: &[u8], copy: bool) {
    let now = now_millis();
    crate::typinghere::note(&sess.id, input, now);
    if input == FOCUS_IN {
        took_focus(&sess.id, now);
        return;
    }
    let key = pressed(input, copy);
    if key == Some(Key::Click) && focusing_click(&sess.id, now) {
        return;
    }
    let sends = input.contains(&b'\r') || input == crate::remote::SEND_NOW.as_bytes();
    if key.is_some() || sends {
        crate::nextask::answered(app, &sess.id, now);
    }
    let Some(key) = key else {
        return;
    };
    if matches!(key, Key::Interrupt | Key::CtrlC) {
        crate::claude_turn::stop_key(&sess.id, now);
    }
    crate::approvalgrace::answered(&sess.id);
    let project = sess.project();
    let seen: Vec<StatusEntry> = app
        .state::<Arc<StatusStore>>()
        .live_agent_entries_on(&project, &sess.id)
        .into_iter()
        .filter(|e| concerns(key, e) && !idle_key(key, &project, e))
        .collect();
    if seen.is_empty() {
        return;
    }
    if matches!(key, Key::Interrupt | Key::CtrlC) && seen.iter().any(|e| e.value == STATUS_RUNNING)
    {
        let _ = app.emit(STOP_KEY_EVENT, json!({ "terminalId": sess.id }));
    }
    let watch = Watch {
        project,
        since: now,
        seen,
        click: key == Key::Click,
        ctrl_c: key == Key::CtrlC,
        interrupt: matches!(key, Key::Interrupt | Key::CtrlC),
    };
    let fresh = watches()
        .lock()
        .unwrap()
        .insert(sess.id.clone(), watch)
        .is_none();
    if fresh {
        let app = app.clone();
        let pane = sess.id.clone();
        std::thread::spawn(move || follow(&app, &pane));
    }
}

/// Clicking into a terminal reports the click as well as the focus, in either
/// order: a click that only focused the pane answers nothing.
fn took_focus(pane: &str, now: i64) {
    focused().lock().unwrap().insert(pane.to_string(), now);
    let mut watches = watches().lock().unwrap();
    if watches
        .get(pane)
        .is_some_and(|w| w.click && now - w.since < FOCUS_CLICK_MS)
    {
        watches.remove(pane);
    }
}

fn focusing_click(pane: &str, now: i64) -> bool {
    focused()
        .lock()
        .unwrap()
        .get(pane)
        .is_some_and(|at| now - at < FOCUS_CLICK_MS)
}

enum Outcome {
    Ended,
    Resumed,
    Unsure,
    /// The turn stopped and a prompt queued behind it started the next.
    NextTurn,
}

/// What a watch since `since` has seen by `now`: output last at `drew`, and the
/// times of the latest chunks, `recent`. After a click only a working pace
/// counts as work resumed.
fn outcome(since: i64, drew: i64, recent: &[i64], click: bool, now: i64) -> Option<Outcome> {
    if now - drew.max(since) >= QUIET_MS {
        Some(Outcome::Ended)
    } else if now - since >= WINDOW_MS && (!click || steady(recent, now)) {
        Some(Outcome::Resumed)
    } else if now - since >= GIVE_UP_MS {
        Some(Outcome::Unsure)
    } else {
        None
    }
}

/// Whether output kept coming at a working agent's pace through CADENCE_MS.
fn steady(recent: &[i64], now: i64) -> bool {
    let from = now - CADENCE_MS;
    let Some(first) = recent.iter().position(|at| *at >= from) else {
        return false;
    };
    let mut last = from;
    for at in &recent[first..] {
        if at - last >= CADENCE_GAP_MS {
            return false;
        }
        last = *at;
    }
    now - last < CADENCE_GAP_MS
}

/// Waits out one terminal's watch; a newer key restarts it rather than racing it.
fn follow(app: &AppHandle, pane: &str) {
    let mut queue = QueueWatch::default();
    loop {
        let Some(since) = watches().lock().unwrap().get(pane).map(|w| w.since) else {
            return;
        };
        let Some(sess) = crate::pty::session(&app.state::<PtyState>(), pane) else {
            watches().lock().unwrap().remove(pane);
            return;
        };
        let now = now_millis();
        let drew = sess.last_output().max(since);
        let click = watches().lock().unwrap().get(pane).is_some_and(|w| w.click);
        let recent = sess.outputs_since(now - CADENCE_MS);
        let found = if queue_took_over(&mut queue, &sess, pane, since) {
            Some(Outcome::NextTurn)
        } else {
            outcome(since, drew, &recent, click, now)
        };
        let Some(outcome) = found else {
            let wait = (drew + QUIET_MS - now).min(250);
            std::thread::sleep(Duration::from_millis(wait.max(50) as u64));
            continue;
        };
        let mut held = watches().lock().unwrap();
        if held.get(pane).is_some_and(|w| w.since != since) {
            continue;
        }
        let Some(watch) = held.remove(pane) else {
            return;
        };
        drop(held);
        settle(app, &watch, outcome);
        return;
    }
}

fn queue_took_over(queue: &mut QueueWatch, sess: &PtySession, pane: &str, since: i64) -> bool {
    let queued = watches()
        .lock()
        .unwrap()
        .get(pane)
        .and_then(|w| Some((w.project.clone(), w.queued()?.to_string())));
    queued.is_some_and(|(project, key)| {
        queue.took_over(&project, &key, sess.claude_account.as_deref(), since)
    })
}

/// Whether a Ctrl+C that left the pane quiet ended nothing but the background
/// agents `entry`'s finish was held for, if any: that finish then goes out by
/// itself (donehold.rs). A background shell is not one of them — it runs on
/// past the key and wakes the session when it ends, so a turn paused on one
/// stays paused. That Ctrl+C is often no interrupt at all: typed on a selection in
/// Claude it copies, and it also clears a reply typed at the prompt.
fn stops_agents(ctrl_c: bool, project: &str, entry: &StatusEntry) -> bool {
    ctrl_c && entry.value == STATUS_RUNNING && crate::donehold::idle(project, &entry.key)
}

fn settle(app: &AppHandle, watch: &Watch, outcome: Outcome) {
    let store = app.state::<Arc<StatusStore>>();
    let project = &watch.project;
    let mut changed = false;
    for seen in &watch.seen {
        let queued = crate::nextinline::queued(&store, project, seen);
        // An answer to one step of a form is not the end of it: its hooks say
        // when it is done, or its transcript when the answer called it off.
        if seen.form && !watch.interrupt {
            if queued
                && !matches!(outcome, Outcome::Unsure)
                && called_off(app, project, seen)
                && crate::nextinline::over(app, project, seen, true)
            {
                continue;
            }
            let asks = || crate::remote::asks_on_screen(app, &seen.pane_id);
            changed |= form_over(&outcome, asks, || called_off(app, project, seen))
                && store.clear_if_unchanged(project, &seen.key, seen);
            continue;
        }
        // Questions shown one at a time: the key can have answered the first.
        let settled = !matches!(outcome, Outcome::Unsure) && (queued || !watch.interrupt);
        if seen.value == STATUS_WAITING && settled {
            if crate::nextinline::settled(app, project, seen, watch.click, watch.interrupt) {
                continue;
            }
        } else if queued {
            continue;
        }
        // The answer brought up another question, which no hook says for seconds:
        // the agent still waits, however its screen draws.
        if seen.value == STATUS_WAITING
            && (crate::remote::asks_on_screen(app, &seen.pane_id)
                || crate::remote::sandbox_asks(app, &seen.pane_id))
        {
            continue;
        }
        changed |= match outcome {
            // Ctrl+C at the idle prompt stopped the background agents: their
            // footer went quiet. One still drawing means the key only copied.
            // Background shells run on either way, and the finish waits for them.
            Outcome::Ended if stops_agents(watch.ctrl_c, project, seen) => {
                crate::agentchildren::forget(project, &seen.key);
                false
            }
            Outcome::Ended => {
                if watch.ctrl_c && crate::donehold::idle(project, &seen.key) {
                    crate::agentchildren::forget(project, &seen.key);
                }
                let cleared = store.clear_if_unchanged(project, &seen.key, seen);
                // A dismissed question leaves the finish to come.
                if cleared && seen.value == STATUS_RUNNING {
                    cut_off(app, project, seen);
                }
                cleared
            }
            Outcome::Resumed if seen.value == STATUS_WAITING => {
                store.replace_if_unchanged(project, seen, running(seen))
            }
            Outcome::NextTurn if seen.value == STATUS_RUNNING => next_turn(app, project, seen),
            Outcome::Resumed | Outcome::Unsure | Outcome::NextTurn => false,
        };
    }
    if changed {
        let _ = app.emit("status-changed", project);
    }
}

/// The turn `entry` was on was interrupted: whatever its held finish waited on was
/// cut short.
fn cut_off(app: &AppHandle, project: &str, entry: &StatusEntry) {
    crate::donehold::cancel(project, &entry.key);
    crate::agent_checkpoint::stopped(app, project, entry);
}

fn form_over(
    outcome: &Outcome,
    asks: impl FnOnce() -> bool,
    called_off: impl FnOnce() -> bool,
) -> bool {
    matches!(outcome, Outcome::Ended) && !asks() && called_off()
}

/// Whether the turn a form was part of is over: Cancel, or No to leaving plan
/// mode, stops it without a hook.
fn called_off(app: &AppHandle, project: &str, seen: &StatusEntry) -> bool {
    let account = crate::pty::session(&app.state::<PtyState>(), &seen.pane_id)
        .and_then(|sess| sess.claude_account.clone());
    crate::claude_turn::over(project, &seen.key, account.as_deref())
}

/// The turn a queued prompt started, as its own hook would have reported it.
fn next_turn(app: &AppHandle, project: &str, stopped: &StatusEntry) -> bool {
    let store = app.state::<Arc<StatusStore>>();
    let next = StatusEntry {
        fresh: true,
        ..running(stopped)
    };
    if !store.replace_if_unchanged(project, stopped, next) {
        return false;
    }
    if let Some(held) = store.get(project, &stopped.key) {
        crate::agent_checkpoint::reported(app, project, &held);
    }
    true
}

/// The Running report the agent's own hooks would have sent.
pub(crate) fn running(waiting: &StatusEntry) -> StatusEntry {
    let (icon, color) = AgentKind::of_key(&waiting.key)
        .unwrap_or(AgentKind::Claude)
        .running_look();
    StatusEntry {
        key: waiting.key.clone(),
        value: STATUS_RUNNING.into(),
        icon: icon.into(),
        color: color.into(),
        priority: waiting.priority,
        timestamp: now_millis(),
        pane_id: waiting.pane_id.clone(),
        reporter_pid: waiting.reporter_pid,
        ..Default::default()
    }
}

fn sweep_signal() -> &'static (Mutex<bool>, Condvar) {
    static SIGNAL: OnceLock<(Mutex<bool>, Condvar)> = OnceLock::new();
    SIGNAL.get_or_init(Default::default)
}

/// Something an agent sweep should look at was just reported.
pub fn nudge() {
    let (live, wake) = sweep_signal();
    *live.lock().unwrap() = true;
    wake.notify_one();
}

/// The sweep thread. Sleeps on its signal while nothing is live, so an idle app
/// pays no wakeups for it.
pub fn start_sweep(app: AppHandle) {
    std::thread::spawn(move || {
        let (live, wake) = sweep_signal();
        loop {
            {
                let mut on = live.lock().unwrap();
                while !*on {
                    on = wake.wait(on).unwrap();
                }
            }
            std::thread::sleep(SWEEP_EVERY);
            if !sweep(&app) {
                *live.lock().unwrap() = false;
            }
        }
    });
}

/// One pass. Returns whether anything is left to look at next time.
fn sweep(app: &AppHandle) -> bool {
    let store = app.state::<Arc<StatusStore>>();
    let ptys = app.state::<PtyState>();
    let now = now_millis();
    let mut changed = BTreeSet::new();
    let mut left = false;
    for (project, entry) in store.live_agent_entries() {
        let sess = crate::pty::session(&ptys, &entry.pane_id);
        let claude = AgentKind::of_key(&entry.key) == Some(AgentKind::Claude);
        if claude
            && sess.as_deref().is_some_and(|s| {
                now - s.last_output().max(entry.reported_at) >= CHILDREN_SILENCE_MS
            })
        {
            crate::agentchildren::forget(&project, &entry.key);
        }
        let waiting_on_work = crate::agentchildren::busy(&project, &entry.key)
            || crate::donehold::held(&project, &entry.key);
        let heard = entry.reported_at.max(entry.timestamp);
        let account = sess.as_deref().and_then(|s| s.claude_account.as_deref());
        let goes_on =
            || crate::claude_turn::goes_on(&project, &entry.key, &entry.pane_id, account, heard);
        let quiet = !waiting_on_work
            && sess
                .as_deref()
                .is_some_and(|s| gone_quiet(&entry, s.last_output(), now));
        if quiet
            && crate::claude_turn::cut_short(&project, &entry.key, &entry.pane_id, account, heard)
        {
            if store.clear_if_unchanged(&project, &entry.key, &entry) {
                cut_off(app, &project, &entry);
                changed.insert(project);
            }
        } else if is_stale(sess.as_deref(), &entry, waiting_on_work, now, goes_on) {
            if store.clear_if_unchanged(&project, &entry.key, &entry) {
                changed.insert(project);
            }
        // A tool call can draw nothing, and no Codex turn dies in the middle of one.
        } else if quiet && !entry.tool && crate::codex_turn::failed(app, &project, &entry) {
            if store
                .get(&project, &entry.key)
                .is_some_and(|held| same_report(&held, &entry))
            {
                crate::socketsrv::publish(app, &store, &project, errored(&entry));
            }
        } else {
            left = true;
        }
    }
    for (project, entry) in store.pid_entries() {
        if !crate::osproc::is_alive(entry.agent_pid as u32) {
            if store.clear_if_unchanged(&project, &entry.key, &entry) {
                changed.insert(project);
            }
        } else {
            left = true;
        }
    }
    for project in changed {
        let _ = app.emit("status-changed", &project);
    }
    left
}

/// `waiting_on_work`: sub-agents it spawned are still working, or it waits on a
/// background shell, which draws nothing. `goes_on` is asked only of a working
/// entry gone quiet: whether its turn is still going, by more than the pane.
fn is_stale(
    sess: Option<&PtySession>,
    entry: &StatusEntry,
    waiting_on_work: bool,
    now: i64,
    goes_on: impl FnOnce() -> bool,
) -> bool {
    let Some(sess) = sess else {
        return true;
    };
    // A shell without job control keeps its jobs in its own group, and `exec
    // claude` leaves no shell at all, so only an agent outside that group is gone.
    if sess.shell_at_prompt() == Some(true) && !sess.holds_terminal(entry.reporter_pid) {
        return true;
    }
    entry.value == STATUS_RUNNING
        && !waiting_on_work
        && !sess.output_paused()
        && silent(entry, sess.last_output(), now, goes_on)
}

/// Whether a working entry has drawn nothing for longer than it goes between
/// frames.
fn gone_quiet(entry: &StatusEntry, last_output: i64, now: i64) -> bool {
    let heard = last_output.max(entry.timestamp).max(entry.reported_at);
    entry.value == STATUS_RUNNING && now - heard >= QUIET_MS
}

/// What the agent's own hook would report of a turn that died on an error.
fn errored(running: &StatusEntry) -> StatusEntry {
    StatusEntry {
        key: running.key.clone(),
        value: STATUS_ERROR.into(),
        icon: "warning".into(),
        color: "#ef4444".into(),
        timestamp: now_millis(),
        pane_id: running.pane_id.clone(),
        reporter_pid: running.reporter_pid,
        ..Default::default()
    }
}

/// Whether a working entry has gone quiet for longer than it can while at work:
/// nothing drawn, and nothing reported, since.
fn silent(entry: &StatusEntry, last_output: i64, now: i64, goes_on: impl FnOnce() -> bool) -> bool {
    let quiet = now - last_output.max(entry.timestamp).max(entry.reported_at);
    if entry.tool || quiet >= TOOL_SILENCE_MS {
        return quiet >= TOOL_SILENCE_MS;
    }
    quiet >= SILENCE_MS && !goes_on()
}

#[cfg(test)]
mod tests {
    use super::*;

    // A turn stopped beside a background shell, then a Ctrl+C at the prompt
    // (⌘C on a selection in Claude sends one): the pane stayed quiet, the tab
    // went blank and its finish never came, while the shell ran on and woke
    // the session.
    #[test]
    fn a_ctrl_c_at_the_prompt_keeps_a_turn_paused_on_a_shell() {
        let (project, key) = ("at-shell-pause", "claude_code_s1");
        let running = StatusEntry {
            key: key.into(),
            value: STATUS_RUNNING.into(),
            ..Default::default()
        };
        let shell = crate::donehold::Why {
            waits: true,
            drawing: false,
        };
        crate::donehold::hold_for_test(project, key, shell);
        assert!(stops_agents(true, project, &running));
        crate::donehold::cancel(project, key);
        assert!(
            !stops_agents(true, project, &running),
            "a working turn is interrupted"
        );
    }

    #[test]
    fn interrupts_in_every_encoding() {
        for key in [&b"\x1b"[..], b"\x1b[27u"] {
            assert!(classify(key) == Some(Key::Interrupt), "{key:?}");
        }
        for key in [&b"\x03"[..], b"\x1b[99;5u"] {
            assert!(classify(key) == Some(Key::CtrlC), "{key:?}");
        }
    }

    // ⌘C on a selection in Claude scrolled away from its spinner, while the turn
    // thought: the pane then drew nothing, and the turn read as stopped.
    #[test]
    fn a_copy_in_the_agents_own_screen_is_no_turn_key() {
        assert!(pressed(b"\x03", true).is_none());
        assert!(pressed(b"\x03", false) == Some(Key::CtrlC));
        assert!(
            pressed(b"\x1b", true) == Some(Key::Interrupt),
            "only Ctrl+C copies"
        );
    }

    #[test]
    fn dialog_answers() {
        for key in [&b"\r"[..], b"1", b"9", b"\x1b[13u", b"\x1b[Z"] {
            assert!(classify(key) == Some(Key::Answer), "{key:?}");
        }
        // Claude's sandbox: "ctrl+x o this session · ctrl+x d deny".
        for key in [&b"\x18o"[..], b"\x18d", b"\x18"] {
            assert!(classify(key) == Some(Key::ClaudeChord), "{key:?}");
        }
        // As the chat picks an answer no number reaches (agent_dialog_input.rs).
        assert!(classify(b"\x1b[B\x1b[B\r") == Some(Key::Answer));
        assert!(classify(b"\x1b[A\r") == Some(Key::Answer));
        assert!(classify(b"\x1b[B\x1b[B").is_none());
        assert!(classify(b"\x1b[<0;12;5M") == Some(Key::Click));
        for key in [&b"y"[..], b"n", b"a"] {
            assert!(classify(key) == Some(Key::CodexAnswer), "{key:?}");
        }
    }

    fn every(from: i64, gap: i64, to: i64) -> Vec<i64> {
        (0..)
            .map(|i| from + i * gap)
            .take_while(|at| *at <= to)
            .collect()
    }

    // wl-w8b: a click in the pane during a Bash approval read as an answer, and
    // the bullet's 0.6 s blink as the agent back at work.
    #[test]
    fn a_blinking_dialog_is_not_work_resumed() {
        let since = 1_000;
        let now = since + WINDOW_MS;
        let blink = every(since + 60, 604, now);
        assert!(
            outcome(since, *blink.last().unwrap(), &blink, true, now).is_none(),
            "a blink"
        );
        let spinner = every(since + 60, 400, now);
        let drew = *spinner.last().unwrap();
        assert!(matches!(
            outcome(since, drew, &spinner, true, now),
            Some(Outcome::Resumed)
        ));
        assert!(matches!(
            outcome(since, since + 100, &[], true, since + 2_100),
            Some(Outcome::Ended)
        ));
        assert!(matches!(
            outcome(since, since + 29_900, &blink, true, since + GIVE_UP_MS),
            Some(Outcome::Unsure)
        ));
    }

    // wl-w9b: Enter on a background sub-agent's dialog, after which only the
    // 1 s footer drew: an answer, so work resumed at whatever pace.
    #[test]
    fn an_answer_followed_by_any_output_is_work_resumed() {
        let since = 1_000;
        let now = since + WINDOW_MS;
        let footer = every(since + 970, 1_000, now);
        assert!(matches!(
            outcome(since, *footer.last().unwrap(), &footer, false, now),
            Some(Outcome::Resumed)
        ));
    }

    // Text selected in Claude and copied with ⌘C, which reaches it as Ctrl+C:
    // the background agent worked on, its footer drawing as timed here, and
    // the tab read finished.
    #[test]
    fn a_ctrl_c_that_only_copied_leaves_the_footer_drawing() {
        let since = 1_000;
        let footer =
            [100, 300, 1_200, 1_300, 2_200, 2_300, 3_200, 3_300, 4_100].map(|at| since + at);
        for now in (since..=since + WINDOW_MS).step_by(50) {
            let drew = footer
                .iter()
                .copied()
                .filter(|at| *at <= now)
                .max()
                .unwrap_or(since);
            assert!(
                !matches!(
                    outcome(since, drew, &footer, false, now),
                    Some(Outcome::Ended)
                ),
                "at {now}"
            );
        }
        assert!(matches!(
            outcome(since, since + 4_100, &footer, false, since + 4_100),
            Some(Outcome::Resumed)
        ));
        // One that stopped the agent: the footer redrawn without it, then nothing.
        assert!(matches!(
            outcome(since, since + 800, &[], false, since + 800 + QUIET_MS),
            Some(Outcome::Ended)
        ));
    }

    #[test]
    fn a_working_pace_has_no_gap_of_half_a_second() {
        assert!(steady(&every(0, 450, 2_000), 2_000));
        assert!(!steady(&every(0, 600, 2_000), 2_000));
        assert!(!steady(&every(0, 300, 1_200), 2_000), "stopped drawing");
        assert!(!steady(&[], 2_000));
    }

    #[test]
    fn a_tool_call_may_run_quiet_for_longer() {
        let running = StatusEntry {
            value: STATUS_RUNNING.into(),
            timestamp: 0,
            reported_at: 50_000,
            ..Default::default()
        };
        assert!(
            !silent(&running, 10_000, 70_000, || false),
            "it reported 20 s ago"
        );
        assert!(silent(&running, 10_000, 80_000, || false));
        let tool = StatusEntry {
            tool: true,
            ..running
        };
        assert!(!silent(&tool, 10_000, 80_000, || false));
        assert!(silent(&tool, 10_000, 50_000 + TOOL_SILENCE_MS, || false));
    }

    // Issue #150: a fullscreen Claude scrolled away from its spinner, writing
    // one long answer, drew nothing and reported nothing for 40 s; the sweep
    // dropped its row until the next tool call brought it back.
    #[test]
    fn a_quiet_turn_its_transcript_shows_going_on_is_not_silent() {
        let running = StatusEntry {
            value: STATUS_RUNNING.into(),
            reported_at: 50_000,
            ..Default::default()
        };
        assert!(!silent(&running, 10_000, 90_000, || true));
        assert!(!silent(
            &running,
            10_000,
            50_000 + TOOL_SILENCE_MS - 1,
            || true
        ));
        assert!(
            silent(&running, 10_000, 50_000 + TOOL_SILENCE_MS, || true),
            "capped like a tool call"
        );
        assert!(
            silent(&running, 10_000, 90_000, || false),
            "a turn that ended goes quiet"
        );
        let mut asked = false;
        assert!(!silent(&running, 10_000, 60_000, || {
            asked = true;
            true
        }));
        assert!(
            !asked,
            "the transcript is read only once the pane has gone quiet"
        );
    }

    #[test]
    fn work_resumed_after_an_answer_keeps_who_reported_it() {
        let asked = StatusEntry {
            reporter_pid: 42,
            ..waiting("claude_code_s1")
        };
        assert_eq!(running(&asked).reporter_pid, 42);
    }

    #[test]
    fn a_question_form_takes_more_than_one_answer() {
        let form = StatusEntry {
            form: true,
            ..waiting("claude_code_s1")
        };
        for key in [Key::Answer, Key::Click, Key::Interrupt] {
            assert!(concerns(key, &form));
        }
        assert!(
            !form_over(&Outcome::Ended, || true, || false),
            "the next question is up"
        );
        assert!(
            !form_over(&Outcome::Ended, || false, || false),
            "its answers are on their way"
        );
        assert!(!form_over(&Outcome::Resumed, || false, || true));
        assert!(form_over(&Outcome::Ended, || false, || true), "Cancel");
    }

    // An MCP dialog whose agent died can't end by its hooks: Esc is the way out.
    #[test]
    fn an_mcp_dialog_still_takes_an_interrupt() {
        let held = StatusEntry {
            held: true,
            ..waiting("claude_code_s1")
        };
        assert!(concerns(Key::Interrupt, &held) && concerns(Key::CtrlC, &held));
        assert!(!concerns(Key::Answer, &held));
    }

    #[test]
    fn a_click_that_focused_the_pane_answers_nothing() {
        took_focus("t-focus", 1_000);
        assert!(focusing_click("t-focus", 1_200));
        assert!(!focusing_click("t-focus", 1_000 + FOCUS_CLICK_MS));
        assert!(!focusing_click("t-other", 1_200));
    }

    fn waiting(key: &str) -> StatusEntry {
        StatusEntry {
            key: key.into(),
            value: STATUS_WAITING.into(),
            ..Default::default()
        }
    }

    #[test]
    fn a_held_wait_is_left_to_its_hooks() {
        let held = StatusEntry {
            held: true,
            ..waiting("claude_code_s1")
        };
        assert!(!concerns(Key::Answer, &held));
        assert!(!concerns(Key::Click, &held));
    }

    // Typing "yellow" into a Claude dialog's text field must not read as an answer.
    #[test]
    fn approval_letters_answer_only_codex() {
        assert!(concerns(Key::CodexAnswer, &waiting("codex_pane-1")));
        assert!(!concerns(Key::CodexAnswer, &waiting("claude_code_s1")));
        assert!(concerns(Key::Answer, &waiting("claude_code_s1")));
    }

    // Ctrl+X opens OpenCode's key menu, with its question still up.
    #[test]
    fn the_sandbox_chords_answer_only_claude() {
        assert!(concerns(Key::ClaudeChord, &waiting("claude_code_s1")));
        assert!(!concerns(Key::ClaudeChord, &waiting("opencode_s1")));
        assert!(!concerns(Key::ClaudeChord, &waiting("codex_pane-1")));
    }

    // Claude Code turns on mouse motion and focus reporting, so a pointer resting
    // on a waiting tab sends a stream of these; none of them answers anything.
    #[test]
    fn reports_and_typing_are_not_turn_keys() {
        for input in [
            &b"\x1b[<35;12;5M"[..],
            b"\x1b[<0;12;5m",
            b"\x1b[I",
            b"\x1b[O",
            b"0",
            b"hello",
            b"\x1b[A",
            b"fix the bug\r",
        ] {
            assert!(classify(input).is_none(), "{input:?}");
        }
    }
}
