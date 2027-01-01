// PTY subsystem — port of desktop/pty.go onto portable-pty. Phase 3 covers
// LOCAL terminals end-to-end: spawn, output streaming with high/low-watermark
// flow control, the hex-encoded input workaround, resize, stop, and exit.
// Remote (ssh) terminals need the SSH-argv port and are a later sub-phase;
// start_* reject remote projects with a clear error for now.
//
// portable-pty's master/writer/child are blocking and not meant to cross
// .await, so the reader uses two std threads (read -> bounded channel ->
// flush) mirroring pty.go's two goroutines, and commands are sync fns.
use crate::config;
use crate::ignoredhost::str_arg;
use crate::rt::AppHandle;
use portable_pty::{Child, CommandBuilder, MasterPty, PtySize};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::io::{Read, Write};
use std::sync::atomic::{AtomicBool, AtomicI64, AtomicU16, AtomicU64, Ordering};
use std::sync::mpsc::{sync_channel, Receiver, RecvTimeoutError, SyncSender};
use std::sync::{Arc, Condvar, Mutex, RwLock};
use std::time::Duration;
use tauri::{Emitter, Manager, State};

#[path = "ptyhost.rs"]
mod host;
pub(crate) use host::{
    adopt_hosted, hide_main_terminals, hide_terminal, is_hosted, keep_quick, open_pty,
    show_terminal, Io,
};
use host::{host_meta, register, replay, Terminal};

// Constants mirror pty.go exactly (watermarks count UTF-8 runes, not bytes).
const HEX_MARKER: &str = "\u{0}HEX:"; // null + "HEX:" (pty.go:23)
const HIGH_WATERMARK: i64 = 100_000; // pause when unacked > this (pty.go:28)
const LOW_WATERMARK: i64 = 5_000; // resume when unacked < this (pty.go:29)
const READ_BUF: usize = 16_384;
const FLUSH_SIZE: usize = 32_768;
const FLUSH_MS: u64 = 4;
const PENDING_CAP: usize = 65_536;
/// The most recent output a reattached terminal replays onto its new screen.
const REPLAY_CAP: usize = 256 * 1024;
/// Cursor sets this for the hooks it runs, and lpm's Claude hooks step aside for
/// Cursor's own when they see it (hooks/claude.rs): inherited from whatever
/// launched the app, it would switch off every Claude hook in every terminal.
const CURSOR_VERSION: &str = "CURSOR_VERSION";

struct FlowState {
    unacked: i64,
    paused: bool,
}

/// What the reader hands the flush thread.
enum Feed {
    Bytes(Vec<u8>),
    End,
    /// A window has a fresh screen for this terminal: rebuild it from the
    /// recent output, then show it everything from there on.
    Replay,
    /// A window's new pane now hears this terminal, already showing: what was
    /// sent before that reached no pane, so none will ack it, and the first pane
    /// of a new terminal is sent it again.
    Heard,
}

pub struct PtySession {
    pub id: String,
    pub remote: bool,
    // SSH settings for remote panes (None when local) — used by terminal upload
    // (scp). Mirrors Go's sess.ssh; the id "project-N" isn't reversibly parseable
    // to a project, so we stash it at spawn rather than re-resolving.
    pub ssh: Option<config::SshSettings>,
    // Owning project + its declared service ports — for the remote port sniffer
    // (flush() scans output for localhost URLs to auto-forward / suggest). The
    // project changes when the tab is moved to another one (move_terminal).
    project_name: RwLock<String>,
    pub declared: HashSet<u16>,
    /// The Claude account this terminal's shell was started for (`default` for
    /// the main login); None for remote panes and the login pane.
    pub claude_account: Option<String>,
    /// The same for Codex.
    pub codex_account: Option<String>,
    writer: Mutex<Box<dyn Write + Send>>,
    // None only on Windows, once the shell has exited and the pseudoconsole
    // was closed to give the reader its EOF (see `close_on_exit`).
    master: Mutex<Option<Box<dyn MasterPty + Send>>>,
    child: Mutex<Box<dyn Child + Send + Sync>>,
    // flow (Mutex) + resume (Condvar) == Go mu+cond; closed (RwLock) == Go
    // closeMu+closed. Kept separate so a write/resize never blocks the reader's
    // flow-control wait and vice versa.
    flow: Mutex<FlowState>,
    resume: Condvar,
    closed: RwLock<bool>,
    // Last geometry pushed to the PTY. The owner window is the sole resizer, but
    // a remote mirror (mobile app) has no other way to learn the size it must
    // render at, so we cache cols/rows here and update them on every resize.
    cols: AtomicU16,
    rows: AtomicU16,
    /// When the pane last drew anything (unix millis) — how agentturn.rs tells a
    /// working agent, which animates, from one that stopped without a hook.
    last_output: AtomicI64,
    /// When the pane drew its last few chunks, oldest first: how fast it draws
    /// tells a working agent from a dialog that only blinks.
    recent_output: Mutex<std::collections::VecDeque<i64>>,
    pub(crate) command_marks: Mutex<crate::cmdmarks::Scanner>,
    /// Whether ssh is past its login. Read for remote panes only.
    sign_in: Mutex<crate::sshsignin::Watch>,
    /// Run by the terminal host (termhost.rs), so it outlives this app.
    pub hosted: bool,
    /// The quick terminal's shell: it ends with the app, as no window would come
    /// back to it, until it is kept as a tab.
    quick: AtomicBool,
    /// Whether the windows are sent its output. An adopted terminal's is held
    /// back until its pane has a screen to replay onto.
    shown: AtomicBool,
    opening: Mutex<crate::ptyopening::Opening>,
    feed: SyncSender<Feed>,
}

/// How many of a pane's latest output times are kept.
const RECENT_OUTPUTS: usize = 16;

impl PtySession {
    pub fn project(&self) -> String {
        self.project_name.read().unwrap().clone()
    }

    /// Whether it goes on running, with what it runs, once the app has quit.
    pub fn outlives_app(&self) -> bool {
        self.hosted && !self.quick.load(Ordering::Relaxed)
    }

    pub fn last_output(&self) -> i64 {
        self.last_output.load(Ordering::Relaxed)
    }

    /// When the pane drew each of its latest chunks of output from `since` on.
    pub fn outputs_since(&self, since: i64) -> Vec<i64> {
        self.recent_output
            .lock()
            .unwrap()
            .iter()
            .copied()
            .filter(|at| *at >= since)
            .collect()
    }

    fn drew(&self, at: i64) {
        self.last_output.store(at, Ordering::Relaxed);
        let mut recent = self.recent_output.lock().unwrap();
        if recent.len() == RECENT_OUTPUTS {
            recent.pop_front();
        }
        recent.push_back(at);
    }

    /// Whether the reader is holding off until the window catches up. Output
    /// stops reaching `last_output` then, however busy the program is.
    pub fn output_paused(&self) -> bool {
        self.flow.lock().unwrap().paused
    }

    /// Whether the pane's shell is back at its prompt, with no job in front of
    /// it. None where that can't be told cheaply: a remote pane, whose jobs run
    /// on another machine, and Windows, which has no foreground process group.
    pub fn shell_at_prompt(&self) -> Option<bool> {
        if self.remote {
            return None;
        }
        #[cfg(unix)]
        {
            let shell = self.child.lock().unwrap().process_id()? as i32;
            let leader = self
                .master
                .lock()
                .unwrap()
                .as_ref()?
                .process_group_leader()
                .filter(|p| *p > 0)?;
            Some(leader == shell)
        }
        #[cfg(windows)]
        None
    }

    /// `shell_at_prompt`, where it's worth looking at every process: that is how
    /// it's told on Windows (shellprompt.rs).
    pub fn shell_at_prompt_now(&self) -> Option<bool> {
        let told = self.shell_at_prompt();
        #[cfg(windows)]
        let told = told
            .or_else(|| {
                let shell = self
                    .child
                    .lock()
                    .unwrap()
                    .process_id()
                    .filter(|_| !self.remote)?;
                crate::shellprompt::at_prompt_now(shell)
            })
            .or_else(|| crate::wslprompt::foreground(&self.id).map(|f| f.at_prompt));
        told
    }

    /// Whether `pid` is in the job holding the terminal. Windows has no such job.
    pub fn holds_terminal(&self, pid: i32) -> bool {
        #[cfg(unix)]
        {
            let holder = self
                .master
                .lock()
                .unwrap()
                .as_ref()
                .and_then(|m| m.process_group_leader());
            pid > 0 && holder.is_some_and(|group| crate::osproc::group_of(pid) == Some(group))
        }
        #[cfg(windows)]
        {
            let _ = pid;
            false
        }
    }

    /// Those showing it elsewhere are told after the size is stored, so one
    /// attaching at the same moment reads it in its seed if the message misses it.
    fn resize_pty(&self, app: &AppHandle, cols: u16, rows: u16) -> Result<(), String> {
        if *self.closed.read().unwrap() {
            return Err(format!("terminal closed: {}", self.id));
        }
        {
            let master = self.master.lock().unwrap();
            let master = master
                .as_ref()
                .ok_or_else(|| format!("terminal closed: {}", self.id))?;
            master
                .resize(PtySize {
                    rows,
                    cols,
                    pixel_width: 0,
                    pixel_height: 0,
                })
                .map_err(|e| e.to_string())?;
        }
        let was = (
            self.cols.swap(cols, Ordering::Relaxed),
            self.rows.swap(rows, Ordering::Relaxed),
        );
        if was != (cols, rows) {
            crate::peer::ptysize::resized(app, &self.id, cols, rows);
            crate::remote::push_size(app, &self.id, cols, rows);
        }
        Ok(())
    }
}

/// ConPTY keeps its output pipe open after the shell exits, so the reader
/// would wait forever for an EOF that only closing the pseudoconsole sends.
#[cfg(windows)]
fn close_on_exit(sess: &Arc<PtySession>) {
    if sess.hosted {
        return;
    }
    let Some(pid) = sess.child.lock().unwrap().process_id() else {
        return;
    };
    let sess = sess.clone();
    crate::procwin::on_exit(pid, move || {
        let master = sess.master.lock().unwrap().take();
        drop(master);
    });
}

type SessionMap = Arc<Mutex<HashMap<String, Arc<PtySession>>>>;

pub struct PtyState {
    pub sessions: SessionMap,
    pub counter: AtomicU64,
}

impl Default for PtyState {
    fn default() -> Self {
        Self {
            sessions: Arc::new(Mutex::new(HashMap::new())),
            counter: AtomicU64::new(first_serial()),
        }
    }
}

impl PtyState {
    fn next_serial(&self) -> u64 {
        self.counter.fetch_add(1, Ordering::SeqCst) + 1
    }
}

/// Ids start from the clock rather than zero because they outlive the process
/// that minted them: a peer Mac and restored tabs hold on to them across a
/// restart, and a counter from zero handed the same ids straight out again —
/// so a stale tab could silently bind to an unrelated new terminal.
fn first_serial() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map_or(0, |d| d.as_millis() as u64)
}

#[derive(Serialize)]
pub struct TerminalLaunch {
    pub id: String,
    #[serde(rename = "startCmd")]
    pub start_cmd: String,
    #[serde(rename = "resumeCmd", skip_serializing_if = "String::is_empty")]
    pub resume_cmd: String,
}

/// True when the project still has at least one open terminal — used to refuse
/// moving a project's folder out from under a live shell or agent.
pub fn project_has_live_sessions(state: &PtyState, project_name: &str) -> bool {
    state
        .sessions
        .lock()
        .unwrap()
        .values()
        .any(|s| s.project() == project_name && !*s.closed.read().unwrap())
}

/// The lines the project's open terminals are running, for shells that say.
pub fn running_lines(state: &PtyState, project_name: &str) -> Vec<String> {
    state
        .sessions
        .lock()
        .unwrap()
        .values()
        .filter(|s| s.project() == project_name && !*s.closed.read().unwrap())
        .filter_map(|s| {
            let marks = s.command_marks.lock().unwrap();
            marks.running().map(str::to_string)
        })
        .collect()
}

/// The project a live terminal belongs to now; it moves with its tab.
pub fn project_of(state: &PtyState, id: &str) -> Option<String> {
    state.sessions.lock().unwrap().get(id).map(|s| s.project())
}

/// Hands a live local terminal to another project, returning the one it left.
/// Its shell keeps running where it is; what it reports from now on is filed
/// under the new project.
pub fn move_to_project(state: &PtyState, id: &str, to: &str) -> Result<String, String> {
    let sess = session(state, id).ok_or("That terminal isn't running.")?;
    if sess.remote {
        return Err("A terminal on a remote host can't move to another project.".into());
    }
    let left = std::mem::replace(&mut *sess.project_name.write().unwrap(), to.to_string());
    if sess.hosted {
        crate::termhosted::set_meta(id, &host_meta(&sess));
    }
    Ok(left)
}

/// True when a pane id maps to a live PTY session. Guards the status socket:
/// hook frames are delivered async, so one can arrive after its pane was
/// closed — storing it would orphan a badge nothing can ever clear.
pub fn session_exists(state: &PtyState, id: &str) -> bool {
    state.sessions.lock().unwrap().contains_key(id)
}

/// The shell pid of a LOCAL pane — the root every process the tab runs sits
/// under, which is what tells the tab's own agent apart from one it launched
/// (agentnest.rs). None for a remote pane: the child here is the ssh client,
/// and the agent reporting lives in another machine's process table.
pub fn local_session_pid(state: &PtyState, id: &str) -> Option<i32> {
    let sess = state.sessions.lock().unwrap().get(id).cloned()?;
    if sess.remote {
        return None;
    }
    let pid = sess.child.lock().unwrap().process_id();
    pid.map(|p| p as i32)
}

/// Whether a terminal's own shell is at its prompt, so what's typed runs as a
/// command. None when that can't be told.
#[tauri::command(async)]
pub fn terminal_at_prompt(state: State<'_, PtyState>, id: String) -> Option<bool> {
    lookup(&state, &id).ok()?.shell_at_prompt_now()
}

/// What runs in a terminal's foreground right now: the job holding its tty, or
/// the shell itself at its prompt. Empty when that can't be told: an unknown
/// terminal, or a remote pane whose jobs run on another machine.
#[tauri::command(async)]
pub fn terminal_foreground_command(state: State<'_, PtyState>, id: String) -> String {
    let Ok(sess) = lookup(&state, &id) else {
        return String::new();
    };
    if sess.remote {
        return String::new();
    }
    #[cfg(unix)]
    let leader = sess
        .master
        .lock()
        .unwrap()
        .as_ref()
        .and_then(|m| m.process_group_leader())
        .filter(|p| *p > 0);
    // No tty foreground group on Windows: the job is found from the shell's
    // console (shellprompt.rs), or inside the distro for a WSL terminal.
    #[cfg(windows)]
    if let Some(told) = crate::wslprompt::foreground(&sess.id) {
        return told.command;
    }
    #[cfg(windows)]
    let leader = sess
        .child
        .lock()
        .unwrap()
        .process_id()
        .map(|shell| crate::shellprompt::foreground_now(shell) as i32);
    let Some(pid) = leader else {
        return String::new();
    };
    crate::procinfo::commands(&[pid])
        .remove(&pid)
        .unwrap_or_default()
}

/// The process group holding a local terminal's tty: the agent, while one runs.
#[cfg(unix)]
pub(crate) fn foreground_leader(sess: &PtySession) -> Option<i32> {
    if sess.remote {
        return None;
    }
    sess.master
        .lock()
        .unwrap()
        .as_ref()
        .and_then(|m| m.process_group_leader())
        .filter(|p| *p > 0)
}

fn lookup(state: &State<'_, PtyState>, id: &str) -> Result<Arc<PtySession>, String> {
    state
        .sessions
        .lock()
        .unwrap()
        .get(id)
        .cloned()
        .ok_or_else(|| format!("terminal not found: {id}"))
}

fn add_unacked(sess: &Arc<PtySession>, n: i64) {
    let mut f = sess.flow.lock().unwrap();
    f.unacked += n;
    if !f.paused && f.unacked > HIGH_WATERMARK {
        f.paused = true;
    }
}

/// Length of a multibyte UTF-8 sequence that the end of `bytes` cuts short.
/// Reads and flushes split output at arbitrary byte offsets, so a character
/// straddling two chunks would otherwise decode as U+FFFD once per fragment;
/// the fragment is held back until the next chunk completes it.
fn incomplete_utf8_tail(bytes: &[u8]) -> usize {
    for back in 1..=bytes.len().min(3) {
        let byte = bytes[bytes.len() - back];
        if byte & 0xC0 == 0x80 {
            continue;
        }
        let width = match byte {
            0xF0..=0xF7 => 4,
            0xE0..=0xEF => 3,
            0xC0..=0xDF => 2,
            _ => 1,
        };
        return if width > back { back } else { 0 };
    }
    0
}

/// Emit every complete character in `pending`; a trailing partial one stays
/// buffered for the next chunk.
fn flush(pending: &mut Vec<u8>, app: &AppHandle, sess: &Arc<PtySession>) {
    let complete = pending.len() - incomplete_utf8_tail(pending);
    emit_output(&pending[..complete], app, sess);
    pending.drain(..complete);
}

/// Emit everything, including a partial trailing character that can no longer
/// be completed because the pty has hit EOF.
fn flush_all(pending: &mut Vec<u8>, app: &AppHandle, sess: &Arc<PtySession>) {
    emit_output(pending, app, sess);
    pending.clear();
}

fn emit_output(bytes: &[u8], app: &AppHandle, sess: &Arc<PtySession>) {
    if bytes.is_empty() {
        return;
    }
    // from_utf8_lossy == strings.ToValidUTF8(..., "\u{FFFD}"): invalid byte runs
    // become U+FFFD.
    let text = String::from_utf8_lossy(bytes).into_owned();
    if sess.remote {
        sess.sign_in.lock().unwrap().feed(&text);
    }
    if sess.shown.load(Ordering::Acquire) {
        sess.opening.lock().unwrap().add(&text);
        // Counted before it is sent: a page that acks first finds no count to
        // take its ack from, and the part dropped holds the terminal back for good.
        add_unacked(sess, text.chars().count() as i64); // RuneCountInString — MUST be runes
        let _ = app.emit(&format!("pty-output-{}", sess.id), &text);
    }
    // Mirror the same chunk to any connected mobile client (no-op when the
    // remote server is off). Kept off the emit/ack path so it can never stall
    // the reader — it only appends to a bounded ring + non-blocking client queues.
    let project = sess.project();
    let size = (
        sess.cols.load(Ordering::Relaxed),
        sess.rows.load(Ordering::Relaxed),
    );
    crate::remote::tee_output(app, &sess.id, &project, &text, size);
    // Same chunk to any connected peer Mac (separate hub + ring; no-op when the
    // peer host server is off). Mobile behavior above is untouched.
    crate::peer::tee_output(app, &sess.id, &project, &text);
    // Remote panes: sniff localhost URLs in output to auto-forward declared
    // ports / surface undeclared ones (port poller's no-poll-needed path).
    if sess.remote {
        crate::portforward::sniff_pane_output(app, &project, &sess.declared, &text);
    } else {
        let (marks, names) = {
            let mut scanner = sess.command_marks.lock().unwrap();
            let marks = scanner.scan(app, &sess.id, &text);
            (marks, scanner.names_commands())
        };
        crate::termrun::output(app, sess, &marks, names);
    }
}

fn spawn_io_threads(
    app: AppHandle,
    sess: Arc<PtySession>,
    sessions: SessionMap,
    reader: Box<dyn Read + Send>,
    rx: Receiver<Feed>,
    offset: u64,
) {
    let tx = sess.feed.clone();

    // Inner read thread: blocking read() -> channel. Pauses BETWEEN reads when
    // backpressured (so one buffer can always be produced first, like Go).
    {
        let sess = sess.clone();
        std::thread::spawn(move || {
            let mut reader = reader;
            let mut buf = vec![0u8; READ_BUF];
            #[cfg(windows)]
            let mut handshake = crate::conptyreply::Handshake::default();
            loop {
                match reader.read(&mut buf) {
                    Ok(0) | Err(_) => {
                        let _ = tx.send(Feed::End);
                        return;
                    }
                    Ok(n) => {
                        sess.drew(crate::status::now_millis());
                        #[cfg(windows)]
                        let chunk = if sess.hosted {
                            buf[..n].to_vec()
                        } else {
                            handshake.answer(&buf[..n], &sess.writer)
                        };
                        #[cfg(not(windows))]
                        let chunk = buf[..n].to_vec();
                        if tx.send(Feed::Bytes(chunk)).is_err() {
                            return;
                        }
                        let mut f = sess.flow.lock().unwrap();
                        while f.paused {
                            f = sess.resume.wait(f).unwrap();
                        }
                    }
                }
            }
        });
    }

    // Flush thread: accumulate, flush on >=32KB or after 4ms idle (recv_timeout
    // collapses Go's one-shot timer). The timer is armed only while a flush is
    // owed — new bytes since the last flush — so an idle pane blocks in recv()
    // rather than waking 250x/s to no-op; that cost is per-pane and dominates
    // the app's idle wakeups. A held partial character alone owes nothing: it
    // can only be completed by more input, which recv() delivers. On EOF, wait
    // the child and emit exit.
    std::thread::spawn(move || {
        let mut pending: Vec<u8> = Vec::with_capacity(PENDING_CAP);
        let mut flush_owed = false;
        // The stream offset just past everything taken from the reader.
        let mut read_to = offset;
        let mut early = crate::ptyended::Early::default();
        loop {
            let next = if flush_owed {
                rx.recv_timeout(Duration::from_millis(FLUSH_MS))
            } else {
                rx.recv().map_err(|_| RecvTimeoutError::Disconnected)
            };
            match next {
                Ok(Feed::Bytes(chunk)) => {
                    read_to += chunk.len() as u64;
                    early.add(&chunk);
                    pending.extend_from_slice(&chunk);
                    flush_owed = true;
                    if pending.len() >= FLUSH_SIZE {
                        flush(&mut pending, &app, &sess);
                        flush_owed = false;
                    }
                }
                Ok(Feed::Replay) => {
                    flush(&mut pending, &app, &sess);
                    flush_owed = !pending.is_empty();
                    replay(&app, &sess, read_to - pending.len() as u64);
                }
                Ok(Feed::Heard) => host::heard(&app, &sess),
                Ok(Feed::End) | Err(RecvTimeoutError::Disconnected) => {
                    flush_all(&mut pending, &app, &sess);
                    break;
                }
                Err(RecvTimeoutError::Timeout) => {
                    flush(&mut pending, &app, &sess);
                    flush_owed = false;
                }
            }
        }
        let code = sess
            .child
            .lock()
            .unwrap()
            .wait()
            .map(|s| reported_exit_code(s.exit_code(), sess.remote, cfg!(windows)))
            .unwrap_or(0);
        crate::ptyended::note(&sess.id, code, sess.remote, &early);
        let _ = app.emit(&format!("pty-exit-{}", sess.id), code);
        crate::remote::tee_exit(&app, &sess.id, code);
        crate::typinghere::forget(&sess.id);
        crate::termrun::exited(&app, &sess, *sess.closed.read().unwrap());
        // Out of the map before peers are told: a peer subscribing right now is
        // then either told of the exit or finds no terminal (peer::ring_attach).
        sessions.lock().unwrap().remove(&sess.id);
        crate::peer::tee_exit(&app, &sess.id, code);
        // Its tab can stay, but phones list running terminals only.
        let _ = app.emit(crate::remote::TERMINALS_CHANGED_EVENT, sess.project());
    });
}

/// The exit code a pane reports. OpenSSH's client returns -1 when the
/// connection drops; Unix keeps the low byte, 255, which is what the UI
/// reconnects on, while Windows reports all 32 bits.
fn reported_exit_code(code: u32, remote: bool, windows: bool) -> i32 {
    if windows && remote && code == u32::MAX {
        255
    } else {
        code as i32
    }
}

/// Replace every character Tauri disallows in an event name with `_`. Mirrors
/// tauri's own predicate (alphanumeric or `-` `/` `:` `_`); `/` and `:` are
/// dropped too so the result reads cleanly as an id segment.
fn event_safe(s: &str) -> String {
    s.chars()
        .map(|c| {
            if c.is_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '_'
            }
        })
        .collect()
}

/// A Finder-launched app inherits no locale, so its PTYs would too. Any child
/// that pipes text through `pbcopy` (Claude Code's copyOnSelect copies its
/// selection that way) then decodes stdin as Mac Roman and mangles multi-byte
/// text. True when none of the standard locale vars are set, so we can seed a
/// UTF-8 default — same fallback Terminal.app applies, mirrors the LC_CTYPE
/// override in clipboard.rs. Any inherited locale is left untouched. Callers
/// seed on Unix only: MSYS already defaults to C.UTF-8 and has no bare `UTF-8`.
pub(crate) fn env_lacks_locale<I: IntoIterator<Item = (String, String)>>(vars: I) -> bool {
    !vars
        .into_iter()
        .any(|(k, _)| k == "LANG" || k == "LC_ALL" || k == "LC_CTYPE")
}

use crate::sys::require_login_shell;

/// The accounts a terminal's agents run as; None for remote panes and the login
/// pane.
#[derive(Clone, Default)]
struct Accounts {
    claude: Option<String>,
    codex: Option<String>,
}

/// Project-level launch inputs resolved once per spawn: root dir, ssh (Some
/// only when remote), and the Claude and Codex accounts (applied to local
/// terminals only — an account's folder is a local path).
struct SpawnTarget {
    root: String,
    ssh: Option<config::SshSettings>,
    claude_env: config::ClaudeEnv,
    /// The folder of the Codex account it runs as, when that isn't the main one.
    codex_home: Option<String>,
    accounts: Accounts,
    /// A plain terminal's chosen shell (shells.rs); None is the login shell.
    shell: Option<crate::shells::Shell>,
    /// Run by the terminal host while the setting has it keep terminals running.
    keep: bool,
    /// The quick terminal's shell (`PtySession::quick`).
    quick: bool,
}

fn start_internal(
    app: &AppHandle,
    state: &State<'_, PtyState>,
    project_name: &str,
    target: &SpawnTarget,
    raw_cwd: &str,
    extra_env: &BTreeMap<String, String>,
) -> Result<String, String> {
    let n = state.next_serial();
    // The id is embedded in Tauri event names (pty-output-<id>, pty-exit-<id>),
    // which only permit alphanumerics and `-` `/` `:` `_`. A raw project name
    // with a space or dot (e.g. "My app") would make emit/listen silently fail
    // and the terminal render blank, so sanitize it; the global counter keeps
    // the id unique regardless.
    let id = format!("{}-{n}", event_safe(project_name));
    let root = target.root.as_str();
    let ssh = target.ssh.as_ref();
    crate::project_folder::ensure(root, ssh.is_some())?;
    let env = crate::envsecret::for_terminal(extra_env, crate::envhand::Place::of(root, ssh))?;

    let mut builder;
    if let Some(ssh) = ssh {
        // REMOTE: ssh -t ... bash -ilc 'cd <dir> && export ... && exec "$SHELL" -l'.
        // termenv is forced (ssh doesn't forward it); extra_env is baked into
        // the remote script, NOT the local ssh process env. raw_cwd stays
        // project-relative so join_remote_dir/quote_remote_path can expand ~.
        config::ensure_ssh_control_dir()?;
        let mut remote_env: BTreeMap<String, String> = crate::termenv::over_ssh().collect();
        // Baked into the remote script so the agent hooks running on the host can
        // report status back (LPM_* on the local ssh client below is never
        // forwarded). LPM_SOCKET_PATH must resolve to an absolute REMOTE path, so
        // it goes through an inner export whose $HOME the remote login shell
        // expands — no blocking home lookup on this (UI-thread) spawn. The
        // matching `ssh -R` forward + remote hook install run on their own threads.
        remote_env.insert("LPM_PROJECT_NAME".into(), project_name.to_string());
        remote_env.insert("LPM_PANE_ID".into(), id.clone());
        for (k, v) in &env.plain {
            remote_env.insert(k.clone(), v.clone());
        }
        let inner = format!("{}{}", env.start, crate::statusfwd::remote_inner_cmd());
        let argv = config::ssh_command_argv(ssh, raw_cwd, &remote_env, &inner);
        // Ahead of the calls below, which log in too unless they find this pane at it.
        let joins = crate::sshjoin::enter(ssh);
        crate::statusfwd::ensure_status_forward(app, ssh);
        crate::hooks::install_remote_agent_hooks_once(ssh);
        // Same terms as the hooks above: the agent about to start here reads the
        // REMOTE skill dirs, which nothing else in lpm ever writes to.
        crate::skill_install_remote::install_remote_agent_skills_once(ssh);
        builder = CommandBuilder::new(&argv[0]);
        if joins {
            // ssh takes the first value it is given. With "auto" it would offer a
            // connection of its own to share and complain that there is one already.
            builder.args(["-o", "ControlMaster=no"]);
        }
        for a in &argv[1..] {
            builder.arg(a);
        }
        builder.cwd(config::remote_local_spawn_dir(root)); // LOCAL cwd for ssh client
        for (k, v) in std::env::vars() {
            builder.env(k, v);
        }
        // The app may itself descend from a tmux pane (a dev run launched from
        // one), but these terminals are not tmux panes —
        // a leaked TMUX makes TUIs like Claude Code disable their mouse UX.
        builder.env_remove("TMUX");
        builder.env_remove("TMUX_PANE");
        builder.env_remove(CURSOR_VERSION);
        #[cfg(target_os = "linux")]
        if let Some(key) = crate::webengine::app_only_env() {
            builder.env_remove(key);
        }
        crate::termenv::apply(&mut builder);
        builder.env(
            "LPM_SOCKET_PATH",
            crate::socketsrv::serving(&config::socket_path()),
        );
        builder.env("LPM_PROJECT_NAME", project_name);
        builder.env("LPM_PANE_ID", &id);
    } else {
        let dir = config::resolve_cwd(root, raw_cwd);
        if dir.is_empty() {
            return Err("project has no root directory".into());
        }
        // A WSL project's terminals and agents run inside its distro.
        #[cfg(windows)]
        if let Some(wsl) = crate::wsl::parse(&dir).filter(|_| target.shell.is_none()) {
            let builder = crate::wslterm::builder(app, &wsl, project_name, &id, &env);
            return spawn(
                app,
                state,
                id,
                project_name,
                None,
                Accounts::default(),
                builder,
                target.life(),
            );
        }
        let shell = match &target.shell {
            Some(chosen) => {
                builder = CommandBuilder::new(&chosen.program);
                builder.args(&chosen.args);
                chosen.program.to_string_lossy().into_owned()
            }
            None => {
                let shell = require_login_shell()?;
                builder = CommandBuilder::new(&shell);
                // login shell, matches Go exec.Command(shell, "-l")
                for arg in crate::shellpath::login_args() {
                    builder.arg(arg);
                }
                shell
            }
        };
        builder.cwd(&dir);
        // MSYS's login profile otherwise starts every shell in $HOME.
        #[cfg(windows)]
        builder.env("CHERE_INVOKING", "1");
        // Inherit the full parent env (== Go os.Environ()); CommandBuilder otherwise
        // passes only what we set, which would drop PATH and break the shell.
        if cfg!(unix) && env_lacks_locale(std::env::vars()) {
            builder.env("LC_CTYPE", "UTF-8");
        }
        for (k, v) in std::env::vars() {
            builder.env(k, v);
        }
        // The app may itself descend from a tmux pane (a dev run launched from
        // one), but these terminals are not tmux panes —
        // a leaked TMUX makes TUIs like Claude Code disable their mouse UX.
        builder.env_remove("TMUX");
        builder.env_remove("TMUX_PANE");
        builder.env_remove(CURSOR_VERSION);
        #[cfg(target_os = "linux")]
        if let Some(key) = crate::webengine::app_only_env() {
            builder.env_remove(key);
        }
        crate::termenv::apply(&mut builder);
        builder.env(
            "LPM_SOCKET_PATH",
            crate::socketsrv::serving(&config::socket_path()),
        );
        builder.env("LPM_PROJECT_NAME", project_name);
        builder.env("LPM_PANE_ID", &id);
        crate::shellwrap::apply(&mut builder, &shell);
        crate::hooks::refresh_agent_hooks();
        // Where the lpm-memory skill saves and recalls work sessions. Resolved
        // here because a duplicate shares its original's folder, which the agent
        // can't derive from the project name or the cwd. Not set for remote
        // terminals: the path is Mac-local and session memory is too.
        if let Ok(dir) = crate::session_memory_scope::memory_dir(project_name) {
            builder.env("LPM_MEMORY_DIR", dir);
        }
        // The project family's agent browser, on a loopback port of this machine.
        if let Some(url) = crate::agentbrowser::endpoint(project_name) {
            builder.env(crate::agentbrowser::ENV, url);
        }
        // The narrator picked in the Video settings window, for an explaincast too
        // old to read it from its settings file.
        if let Some(voice) = crate::video_settings::narrator_env() {
            builder.env(crate::video_settings::VOICE_ENV, voice);
        }
        // Pinned Claude account; an explicit CLAUDE_CONFIG_DIR in the action's
        // env map wins because extra_env is applied after. Scrub drops the var
        // inherited from lpm's own env so an explicit default login can't run
        // under an ambient CLAUDE_CONFIG_DIR.
        match &target.claude_env {
            config::ClaudeEnv::Dir(dir) => {
                builder.env(config::CLAUDE_CONFIG_DIR_ENV, dir);
            }
            config::ClaudeEnv::Scrub => {
                builder.env_remove(config::CLAUDE_CONFIG_DIR_ENV);
            }
            config::ClaudeEnv::Inherit => {}
        }
        if let Some(home) = &target.codex_home {
            builder.env(crate::codex_accounts::CODEX_HOME_ENV, home);
        }
        for (k, v) in env.plain.iter().chain(&env.secret) {
            builder.env(k, v);
        }
    }

    spawn(
        app,
        state,
        id,
        project_name,
        ssh.cloned(),
        target.accounts.clone(),
        builder,
        target.life(),
    )
}

/// How long a terminal lives.
#[derive(Clone, Copy, PartialEq)]
enum Life {
    /// Past a quit, in the terminal host.
    Kept,
    /// The quick terminal's: the host runs it so that it can be kept as a tab,
    /// output and all, but it ends with the app until then.
    Quick,
    /// As long as the app.
    App,
}

impl SpawnTarget {
    fn life(&self) -> Life {
        if self.quick {
            Life::Quick
        } else if self.keep {
            Life::Kept
        } else {
            Life::App
        }
    }
}

/// Open a PTY for an already-built command, register the session, and start its
/// I/O threads. Shared by the project-terminal spawn (start_internal) and the
/// Claude login spawn, which builds its own command outside project resolution.
/// `declared` port sniffing only applies to remote panes, so it stays empty for
/// the local-only login pane (ssh == None).
#[allow(clippy::too_many_arguments)]
fn spawn(
    app: &AppHandle,
    state: &State<'_, PtyState>,
    id: String,
    project_name: &str,
    ssh: Option<config::SshSettings>,
    accounts: Accounts,
    builder: CommandBuilder,
    life: Life,
) -> Result<String, String> {
    let quick = life == Life::Quick;
    let hosted = (life != Life::App && crate::termkeep::hosting()).then(|| {
        // Not before startup has taken back what the host kept, or retired a host
        // of another build that holds none: one started in it now would go with it.
        crate::termkeep::wait_adopted();
        let meta = crate::termhosted::Meta {
            project: project_name.to_string(),
            remote: ssh.is_some(),
            claude_account: accounts.claude.clone(),
            codex_account: accounts.codex.clone(),
            quick,
        };
        crate::termhosted::spawn(&id, &meta, builder.clone(), 80, 24)
    });
    let io = match hosted {
        Some(Ok(parts)) => Io::from_hosted(parts),
        Some(Err(e)) => {
            eprintln!("lpm: terminal {id} runs in the app, so it ends when lpm quits: {e}");
            Io::local(builder)?
        }
        None => Io::local(builder)?,
    };
    let terminal = Terminal {
        id: id.clone(),
        project: project_name.to_string(),
        ssh,
        claude_account: accounts.claude,
        codex_account: accounts.codex,
        cols: 80,
        rows: 24,
        shown: true,
        marks: Default::default(),
        sign_in: crate::sshsignin::Watch::new(),
        quick,
    };
    register(app, state, terminal, io);
    Ok(id)
}

// --- commands ----------------------------------------------------------------

/// `session_id` is set when the terminal continues an existing Claude or Codex
/// conversation, which then starts on the account that holds it.
/// `fixed_account` is set for a scheduled job's terminal: it never switches.
/// `account` is the Claude account the user moved this tab to or picked for this
/// session, which wins over both; `codex_account` the Codex one picked for it.
fn resolve_spawn(
    project_name: &str,
    session_id: Option<&str>,
    fixed_account: Option<bool>,
    account: Option<&str>,
    codex_account: Option<&str>,
) -> Result<SpawnTarget, String> {
    let info = config::spawn_info(project_name)?;
    // Resolve the env decision here at spawn time — this is where the accounts
    // validation + symlink ensure side-effects belong, not in the polling paths
    // that also call spawn_info.
    let resume = session_id.map(|sid| (info.root.as_str(), sid));
    let switching = fixed_account != Some(true);
    let spawn = match account {
        Some(id) => crate::claude_pool::chosen_spawn_env(project_name, id)?,
        None => crate::claude_pool::spawn_env(project_name, resume, switching),
    };
    // Finding one of Codex's can take a walk through its folders, so not for a
    // conversation Claude has.
    let codex_session = session_id.filter(|_| account.is_none() && !spawn.resumes);
    let codex = match codex_account {
        Some(id) => crate::codex_choice::chosen_spawn(project_name, id)?,
        None => crate::codex_choice::spawn_for(project_name, codex_session),
    };
    let ssh = if info.is_remote { Some(info.ssh) } else { None };
    Ok(SpawnTarget {
        root: info.root,
        ssh,
        claude_env: spawn.env,
        codex_home: codex.home,
        accounts: Accounts {
            claude: spawn.account,
            codex: codex.account,
        },
        shell: None,
        keep: true,
        quick: false,
    })
}

/// (cwd, env, cmd) for a named terminal action, falling back to a plain shell
/// (all empty) when the action was renamed/removed or a stale tab still
/// references it — so the terminal still opens instead of erroring.
fn resolve_terminal_spawn(
    project: &str,
    name: &str,
) -> Result<(String, BTreeMap<String, String>, String), String> {
    Ok(match config::resolve_terminal_action(project, name)? {
        Some(t) => (t.cwd, t.env, t.cmd),
        None => (String::new(), BTreeMap::new(), String::new()),
    })
}

#[tauri::command(async)]
pub fn start_terminal(
    app: AppHandle,
    state: State<'_, PtyState>,
    project_name: String,
    session_id: Option<String>,
    fixed_account: Option<bool>,
    account: Option<String>,
    codex_account: Option<String>,
    shell: Option<String>,
) -> Result<String, String> {
    let mut target = resolve_spawn(
        &project_name,
        session_id.as_deref(),
        fixed_account,
        account.as_deref(),
        codex_account.as_deref(),
    )?;
    if target.ssh.is_none() {
        target.shell = crate::shells::for_terminal(&project_name, shell.as_deref());
    }
    start_internal(&app, &state, &project_name, &target, "", &BTreeMap::new())
}

#[tauri::command(async)]
pub fn start_terminal_with_cwd_env(
    app: AppHandle,
    state: State<'_, PtyState>,
    project_name: String,
    cwd: String,
    env: HashMap<String, String>,
    session_id: Option<String>,
    fixed_account: Option<bool>,
    keep: Option<bool>,
    quick: Option<bool>,
    shell: Option<String>,
    account: Option<String>,
    codex_account: Option<String>,
) -> Result<String, String> {
    let mut target = resolve_spawn(
        &project_name,
        session_id.as_deref(),
        fixed_account,
        account.as_deref(),
        codex_account.as_deref(),
    )?;
    if target.ssh.is_none() {
        target.shell = crate::shells::for_terminal(&project_name, shell.as_deref());
    }
    // A folder deleted since the tab was last there: the project's own, where
    // the shell would otherwise fall back to the home folder.
    let folder = std::path::Path::new(&cwd);
    let gone = target.ssh.is_none() && folder.is_absolute() && !folder.is_dir();
    let cwd = if gone { String::new() } else { cwd };
    target.keep = keep != Some(false);
    target.quick = quick == Some(true);
    let env: BTreeMap<String, String> = env.into_iter().collect();
    start_internal(&app, &state, &project_name, &target, &cwd, &env)
}

#[tauri::command(async)]
pub fn start_terminal_for_restore(
    app: AppHandle,
    state: State<'_, PtyState>,
    project_name: String,
    terminal_name: String,
    session_id: Option<String>,
    account: Option<String>,
) -> Result<String, String> {
    let target = resolve_spawn(
        &project_name,
        session_id.as_deref(),
        None,
        account.as_deref(),
        None,
    )?;
    let (cwd, env, _) = resolve_terminal_spawn(&project_name, &terminal_name)?;
    let env = crate::envsecret::readable(env);
    start_internal(&app, &state, &project_name, &target, &cwd, &env)
}

#[tauri::command(async)]
pub fn start_terminal_for_config(
    app: AppHandle,
    state: State<'_, PtyState>,
    project_name: String,
    terminal_name: String,
    session_id: Option<String>,
    fixed_account: Option<bool>,
    account: Option<String>,
    codex_account: Option<String>,
) -> Result<TerminalLaunch, String> {
    let target = resolve_spawn(
        &project_name,
        session_id.as_deref(),
        fixed_account,
        account.as_deref(),
        codex_account.as_deref(),
    )?;
    // On the plain-shell fallback `cmd` is empty, so startCmd is empty and the
    // frontend injects nothing.
    let (cwd, env, cmd) = resolve_terminal_spawn(&project_name, &terminal_name)?;
    let id = start_internal(&app, &state, &project_name, &target, &cwd, &env)?;
    let (start_cmd, resume_cmd) = crate::restorecmd::resolve(&cmd);
    Ok(TerminalLaunch {
        id,
        start_cmd,
        resume_cmd,
    })
}

/// Spawn a login terminal for a Claude account: an interactive login shell in
/// the home dir with `CLAUDE_CONFIG_DIR` pinned to the account's isolated dir
/// (the main login, "default", keeps lpm's own environment), running
/// `claude_login_cmd::LOGIN_LINE`. The id uses a synthetic "claude-login" session so
/// its Tauri event ids don't collide with any project's. Bypasses project
/// resolution but reuses the shared PTY plumbing so the frontend terminal
/// component attaches unchanged.
#[tauri::command(async)]
pub fn start_claude_login(
    app: AppHandle,
    state: State<'_, PtyState>,
    account_id: String,
) -> Result<String, String> {
    let dir = match account_id.as_str() {
        crate::claude_dirs::MAIN_LOGIN => None,
        id => Some(
            config::claude_config_dir_for_account(id)
                .ok_or_else(|| format!("unknown Claude account: {id}"))?,
        ),
    };
    start_login(
        &app,
        &state,
        "claude-login",
        crate::claude_login_cmd::LOGIN_LINE,
        dir.map(|dir| (config::CLAUDE_CONFIG_DIR_ENV, dir)),
    )
}

/// The same for a Codex account, under its own `CODEX_HOME`. `device` signs in
/// with a code typed into a browser elsewhere, for an account on a paired
/// computer; a computer nobody sits at always does.
#[tauri::command(async)]
pub fn start_codex_login(
    app: AppHandle,
    state: State<'_, PtyState>,
    account_id: String,
    device: Option<bool>,
) -> Result<String, String> {
    let dir = match account_id.as_str() {
        crate::codex_accounts::MAIN_LOGIN => None,
        id if crate::codex_accounts::is_registered(id) => Some(
            crate::codex_accounts::ensure_dir(id)?
                .to_string_lossy()
                .into_owned(),
        ),
        id => return Err(format!("unknown Codex account: {id}")),
    };
    let line = if device == Some(true) || crate::sys::headless() {
        crate::codex_login::DEVICE_LOGIN_LINE
    } else {
        crate::codex_login::LOGIN_LINE
    };
    start_login(
        &app,
        &state,
        "codex-login",
        line,
        dir.map(|dir| (crate::codex_accounts::CODEX_HOME_ENV, dir)),
    )
}

/// An interactive login shell in the home folder that runs `line` and exits,
/// with `account` set last so an inherited value can't sign in the wrong one.
fn start_login(
    app: &AppHandle,
    state: &State<'_, PtyState>,
    session: &str,
    line: &str,
    account: Option<(&str, String)>,
) -> Result<String, String> {
    let home = config::expand_home("~");
    if home.is_empty() {
        return Err("no home directory".into());
    }
    let n = state.next_serial();
    let id = format!("{session}-{n}");

    let shell = require_login_shell()?;
    let mut builder = CommandBuilder::new(&shell);
    // Interactive, so the user's profile (PATH etc.) is sourced before the CLI
    // is looked up.
    builder.arg("-ilc");
    builder.arg(line);
    builder.cwd(&home);
    if cfg!(unix) && env_lacks_locale(std::env::vars()) {
        builder.env("LC_CTYPE", "UTF-8");
    }
    for (k, v) in std::env::vars() {
        builder.env(k, v);
    }
    builder.env_remove("TMUX");
    builder.env_remove("TMUX_PANE");
    builder.env_remove(CURSOR_VERSION);
    #[cfg(target_os = "linux")]
    if let Some(key) = crate::webengine::app_only_env() {
        builder.env_remove(key);
    }
    crate::termenv::apply(&mut builder);
    // Git Bash rewrites a native program's `/login` argument into a Windows
    // path (`C:/Program Files/Git/login`) unless told not to.
    #[cfg(windows)]
    builder.env("MSYS_NO_PATHCONV", "1");
    if let Some((name, dir)) = account {
        builder.env(name, dir);
    }

    // The login belongs to its dialog: kept past a quit, it would come back with
    // no tab to claim it.
    spawn(
        app,
        state,
        id,
        session,
        None,
        Accounts::default(),
        builder,
        Life::App,
    )
}

/// The Claude account a terminal was started for, so a tab can say which
/// account its sessions run as.
#[tauri::command]
pub fn terminal_claude_account(state: State<'_, PtyState>, id: String) -> Option<String> {
    let sess = state.sessions.lock().unwrap().get(&id).cloned()?;
    sess.claude_account.clone()
}

/// The same for Codex.
#[tauri::command]
pub fn terminal_codex_account(state: State<'_, PtyState>, id: String) -> Option<String> {
    session(&state, &id)?.codex_account.clone()
}

#[tauri::command]
pub fn write_terminal(
    app: AppHandle,
    state: State<'_, PtyState>,
    id: String,
    data: String,
    again: Option<bool>,
    copy: Option<bool>,
) -> Result<(), String> {
    match again {
        Some(again) => crate::remote::press_message_enter(&app, &id, &data, again)?,
        None => {
            if copy != Some(true) {
                crate::tell_when::desktop::typed_here(&id, &data);
            }
            write_input(&app, &lookup(&state, &id)?, &data, copy == Some(true))?
        }
    }
    crate::dailyping::typed(&data);
    Ok(())
}

/// Input to a terminal from anywhere — its own window, the phone, a peer Mac —
/// so the agent turn watch (agentturn.rs) sees every key that can end a turn.
/// `copy`: a Ctrl+C that has the program copy what's selected in its own screen.
fn write_input(
    app: &AppHandle,
    sess: &Arc<PtySession>,
    data: &str,
    copy: bool,
) -> Result<(), String> {
    let buf = put_input(sess, data)?;
    crate::agentturn::on_input(app, sess, &buf, copy);
    Ok(())
}

fn put_input(sess: &PtySession, data: &str) -> Result<Vec<u8>, String> {
    if *sess.closed.read().unwrap() {
        return Err(format!("terminal closed: {}", sess.id));
    }
    let buf: Vec<u8> = match data.strip_prefix(HEX_MARKER) {
        Some(hexpart) => hex::decode(hexpart).map_err(|e| format!("decode hex: {e}"))?,
        None => data.as_bytes().to_vec(),
    };
    sess.writer
        .lock()
        .unwrap()
        .write_all(&buf)
        .map_err(|e| e.to_string())?;
    Ok(buf)
}

#[tauri::command]
pub fn resize_terminal(
    app: AppHandle,
    state: State<'_, PtyState>,
    id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    lookup(&state, &id)?.resize_pty(&app, cols, rows)
}

#[tauri::command]
pub fn ack_terminal_data(
    state: State<'_, PtyState>,
    id: String,
    char_count: i64,
) -> Result<(), String> {
    let sess = state.sessions.lock().unwrap().get(&id).cloned();
    if let Some(sess) = sess {
        let mut f = sess.flow.lock().unwrap();
        f.unacked -= char_count;
        if f.unacked < 0 {
            f.unacked = 0;
        }
        if f.paused && f.unacked < LOW_WATERMARK {
            f.paused = false;
            sess.resume.notify_one();
        }
    }
    Ok(())
}

/// Take a session out of service ahead of killing its shell, returning the
/// shell's pid.
fn close_session(app: &AppHandle, state: &PtyState, id: &str) -> Option<i32> {
    // remove first so no new I/O can grab the session, then wake the reader,
    // mark closed, and kill the child (which closes the fd -> reader EOF).
    let sess = state.sessions.lock().unwrap().remove(id)?;
    // Purge the pane's status entries here, not only in the frontend close
    // handlers, so close paths that never touch the webview (peer stop) can't
    // leave an orphaned sidebar badge behind.
    let store = app.state::<Arc<crate::status::StatusStore>>();
    let project = sess.project();
    crate::agent_checkpoint::pane_gone(app, id);
    if store.clear_pane(&project, id) {
        let _ = app.emit("status-changed", &project);
    }
    host::release_flow(&sess);
    *sess.closed.write().unwrap() = true;
    let child = sess.child.lock().unwrap();
    child.process_id().map(|p| p as i32)
}

/// Close a terminal and wait until its process tree has exited, for callers
/// that go on to move files those processes write.
pub(crate) fn stop_terminal_and_wait(app: &AppHandle, state: &PtyState, id: &str) {
    if let Some(pid) = close_session(app, state, id) {
        crate::proctree::end_shell_tree(pid);
    }
}

#[tauri::command]
pub fn stop_terminal(app: AppHandle, state: State<'_, PtyState>, id: String) -> Result<(), String> {
    // Reap the shell's whole process tree, not just the shell pid: killing only
    // the login shell leaves dev-server/agent grandchildren (node/next-server)
    // orphaned and burning CPU. kill_tree_async snapshots + reaps off-thread so
    // the UI thread never blocks; the flush thread reaps the shell zombie on EOF.
    if let Some(pid) = close_session(&app, &state, &id) {
        crate::proctree::kill_tree_async(pid);
    }
    Ok(())
}

/// Close every terminal of a project and wait until their process trees are
/// gone. Windows refuses to delete a folder that a live process works in.
#[cfg(windows)]
pub fn stop_project_terminals(app: &AppHandle, project_name: &str) {
    let state = app.state::<PtyState>();
    let ids: Vec<String> = state
        .sessions
        .lock()
        .unwrap()
        .values()
        .filter(|s| s.project() == project_name)
        .map(|s| s.id.clone())
        .collect();
    let roots: Vec<i32> = ids
        .iter()
        .filter_map(|id| close_session(app, &state, id))
        .collect();
    crate::proctree::kill_pids(&crate::proctree::trees(&roots));
}

/// Reap the live terminals' process trees, synchronously — all of them, or with
/// `keep_hosted` only those that end with the app, leaving the host's to the next
/// lpm. RunEvent::Exit calls this: tab close reaps via stop_terminal, but
/// quitting the app used to tear down everything else and never touch the pty
/// sessions, so HUP-ignoring or setsid'd grandchildren (dev servers spawned by
/// agent CLIs) survived quit and kept their ports. One aggregated kill_pids call
/// over all roots bounds the wait at a single grace period, not one per pane.
/// Service sessions are deliberately untouched — projects keep running across
/// quit by design.
pub fn end_terminals(state: &PtyState, keep_hosted: bool) {
    let roots: Vec<i32> = state
        .sessions
        .lock()
        .unwrap()
        .values()
        .filter(|s| !(keep_hosted && s.outlives_app()))
        .filter_map(|s| s.child.lock().unwrap().process_id().map(|p| p as i32))
        .collect();
    crate::proctree::kill_pids(&crate::proctree::trees(&roots));
}

/// Whether `id` still names a live session: one the terminal host kept while
/// lpm was away, or one across the peer proxy, whose machine keeps its
/// terminals (and their output rings) running while we are closed. Restore uses
/// this to tell one that outlived us from a genuinely stale id, so it first lets
/// the host's terminals be taken back.
#[tauri::command(async)]
pub fn terminal_exists(state: State<'_, PtyState>, id: String) -> bool {
    crate::termkeep::wait_adopted();
    state.sessions.lock().unwrap().contains_key(&id)
}

#[tauri::command]
pub fn is_terminal_remote(state: State<'_, PtyState>, id: String) -> bool {
    state
        .sessions
        .lock()
        .unwrap()
        .get(&id)
        .map(|s| s.remote)
        .unwrap_or_else(|| crate::ptyended::was_remote(&id))
}

/// How far an SSH terminal is with coming up, or null for any other: a command
/// typed before its shell is there would answer ssh's own questions.
#[tauri::command]
pub fn terminal_sign_in(
    state: State<'_, PtyState>,
    id: String,
) -> Option<crate::sshsignin::SignIn> {
    let sess = session(&state, &id)?;
    sess.remote.then(|| sess.sign_in.lock().unwrap().state())
}

/// (remote, ssh) for a terminal id, or None if no such session. Used by the
/// terminal upload command to decide local-quote vs scp.
pub fn session_remote_ssh(
    state: &State<'_, PtyState>,
    id: &str,
) -> Option<(bool, Option<config::SshSettings>)> {
    state
        .sessions
        .lock()
        .unwrap()
        .get(id)
        .map(|s| (s.remote, s.ssh.clone()))
}

// --- remote-control accessors (remote.rs) ------------------------------------
// remote.rs lives in a sibling module and can't reach PtySession's private
// writer/master, so these mirror the write_terminal/resize_terminal bodies but
// take &PtyState (obtained via app.state::<PtyState>()) instead of a Tauri
// State wrapper. Behaviour is identical to the commands the main window calls.

/// A terminal a mobile client can attach to (its id, current geometry, remote flag).
#[derive(Serialize, Clone)]
pub struct RemoteTerminal {
    pub id: String,
    pub project: String,
    pub cols: u16,
    pub rows: u16,
    pub remote: bool,
    /// The Claude account its shell was started for; listed only for a tab
    /// that offers moving to another (remote/tab_account.rs).
    #[serde(skip)]
    pub claude_account: Option<String>,
    /// The same for Codex, listed for a Codex tab.
    #[serde(skip)]
    pub codex_account: Option<String>,
}

pub(crate) fn session(state: &PtyState, id: &str) -> Option<Arc<PtySession>> {
    state.sessions.lock().unwrap().get(id).cloned()
}

/// Write input to a terminal from the remote server (same hex-marker contract as
/// write_terminal). Errors mirror the command's.
pub fn remote_write(app: &AppHandle, id: &str, data: &str) -> Result<(), String> {
    write_from_afar(app, id, data, false)
}

/// `write_terminal` with the arguments another computer or a shared tab's guest sent.
pub fn remote_input(app: &AppHandle, args: &serde_json::Value) -> Result<(), String> {
    let copy = args.get("copy") == Some(&serde_json::Value::Bool(true));
    write_from_afar(app, str_arg(args, "id"), str_arg(args, "data"), copy)
}

fn write_from_afar(app: &AppHandle, id: &str, data: &str, copy: bool) -> Result<(), String> {
    let sess =
        session(&app.state::<PtyState>(), id).ok_or_else(|| format!("terminal not found: {id}"))?;
    write_input(app, &sess, data, copy)
}

/// `remote_write` for a key lpm presses on its own, which answers nothing and
/// nobody typed.
pub(crate) fn remote_press(app: &AppHandle, id: &str, key: &str) -> Result<(), String> {
    let sess =
        session(&app.state::<PtyState>(), id).ok_or_else(|| format!("terminal not found: {id}"))?;
    put_input(&sess, key).map(|_| ())
}

/// Resize a terminal from the remote server. One PTY has one geometry, so this
/// fights the owner window — the mobile client only calls it when it is the sole
/// interactive viewer.
///
/// The windows here hear of it too: a pane that isn't sizing the PTY itself (its
/// chat covers it, its tab is in the back) keeps its screen at the program's size,
/// or what the program draws lands in the wrong rows and no dialog reads off it.
pub fn remote_resize(app: &AppHandle, id: &str, cols: u16, rows: u16) -> Result<(), String> {
    let sess =
        session(&app.state::<PtyState>(), id).ok_or_else(|| format!("terminal not found: {id}"))?;
    sess.resize_pty(app, cols, rows)?;
    let _ = app.emit(
        &format!("pty-size-{id}"),
        serde_json::json!({ "cols": cols, "rows": rows }),
    );
    Ok(())
}

/// Current geometry of a terminal, so a joining mobile client renders correctly.
pub fn remote_dims(state: &PtyState, id: &str) -> Option<(u16, u16)> {
    session(state, id).map(|s| {
        (
            s.cols.load(Ordering::Relaxed),
            s.rows.load(Ordering::Relaxed),
        )
    })
}

/// Every live terminal belonging to `project` (what the phone lists per project).
pub fn remote_terminals(state: &PtyState, project: &str) -> Vec<RemoteTerminal> {
    let mut out: Vec<RemoteTerminal> = state
        .sessions
        .lock()
        .unwrap()
        .values()
        .filter(|s| s.project() == project && !*s.closed.read().unwrap())
        .map(|s| RemoteTerminal {
            id: s.id.clone(),
            project: s.project(),
            cols: s.cols.load(Ordering::Relaxed),
            rows: s.rows.load(Ordering::Relaxed),
            remote: s.remote,
            claude_account: s.claude_account.clone(),
            codex_account: s.codex_account.clone(),
        })
        .collect();
    out.sort_by(|a, b| a.id.cmp(&b.id));
    out
}

#[cfg(test)]
mod tests {
    use super::{env_lacks_locale, event_safe, incomplete_utf8_tail, reported_exit_code, PtyState};
    use crate::sys::login_shell;

    #[test]
    fn a_dropped_ssh_connection_reports_255_on_windows_too() {
        assert_eq!(reported_exit_code(u32::MAX, true, true), 255);
        assert_eq!(reported_exit_code(u32::MAX, false, true), -1);
        assert_eq!(reported_exit_code(u32::MAX, true, false), -1);
        assert_eq!(reported_exit_code(255, true, false), 255);
        assert_eq!(reported_exit_code(0, true, true), 0);
        assert_eq!(reported_exit_code(130, true, true), 130);
    }

    // A restart used to hand out `proj-1` again, and a tab restored against the
    // old `proj-1` bound to whatever new terminal took the id.
    #[test]
    fn terminal_ids_never_repeat_across_a_restart() {
        let before = PtyState::default();
        let earlier: Vec<u64> = (0..3).map(|_| before.next_serial()).collect();
        std::thread::sleep(std::time::Duration::from_millis(20));
        let after = PtyState::default();
        let first = after.next_serial();
        assert!(first > 1_000_000_000_000, "{first}");
        assert!(earlier.iter().all(|n| first > *n), "{first} vs {earlier:?}");
        assert_eq!(after.next_serial(), first + 1);
    }

    // The shell a terminal opens with must exist on the machine it opens on. A
    // service manager hands down no $SHELL, and the old fallback was macOS's
    // /bin/zsh — which isn't there on a stock Linux host, so every terminal failed.
    #[test]
    fn falls_back_to_a_shell_that_exists_on_this_platform() {
        let shell = login_shell();
        assert!(
            std::path::Path::new(&shell).exists(),
            "resolved shell must exist: {shell}"
        );
    }

    #[cfg(unix)]
    #[test]
    fn prefers_the_environment_shell_when_set() {
        // $SHELL is set in any normal test environment; when it isn't, the
        // resolver still has to produce something usable (asserted above).
        if let Ok(want) = std::env::var("SHELL") {
            if !want.is_empty() {
                assert_eq!(login_shell(), want);
            }
        }
    }

    #[test]
    fn sanitizes_chars_illegal_in_event_names() {
        assert_eq!(event_safe("My app"), "My_app");
        assert_eq!(event_safe("my.app"), "my_app");
        assert_eq!(event_safe("a/b:c"), "a_b_c");
        assert_eq!(event_safe("plain-name_1"), "plain-name_1");
    }

    fn env(pairs: &[(&str, &str)]) -> Vec<(String, String)> {
        pairs
            .iter()
            .map(|(k, v)| (k.to_string(), v.to_string()))
            .collect()
    }

    #[test]
    fn detects_missing_locale() {
        assert!(env_lacks_locale(env(&[
            ("PATH", "/usr/bin"),
            ("TERM", "xterm")
        ])));
        assert!(env_lacks_locale(env(&[])));
    }

    #[test]
    fn detects_present_locale() {
        assert!(!env_lacks_locale(env(&[("LANG", "en_US.UTF-8")])));
        assert!(!env_lacks_locale(env(&[("LC_ALL", "C")])));
        assert!(!env_lacks_locale(env(&[("LC_CTYPE", "UTF-8")])));
        assert!(!env_lacks_locale(env(&[("PATH", "/bin"), ("LANG", "C")])));
    }

    #[test]
    fn incomplete_utf8_tail_holds_only_split_sequences() {
        let dash = "─".as_bytes();
        let emoji = "🤖".as_bytes();
        assert_eq!(incomplete_utf8_tail(b""), 0);
        assert_eq!(incomplete_utf8_tail(b"abc"), 0);
        assert_eq!(incomplete_utf8_tail(dash), 0);
        assert_eq!(incomplete_utf8_tail(emoji), 0);
        assert_eq!(incomplete_utf8_tail(&dash[..1]), 1);
        assert_eq!(incomplete_utf8_tail(&dash[..2]), 2);
        assert_eq!(incomplete_utf8_tail(&emoji[..1]), 1);
        assert_eq!(incomplete_utf8_tail(&emoji[..3]), 3);
        assert_eq!(incomplete_utf8_tail(&[b'a', 0xE2]), 1);
        assert_eq!(incomplete_utf8_tail(&[0x80, 0x80, 0x80]), 0);
        assert_eq!(incomplete_utf8_tail(&[0xE9, b' ']), 0);
    }
}
