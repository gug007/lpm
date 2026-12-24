// Remote SSH port forwarding + suggestion state — port of desktop/portforward.go.
//
// Scope: manual forwarding (add/remove/list via long-lived `ssh -N -L` children)
// and the suggestion command surface (get/clear/dismiss). The background poller,
// PTY-output sniff, and auto-forward that POPULATE suggestions are deferred — so
// the suggestions list is empty in practice (only a manually-forwarded port is
// "marked", and it's then filtered out as already-forwarding). Manual forwarding
// works end-to-end. Frontend is event-driven: it refetches on "ports-changed".
use crate::rt::AppHandle;
use crate::sys::MACHINE;
use crate::{config, osproc, ports};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::io::Read;
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager, State};

mod reopen;

const READY_TIMEOUT: Duration = Duration::from_secs(4);
const DIAL_TIMEOUT: Duration = Duration::from_millis(200);
const POLL_SLEEP: Duration = Duration::from_millis(75);

// --- poller (port discovery over ssh) + PTY-output sniff --------------------
// Windows polls slower: without a ControlMaster every poll is a fresh handshake.
#[cfg(unix)]
const POLL_INTERVAL: Duration = Duration::from_secs(3); // portpoller.go portPollInterval
#[cfg(windows)]
const POLL_INTERVAL: Duration = Duration::from_secs(10);
const POLL_TIMEOUT: Duration = Duration::from_secs(6); // portpoller.go portPollTimeout
                                                       // ss (preferred) or netstat: list TCP listeners, address in field 4. Header-less.
const LISTING_CMD: &str = "(command -v ss >/dev/null 2>&1 && ss -tlnH) || (command -v netstat >/dev/null 2>&1 && netstat -tln 2>/dev/null | tail -n +3)";

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct AutoForwarded {
    project: String,
    remote_port: u16,
    local_port: u16,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct ForwardFailed {
    project: String,
    remote_port: u16,
    error: String,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct PortForward {
    pub local_port: u16,
    pub remote_port: u16,
}

struct Forward {
    id: u64,
    local_port: u16,
    remote_port: u16,
    pid: u32, // ssh -N -L child; killed (SIGKILL) on teardown
}

#[derive(Default)]
struct SuggestionState {
    suggested: HashMap<String, HashSet<u16>>,
    dismissed: HashMap<String, HashSet<u16>>,
}

#[derive(Default)]
pub struct PortFwdState {
    forwards: Arc<Mutex<HashMap<String, Vec<Forward>>>>,
    suggestions: Arc<Mutex<SuggestionState>>,
    counter: AtomicU64,
    // project -> stop flag for its running poller thread (None == not polling)
    pollers: Mutex<HashMap<String, Arc<AtomicBool>>>,
    // project -> teardown generation; a stop bumps it so an in-flight
    // forward_impl aborts instead of registering a tunnel after teardown
    epochs: Mutex<HashMap<String, u64>>,
    // forwards whose tunnel dropped, on their way back
    reopening: reopen::Reopening,
    // ssh children spawned but not yet registered, so quitting kills them too
    starting: Mutex<HashSet<u32>>,
    // set once the app is quitting: no tunnel may outlive it, and nothing may
    // rewrite the record the next launch restores from
    quitting: AtomicBool,
}

/// `ssh -N -L 127.0.0.1:L:127.0.0.1:R <conn args, minus -t>` on a DEDICATED
/// connection, never the shared mux: a mux client only registers the forward in
/// the master and exits 0 at once, so the forward reads as failed, outlives its
/// removal, and the pid tracked here means nothing. ControlMaster=no +
/// ControlPath=none come first so they win over ssh_args' mux options (ssh
/// honors the first -o per keyword), exactly as the status forward does.
fn forward_argv(ssh: &config::SshSettings, local: u16, remote: u16) -> Vec<String> {
    let mut argv = vec![
        "-N".into(),
        "-o".into(),
        "ExitOnForwardFailure=yes".into(),
        "-o".into(),
        "ServerAliveInterval=30".into(),
        "-o".into(),
        "ControlMaster=no".into(),
        "-o".into(),
        "ControlPath=none".into(),
        "-L".into(),
        format!("127.0.0.1:{local}:127.0.0.1:{remote}"),
    ];
    argv.extend(config::ssh_batch_opts());
    for a in config::ssh_args(ssh) {
        if a != "-t" {
            argv.push(a); // -t is meaningless with -N (pseudo-terminal warning)
        }
    }
    argv
}

/// The tunnel's local end: the port asked for, or with none asked, the remote
/// port when it is free here and any free one when it isn't. A port asked for is
/// probed too: the readiness check only dials it, so another program already
/// listening there would pass for the tunnel.
fn local_port_for(requested: u16, remote: u16) -> Result<u16, String> {
    if requested == 0 {
        return if ports::can_bind(remote as i64) {
            Ok(remote)
        } else {
            pick_free_local_port()
        };
    }
    if ports::can_bind(requested as i64) {
        Ok(requested)
    } else {
        Err(format!(
            "localhost:{requested} is already in use on this {MACHINE}"
        ))
    }
}

fn pick_free_local_port() -> Result<u16, String> {
    let l = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| format!("pick local port: {e}"))?;
    let p = l.local_addr().map_err(|e| e.to_string())?.port();
    Ok(p) // listener drops here (TOCTOU window accepted, matches Go)
}

#[tauri::command(async)]
pub fn add_port_forward(
    app: AppHandle,
    state: State<'_, PortFwdState>,
    project: String,
    remote_port: i64,
    local_port: i64,
) -> Result<PortForward, String> {
    let epoch = armed_epoch(&state, &project);
    forward_impl(&app, &state, &project, remote_port, local_port, epoch)
}

/// The project's teardown generation at the moment a forward is decided on.
/// Captured at DECISION time (command entry / port observation), not inside
/// forward_impl: a stop can complete between the decision and the spawn, and
/// only a pre-stop capture makes the registration re-check catch that.
fn armed_epoch(state: &PortFwdState, project: &str) -> u64 {
    *state
        .epochs
        .lock()
        .unwrap()
        .entry(project.to_string())
        .or_insert(0)
}

/// Core forwarding logic shared by the `add_port_forward` command and the
/// auto-forwarder. Spawns a long-lived `ssh -N -L` child, waits for the local
/// listener to come up, and registers the forward (idempotent on remote port).
fn forward_impl(
    app: &AppHandle,
    state: &PortFwdState,
    project: &str,
    remote_port: i64,
    local_port: i64,
    epoch: u64,
) -> Result<PortForward, String> {
    if !(1..=65535).contains(&remote_port) {
        return Err(format!("invalid remote port: {remote_port}"));
    }
    if !(0..=65535).contains(&local_port) {
        return Err(format!("invalid local port: {local_port}"));
    }
    let info = config::spawn_info(project).map_err(|e| format!("load project: {e}"))?;
    if !info.is_remote {
        return Err(format!("project {project:?} is not a remote SSH project"));
    }
    let remote_port = remote_port as u16;

    // Idempotency: an existing tunnel for this remote port wins.
    {
        let f = state.forwards.lock().unwrap();
        if let Some(v) = f.get(project) {
            if let Some(e) = v.iter().find(|e| e.remote_port == remote_port) {
                return Ok(PortForward {
                    local_port: e.local_port,
                    remote_port,
                });
            }
        }
    }

    let local_port = local_port_for(local_port as u16, remote_port)?;

    config::ensure_ssh_control_dir()?;
    let mut child = osproc::command("ssh")
        .args(forward_argv(&info.ssh, local_port, remote_port))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("start ssh: {e}"))?;
    #[cfg(windows)]
    crate::sshjob::tie_to_app(&child);
    let pid = child.id();
    if !track_starting(state, pid) {
        osproc::kill(pid);
        let _ = child.wait();
        return Err("lpm is quitting".into());
    }
    let stderr = child.stderr.take();

    // Single reader thread: drains stderr (last ~512 bytes) + waits the child,
    // then flips `done`. Both the readiness check and the lifecycle thread
    // observe that one signal (wait() is called exactly once).
    let done = Arc::new((Mutex::new(false), Condvar::new()));
    let stderr_buf = Arc::new(Mutex::new(Vec::<u8>::new()));
    {
        let (done, sbuf) = (done.clone(), stderr_buf.clone());
        std::thread::spawn(move || {
            if let Some(mut e) = stderr {
                let mut buf = [0u8; 4096];
                while let Ok(n) = e.read(&mut buf) {
                    if n == 0 {
                        break;
                    }
                    let mut g = sbuf.lock().unwrap();
                    g.extend_from_slice(&buf[..n]);
                    if g.len() > 512 {
                        let drop = g.len() - 512;
                        g.drain(0..drop);
                    }
                }
            }
            let _ = child.wait();
            let (m, c) = &*done;
            *m.lock().unwrap() = true;
            c.notify_all();
        });
    }

    if let Err(err) = wait_for_local_listen(local_port, &done) {
        if unstart(state, pid) {
            osproc::kill(pid);
        }
        wait_done(&done);
        let tail = config::trim_tail(&stderr_buf.lock().unwrap(), 200);
        return Err(if tail.is_empty() {
            err
        } else {
            format!("{err}: {tail}")
        });
    }

    let id = state.counter.fetch_add(1, Ordering::SeqCst);
    {
        // Register + mark under the epochs lock (lock order: epochs before
        // forwards/suggestions, nothing locks the other way): a stop that
        // bumped the epoch during the listener wait aborts here, and a stop
        // that lands after finds the pid in the map to kill.
        let epochs = state.epochs.lock().unwrap();
        let ours = unstart(state, pid);
        if !ours || epochs.get(project).copied().unwrap_or(0) != epoch {
            drop(epochs);
            if ours {
                osproc::kill(pid);
            }
            wait_done(&done);
            // Retire the mark that armed this forward so a later observation
            // of a genuinely live listener can suggest/forward it again.
            unmark_port_suggested(&state.suggestions, project, remote_port);
            return Err(format!("project {project:?} stopped during forward setup"));
        }
        state
            .forwards
            .lock()
            .unwrap()
            .entry(project.to_string())
            .or_default()
            .push(Forward {
                id,
                local_port,
                remote_port,
                pid,
            });
        mark_port_suggested(&state.suggestions, project, remote_port);
    }
    remember(state);

    // Lifecycle: when the ssh child dies, drop the entry and refetch the UI.
    {
        let (done, forwards, app2, project2) = (
            done.clone(),
            state.forwards.clone(),
            app.clone(),
            project.to_string(),
        );
        std::thread::spawn(move || {
            wait_done(&done);
            let removed = {
                let mut f = forwards.lock().unwrap();
                match f.get_mut(&project2) {
                    Some(v) => {
                        let before = v.len();
                        v.retain(|e| e.id != id);
                        let removed = v.len() != before;
                        if v.is_empty() {
                            f.remove(&project2);
                        }
                        removed
                    }
                    None => false,
                }
            };
            // Entry still present == the tunnel died on its own (not manual
            // removal or project teardown, which drain the map first).
            if removed {
                let lost = PortForward {
                    local_port,
                    remote_port,
                };
                let state = app2.state::<PortFwdState>();
                unmark_port_suggested(&state.suggestions, &project2, remote_port);
                reopen::note(&state, &project2, lost.clone());
                let _ = app2.emit("ports-changed", &project2);
                reopen::run(&app2, &project2, lost, epoch);
                return;
            }
            let _ = app2.emit("ports-changed", &project2);
        });
    }

    let _ = app.emit("ports-changed", project);
    Ok(PortForward {
        local_port,
        remote_port,
    })
}

fn wait_for_local_listen(local: u16, done: &Arc<(Mutex<bool>, Condvar)>) -> Result<(), String> {
    let addr: SocketAddr = format!("127.0.0.1:{local}").parse().unwrap();
    let deadline = Instant::now() + READY_TIMEOUT;
    loop {
        if *done.0.lock().unwrap() {
            return Err("ssh exited before listener was ready".into());
        }
        if Instant::now() >= deadline {
            return Err(format!(
                "timed out waiting for local listener on 127.0.0.1:{local}"
            ));
        }
        if TcpStream::connect_timeout(&addr, DIAL_TIMEOUT).is_ok() {
            return Ok(());
        }
        std::thread::sleep(POLL_SLEEP);
    }
}

fn wait_done(done: &Arc<(Mutex<bool>, Condvar)>) {
    let (m, c) = &**done;
    let mut g = m.lock().unwrap();
    while !*g {
        g = c.wait(g).unwrap();
    }
}

#[tauri::command(async)]
pub fn remove_port_forward(
    app: AppHandle,
    state: State<'_, PortFwdState>,
    project: String,
    local_port: i64,
) -> Result<(), String> {
    let mut killed = None;
    {
        let mut f = state.forwards.lock().unwrap();
        if let Some(v) = f.get_mut(&project) {
            if let Some(pos) = v.iter().position(|e| e.local_port as i64 == local_port) {
                killed = Some(v.remove(pos).pid);
            }
            if v.is_empty() {
                f.remove(&project);
            }
        }
    }
    if let Some(pid) = killed {
        osproc::kill(pid);
    }
    remember(&state);
    let _ = app.emit("ports-changed", &project);
    Ok(())
}

/// Record the live tunnels for the next launch (portforwardstore). Every change
/// writes it except the app's own exit, whose teardown must leave the record as
/// it was. Written under the lock so concurrent changes land in order, and so a
/// change racing the exit sees it quitting before the teardown empties the map.
fn remember(state: &PortFwdState) {
    let forwards = state.forwards.lock().unwrap();
    if state.quitting.load(Ordering::SeqCst) {
        return;
    }
    crate::portforwardstore::save(&on_record(&forwards, &state.reopening.lock().unwrap()));
}

/// The open tunnels, and the dropped ones still on their way back.
fn on_record(
    forwards: &HashMap<String, Vec<Forward>>,
    reopening: &HashMap<String, Vec<PortForward>>,
) -> crate::portforwardstore::Saved {
    let mut saved = crate::portforwardstore::Saved::new();
    for (project, v) in forwards {
        let open = v.iter().map(|e| PortForward {
            local_port: e.local_port,
            remote_port: e.remote_port,
        });
        saved.entry(project.clone()).or_default().extend(open);
    }
    for (project, v) in reopening {
        let list = saved.entry(project.clone()).or_default();
        for pf in v {
            if list.iter().all(|open| open.remote_port != pf.remote_port) {
                list.push(pf.clone());
            }
        }
    }
    saved
}

fn is_forwarded(state: &PortFwdState, project: &str, port: u16) -> bool {
    state
        .forwards
        .lock()
        .unwrap()
        .get(project)
        .is_some_and(|v| v.iter().any(|e| e.remote_port == port))
}

#[tauri::command(async)]
pub fn list_port_forwards(state: State<'_, PortFwdState>, project: String) -> Vec<PortForward> {
    let f = state.forwards.lock().unwrap();
    let mut out: Vec<PortForward> = f
        .get(&project)
        .map(|v| {
            v.iter()
                .map(|e| PortForward {
                    local_port: e.local_port,
                    remote_port: e.remote_port,
                })
                .collect()
        })
        .unwrap_or_default();
    out.sort_by_key(|p| p.remote_port);
    out
}

// ---- suggestions -----------------------------------------------------------

#[tauri::command(async)]
pub fn get_suggested_ports(state: State<'_, PortFwdState>, project: String) -> Vec<u16> {
    // Snapshot suggested-minus-dismissed, drop the lock, then filter by forwards
    // (disjoint locks, never nested — mirrors Go's pfMu/suggestedMu separation).
    let mut ports: Vec<u16> = {
        let s = state.suggestions.lock().unwrap();
        let suggested = s.suggested.get(&project);
        let dismissed = s.dismissed.get(&project);
        match suggested {
            Some(set) => set
                .iter()
                .filter(|p| !dismissed.map(|d| d.contains(p)).unwrap_or(false))
                .copied()
                .collect(),
            None => Vec::new(),
        }
    };
    {
        let f = state.forwards.lock().unwrap();
        let active: HashSet<u16> = f
            .get(&project)
            .map(|v| v.iter().map(|e| e.remote_port).collect())
            .unwrap_or_default();
        ports.retain(|p| !active.contains(p));
    }
    ports.sort_unstable();
    ports
}

#[tauri::command(async)]
pub fn dismiss_port_suggestion(
    app: AppHandle,
    state: State<'_, PortFwdState>,
    project: String,
    port: i64,
) -> Result<(), String> {
    if (1..=65535).contains(&port) {
        state
            .suggestions
            .lock()
            .unwrap()
            .dismissed
            .entry(project.clone())
            .or_default()
            .insert(port as u16);
    }
    let _ = app.emit("ports-changed", &project);
    Ok(())
}

#[tauri::command(async)]
pub fn clear_port_suggestions(
    app: AppHandle,
    state: State<'_, PortFwdState>,
    project: String,
) -> Result<(), String> {
    {
        let mut s = state.suggestions.lock().unwrap();
        let ports: Vec<u16> = s
            .suggested
            .get(&project)
            .map(|set| set.iter().copied().collect())
            .unwrap_or_default();
        let d = s.dismissed.entry(project.clone()).or_default();
        for p in ports {
            d.insert(p);
        }
    }
    let _ = app.emit("ports-changed", &project);
    Ok(())
}

fn mark_port_suggested(suggestions: &Arc<Mutex<SuggestionState>>, project: &str, port: u16) {
    suggestions
        .lock()
        .unwrap()
        .suggested
        .entry(project.to_string())
        .or_default()
        .insert(port);
}

fn unmark_port_suggested(suggestions: &Arc<Mutex<SuggestionState>>, project: &str, port: u16) {
    let mut s = suggestions.lock().unwrap();
    if let Some(set) = s.suggested.get_mut(project) {
        set.remove(&port);
        if set.is_empty() {
            s.suggested.remove(project);
        }
    }
}

// ---- lifecycle teardown (called from services.rs / lib.rs via app.state) ----

/// Stop a project's forwards + poller + wipe its suggestion state (Go
/// stopProjectPortForwards + stopPortPoller).
pub fn stop_project_forwards(app: &AppHandle, project: &str) {
    let state = app.state::<PortFwdState>();
    stop_poller(&state, project);
    // Bump before draining: an in-flight forward_impl either registered
    // already (drained below) or sees the new epoch and aborts.
    *state
        .epochs
        .lock()
        .unwrap()
        .entry(project.to_string())
        .or_insert(0) += 1;
    let pids: Vec<u32> = {
        let mut f = state.forwards.lock().unwrap();
        f.remove(project)
            .map(|v| v.into_iter().map(|e| e.pid).collect())
            .unwrap_or_default()
    };
    for pid in pids {
        osproc::kill(pid);
    }
    state.reopening.lock().unwrap().remove(project);
    remember(&state);
    {
        let mut s = state.suggestions.lock().unwrap();
        s.suggested.remove(project);
        s.dismissed.remove(project);
    }
    let _ = app.emit("ports-changed", project);
}

/// Kill every forward + stop every poller across all projects (Go
/// stopAllPortForwards + stopAllPortPollers). No emit.
pub fn stop_all_forwards(app: &AppHandle) {
    let state = app.state::<PortFwdState>();
    for stop in state.pollers.lock().unwrap().drain().map(|(_, s)| s) {
        stop.store(true, Ordering::Relaxed);
    }
    // Every in-flight forward_impl created its project's epoch entry before
    // spawning, so bumping the existing entries reaches all of them.
    for e in state.epochs.lock().unwrap().values_mut() {
        *e += 1;
    }
    state.reopening.lock().unwrap().clear();
    let all: HashMap<String, Vec<Forward>> = std::mem::take(&mut state.forwards.lock().unwrap());
    for (_, v) in all {
        for e in v {
            osproc::kill(e.pid);
        }
    }
}

/// The app is quitting: kill every tunnel, the ones still starting too, and
/// refuse new ones, but keep the record so the next launch reopens them.
pub fn stop_on_exit(app: &AppHandle) {
    let starting = begin_quit(&app.state::<PortFwdState>());
    stop_all_forwards(app);
    for pid in starting {
        osproc::kill(pid);
    }
}

/// Mark the app quitting and hand over the tunnels still starting, to kill.
fn begin_quit(state: &PortFwdState) -> HashSet<u32> {
    let mut starting = state.starting.lock().unwrap();
    state.quitting.store(true, Ordering::SeqCst);
    std::mem::take(&mut *starting)
}

/// Put a spawned tunnel on the starting list, under the lock the quit takes the
/// list with: either the quit sees it, or this sees the quit and says no.
fn track_starting(state: &PortFwdState, pid: u32) -> bool {
    let mut starting = state.starting.lock().unwrap();
    if state.quitting.load(Ordering::SeqCst) {
        return false;
    }
    starting.insert(pid);
    true
}

/// Take a spawned tunnel off the starting list. False once the quit has taken
/// it, and with it the kill.
fn unstart(state: &PortFwdState, pid: u32) -> bool {
    state.starting.lock().unwrap().remove(&pid)
}

// ---- port poller + PTY-output sniff + auto-forward -------------------------

fn stop_poller(state: &PortFwdState, project: &str) {
    if let Some(stop) = state.pollers.lock().unwrap().remove(project) {
        stop.store(true, Ordering::Relaxed);
    }
}

/// Begin polling a remote project's listening ports (idempotent, remote-only).
/// Declared service ports auto-forward; undeclared ones surface as suggestions.
pub fn start_port_poller(app: &AppHandle, project: &str) {
    let info = match config::spawn_info(project) {
        Ok(i) if i.is_remote => i,
        _ => return, // local projects / load errors don't poll
    };
    let state = app.state::<PortFwdState>();
    let stop = {
        let mut p = state.pollers.lock().unwrap();
        if p.contains_key(project) {
            return; // already polling
        }
        let stop = Arc::new(AtomicBool::new(false));
        p.insert(project.to_string(), stop.clone());
        stop
    };
    let app = app.clone();
    let project = project.to_string();
    let session = info.session.clone();
    let ssh = info.ssh.clone();
    let declared = config::declared_service_ports_of(&info);
    std::thread::spawn(move || run_poller(app, project, session, ssh, declared, stop));
}

/// On startup, resume pollers for remote projects whose session is still
/// alive (so suggestions repopulate without a Stop/Start cycle), each after the
/// tunnels it had when the app quit are back. The record of a project that
/// stopped while the app was away (a reboot, a lost daemon) is dropped.
pub fn resume_port_pollers(app: &AppHandle) {
    let running: Vec<String> = config::project_names()
        .into_iter()
        .filter(|name| {
            config::spawn_info(name)
                .is_ok_and(|info| info.is_remote && crate::sessions::session_exists(&info.session))
        })
        .collect();
    let mut saved = crate::portforwardstore::load();
    saved.retain(|project, _| running.contains(project));
    crate::portforwardstore::save(&saved);
    for name in running {
        let forwards = saved.remove(&name).unwrap_or_default();
        let app = app.clone();
        std::thread::spawn(move || {
            restore_forwards(&app, &name, &forwards);
            start_port_poller(&app, &name);
        });
    }
}

/// Reopen a project's tunnels on the local ports they had, so a page the user
/// had open keeps working, or on a fresh one where that port was taken.
fn restore_forwards(app: &AppHandle, project: &str, saved: &[PortForward]) {
    let state = app.state::<PortFwdState>();
    for pf in saved {
        let epoch = armed_epoch(&state, project);
        let remote = i64::from(pf.remote_port);
        if forward_impl(
            app,
            &state,
            project,
            remote,
            i64::from(pf.local_port),
            epoch,
        )
        .is_err()
        {
            let _ = forward_impl(app, &state, project, remote, 0, epoch);
        }
    }
}

fn run_poller(
    app: AppHandle,
    project: String,
    session: String,
    ssh: config::SshSettings,
    declared: HashSet<u16>,
    stop: Arc<AtomicBool>,
) {
    let mut first = true;
    while !stop.load(Ordering::Relaxed) {
        if !crate::sessions::session_exists(&session) {
            // Session gone without an explicit Stop (panes exited, killed
            // externally): tear down as Stop would instead of probing forever.
            stop_project_forwards(&app, &project);
            return;
        }
        let ports = fetch_listening_ports(&ssh, &declared);
        if stop.load(Ordering::Relaxed) {
            break;
        }
        let state = app.state::<PortFwdState>();
        // First pass: pre-existing listeners aren't suggested (they were up
        // before we started watching) — except declared ports, which still
        // auto-forward, and tunneled ones (restored at launch), which must be
        // suggested again if their tunnel dies. Steady state: observe everything.
        for &p in &ports {
            if first && !declared.contains(&p) && !is_forwarded(&state, &project, p) {
                pre_dismiss(&state.suggestions, &project, p);
            } else {
                observe_port(&app, &state, &project, &declared, p);
            }
        }
        first = false;
        prune_suggestions(&app, &state, &project, &ports);
        drop(state);
        // Interruptible sleep so Stop is responsive (checks the flag every 75ms).
        let deadline = Instant::now() + POLL_INTERVAL;
        while Instant::now() < deadline && !stop.load(Ordering::Relaxed) {
            std::thread::sleep(POLL_SLEEP);
        }
    }
}

/// Run the listing command over ssh and parse the local listening ports.
fn fetch_listening_ports(ssh: &config::SshSettings, declared: &HashSet<u16>) -> Vec<u16> {
    if config::ensure_ssh_control_dir().is_err() {
        return Vec::new();
    }
    // ssh connection args minus -t (we're capturing output, not on a tty).
    let mut args = config::ssh_batch_opts();
    args.extend(config::ssh_args(ssh).into_iter().filter(|a| a != "-t"));
    args.push("-o".into());
    args.push("ConnectTimeout=6".into());
    args.push(LISTING_CMD.into());

    let mut cmd = osproc::command("ssh");
    cmd.args(&args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());
    match run_with_timeout(cmd, POLL_TIMEOUT) {
        Some(out) => parse_listening_ports(&out, ssh, declared),
        None => Vec::new(),
    }
}

/// Spawn a command, read its stdout, and SIGKILL it if it overruns `timeout`.
fn run_with_timeout(mut cmd: Command, timeout: Duration) -> Option<Vec<u8>> {
    let mut child = cmd.spawn().ok()?;
    let mut stdout = child.stdout.take()?;
    let pid = child.id();
    let (tx, rx) = std::sync::mpsc::channel();
    std::thread::spawn(move || {
        let mut buf = Vec::new();
        let _ = std::io::Read::read_to_end(&mut stdout, &mut buf);
        let _ = tx.send(buf);
    });
    match rx.recv_timeout(timeout) {
        Ok(buf) => {
            let _ = child.wait();
            Some(buf)
        }
        Err(_) => {
            osproc::kill(pid);
            let _ = child.wait();
            None
        }
    }
}

/// Parse `ss -tlnH` / `netstat -tln` output: local address is whitespace field 4.
fn parse_listening_ports(
    out: &[u8],
    ssh: &config::SshSettings,
    declared: &HashSet<u16>,
) -> Vec<u16> {
    let text = String::from_utf8_lossy(out);
    let mut seen: HashSet<u16> = HashSet::new();
    let mut ports: Vec<u16> = Vec::new();
    for line in text.lines() {
        let fields: Vec<&str> = line.split_whitespace().collect();
        if fields.len() < 4 {
            continue;
        }
        let Some((host, port)) = split_listen_addr(fields[3]) else {
            continue;
        };
        if !is_local_listen_addr(&host) {
            continue;
        }
        if !should_suggest_port(port, ssh, declared) {
            continue;
        }
        if seen.insert(port) {
            ports.push(port);
        }
    }
    ports
}

/// Split a listen address into (host, port). Handles `*:p`, `0.0.0.0:p`,
/// `127.0.0.1:p`, `[::]:p`, `:::p`. None if no parseable port.
fn split_listen_addr(addr: &str) -> Option<(String, u16)> {
    let (host, port_str) = addr.rsplit_once(':')?;
    let port: u16 = port_str.parse().ok()?;
    let host = host.trim_start_matches('[').trim_end_matches(']');
    let host = if host.is_empty() || host == "*" {
        "0.0.0.0"
    } else {
        host
    };
    Some((host.to_string(), port))
}

fn is_local_listen_addr(host: &str) -> bool {
    matches!(host, "0.0.0.0" | "127.0.0.1" | "::" | "::1")
}

/// Skip the ssh port and (unless declared) privileged ports < 1024.
fn should_suggest_port(port: u16, ssh: &config::SshSettings, declared: &HashSet<u16>) -> bool {
    if port == 0 {
        return false;
    }
    let ssh_port = if ssh.port > 0 { ssh.port as u16 } else { 22 };
    if port == ssh_port {
        return false;
    }
    if declared.contains(&port) {
        return true;
    }
    port >= 1024
}

/// Single entry point for poller + sniffer discoveries: forward declared ports
/// silently, surface undeclared ports as suggestions. Deduped + dismiss-aware.
fn observe_port(
    app: &AppHandle,
    state: &PortFwdState,
    project: &str,
    declared: &HashSet<u16>,
    port: u16,
) {
    // Already tunneled, or about to be again? nothing to do. (forward_impl
    // re-loads ssh from config.)
    if is_forwarded(state, project, port) || reopen::is_reopening(state, project, port) {
        return;
    }
    let epoch = armed_epoch(state, project);
    if !mark_if_new(&state.suggestions, project, port) {
        return; // dismissed, or already suggested
    }
    if declared.contains(&port) {
        auto_forward(app, project, port, epoch);
    } else {
        let _ = app.emit("ports-changed", project);
    }
}

/// Forward a declared port automatically; emit success/failure for the toast.
/// Runs on its own thread — forward_impl blocks up to 4s on the listener probe,
/// and the caller (poller / PTY flush thread) must not stall on that.
fn auto_forward(app: &AppHandle, project: &str, remote_port: u16, epoch: u64) {
    let app = app.clone();
    let project = project.to_string();
    std::thread::spawn(move || {
        let state = app.state::<PortFwdState>();
        match forward_impl(&app, &state, &project, remote_port as i64, 0, epoch) {
            Ok(pf) => {
                let _ = app.emit(
                    "port-auto-forwarded",
                    AutoForwarded {
                        project: project.clone(),
                        remote_port,
                        local_port: pf.local_port,
                    },
                );
            }
            Err(e) => {
                let _ = app.emit(
                    "port-forward-failed",
                    ForwardFailed {
                        project: project.clone(),
                        remote_port,
                        error: e,
                    },
                );
            }
        }
    });
}

/// Sniff localhost URLs from a remote pane's output and observe their ports.
/// Called from the PTY flush path (remote panes only).
pub fn sniff_pane_output(app: &AppHandle, project: &str, declared: &HashSet<u16>, text: &str) {
    if !text.contains("://") {
        return; // cheap pre-filter — skips the regex on ~all output
    }
    let ports = sniff_ports_from_output(text);
    if ports.is_empty() {
        return;
    }
    let state = app.state::<PortFwdState>();
    for port in ports {
        observe_port(app, &state, project, declared, port);
    }
}

/// Extract ports from `http(s)://localhost|127.0.0.1|0.0.0.0:<port>` in `text`,
/// after stripping ANSI escapes that would otherwise split a URL.
fn sniff_ports_from_output(text: &str) -> Vec<u16> {
    static URL_RE: OnceLock<regex::Regex> = OnceLock::new();
    static ANSI_RE: OnceLock<regex::Regex> = OnceLock::new();
    let url = URL_RE.get_or_init(|| {
        regex::Regex::new(r"https?://(?:localhost|127\.0\.0\.1|0\.0\.0\.0):(\d{2,5})\b").unwrap()
    });
    let ansi = ANSI_RE.get_or_init(|| regex::Regex::new(r"\x1b\[[0-9;?]*[ -/]*[@-~]").unwrap());
    let clean = ansi.replace_all(text, "");
    let mut seen: HashSet<u16> = HashSet::new();
    let mut ports = Vec::new();
    for cap in url.captures_iter(&clean) {
        if let Some(p) = cap.get(1).and_then(|m| m.as_str().parse::<u16>().ok()) {
            if p != 0 && seen.insert(p) {
                ports.push(p);
            }
        }
    }
    ports
}

/// Pre-dismiss a baseline port so it's never suggested (poller first pass).
fn pre_dismiss(suggestions: &Arc<Mutex<SuggestionState>>, project: &str, port: u16) {
    suggestions
        .lock()
        .unwrap()
        .dismissed
        .entry(project.to_string())
        .or_default()
        .insert(port);
}

/// Mark a port suggested; returns false if it was dismissed or already present.
fn mark_if_new(suggestions: &Arc<Mutex<SuggestionState>>, project: &str, port: u16) -> bool {
    let mut s = suggestions.lock().unwrap();
    if s.dismissed
        .get(project)
        .map(|d| d.contains(&port))
        .unwrap_or(false)
    {
        return false;
    }
    s.suggested
        .entry(project.to_string())
        .or_default()
        .insert(port)
}

/// Drop suggestions for ports that stopped listening (never touches dismissed).
fn prune_suggestions(app: &AppHandle, state: &PortFwdState, project: &str, listening: &[u16]) {
    let live: HashSet<u16> = listening.iter().copied().collect();
    let changed = {
        let mut s = state.suggestions.lock().unwrap();
        match s.suggested.get_mut(project) {
            Some(set) => {
                let before = set.len();
                set.retain(|p| live.contains(p));
                set.len() != before
            }
            None => false,
        }
    };
    if changed {
        let _ = app.emit("ports-changed", project);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ssh() -> config::SshSettings {
        config::SshSettings {
            host: "host".into(),
            user: "dev".into(),
            port: 0,
            key: String::new(),
            dir: String::new(),
        }
    }

    #[cfg(windows)]
    #[test]
    fn windows_forward_never_prompts() {
        let argv = forward_argv(&ssh(), 4000, 3000);
        assert!(argv.iter().any(|a| a == "BatchMode=yes"), "{argv:?}");
    }

    #[test]
    fn a_taken_local_port_is_refused_when_asked_for_and_avoided_when_not() {
        let held = TcpListener::bind(("127.0.0.1", 0)).unwrap();
        let taken = held.local_addr().unwrap().port();
        let err = local_port_for(taken, 9).unwrap_err();
        assert!(
            err.contains(&format!("localhost:{taken} is already in use")),
            "{err}"
        );
        assert_ne!(local_port_for(0, taken).unwrap(), taken);
        drop(held);
        crate::readyprobe::wait_closed(taken);
        assert_eq!(local_port_for(taken, 9).unwrap(), taken);
        crate::readyprobe::wait_closed(taken);
        assert_eq!(local_port_for(0, taken).unwrap(), taken);
    }

    #[test]
    fn a_forward_never_rides_the_shared_mux() {
        // ssh honors the first -o per keyword, so the first of each must be ours.
        let argv = forward_argv(&ssh(), 4000, 3000);
        let first = |key: &str| argv.iter().find(|a| a.starts_with(key)).cloned();
        assert_eq!(
            first("ControlMaster=").as_deref(),
            Some("ControlMaster=no"),
            "{argv:?}"
        );
        assert_eq!(
            first("ControlPath=").as_deref(),
            Some("ControlPath=none"),
            "{argv:?}"
        );
    }

    #[test]
    fn quitting_takes_the_tunnels_still_starting_and_refuses_new_ones() {
        let state = PortFwdState::default();
        assert!(track_starting(&state, 101));
        assert!(track_starting(&state, 102));
        assert!(
            unstart(&state, 102),
            "a tunnel that finished starting is its own to kill"
        );
        assert_eq!(begin_quit(&state), HashSet::from([101]));
        assert!(
            !unstart(&state, 101),
            "the quit took it, and the kill with it"
        );
        assert!(
            !track_starting(&state, 103),
            "nothing new starts once quitting"
        );
        assert!(state.starting.lock().unwrap().is_empty());
    }

    #[test]
    fn every_tunnel_racing_the_quit_is_taken_by_it_or_refused() {
        for _ in 0..200 {
            let state = Arc::new(PortFwdState::default());
            let trackers: Vec<_> = (0..4u32)
                .map(|t| {
                    let state = state.clone();
                    std::thread::spawn(move || {
                        (0..50)
                            .map(|i| t * 100 + i)
                            .filter(|&pid| track_starting(&state, pid))
                            .collect::<Vec<u32>>()
                    })
                })
                .collect();
            let taken = begin_quit(&state);
            let tracked: HashSet<u32> = trackers
                .into_iter()
                .flat_map(|h| h.join().unwrap())
                .collect();
            assert_eq!(tracked, taken);
            assert!(state.starting.lock().unwrap().is_empty());
        }
    }
}
