// Host half of an agent's command (`lpm exec --on`): an agent on a paired
// computer runs a command here, as this account, once this machine lets that
// computer's agents run commands. The computer it came from has already had a
// person allow it (agentexec.rs); this side holds it to its own setting, says
// on screen that it runs, and keeps it in the log.
//
// The command runs through the same login shell as actions, in its own session,
// with nothing on stdin. What it prints goes back as `agentExecOut`
// frames, and its exit code as the request's result. It is stopped when the
// computer asks (`agentExecKill`) or its connection goes, with a hangup, as a
// closed terminal would stop it. A command that brought its code along waits for
// its turn first and runs in that code's folder (agentwork.rs).
use super::agentfiles::{policy_of, SERVED_EVENT};
use super::agentstart::{Filter, Start};
use super::{agentwork, result_frame, PeerHub};
use crate::disk::run_trim::Run;
use crate::rt::AppHandle;
use crate::runsetup;
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap, VecDeque};
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::{Child, ExitStatus, Stdio};
use std::sync::mpsc::{channel, Receiver, Sender, SyncSender};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::Emitter;

const CHUNK: usize = 32 * 1024;
/// How long output may still come after the command exits.
const LINGER: Duration = Duration::from_secs(2);

type Key = (u64, String);

/// (connection, command id) → the shell the command runs in, once it has
/// started. A command that isn't here anymore was stopped.
fn running() -> &'static Mutex<HashMap<Key, Option<u32>>> {
    static RUNNING: OnceLock<Mutex<HashMap<Key, Option<u32>>>> = OnceLock::new();
    RUNNING.get_or_init(|| Mutex::new(HashMap::new()))
}

/// Stops that came before their command: the two are sent from different threads.
/// Most are for one that was over already, so only the last few are kept.
static EARLY: Mutex<VecDeque<Key>> = Mutex::new(VecDeque::new());
const EARLY_MOST: usize = 64;

/// A command's entry in [`running`], there until it is over.
struct Listed(Key);

impl Listed {
    fn new(key: Key) -> Self {
        let mut list = running().lock().unwrap();
        if !EARLY.lock().unwrap().contains(&key) {
            list.insert(key.clone(), None);
        }
        Listed(key)
    }

    fn wanted(&self) -> bool {
        running().lock().unwrap().contains_key(&self.0)
    }

    /// Note the shell it runs in; false when it was stopped before it started.
    fn started(&self, pid: u32) -> bool {
        match running().lock().unwrap().get_mut(&self.0) {
            Some(shell) => {
                *shell = Some(pid);
                true
            }
            None => false,
        }
    }

    /// Its shell is gone, so its pid may be another process's by now.
    fn ended(&self) {
        if let Some(shell) = running().lock().unwrap().get_mut(&self.0) {
            *shell = None;
        }
    }
}

impl Drop for Listed {
    fn drop(&mut self) {
        running().lock().unwrap().remove(&self.0);
    }
}

fn stop(pid: u32) {
    crate::proctree::hang_up_tree_async(pid as i32);
}

fn kill(key: Key) {
    let mut list = running().lock().unwrap();
    let stopped = list.remove(&key);
    if stopped.is_none() {
        let mut early = EARLY.lock().unwrap();
        early.push_back(key);
        if early.len() > EARLY_MOST {
            early.pop_front();
        }
    }
    drop(list);
    match stopped {
        Some(Some(pid)) => stop(pid),
        Some(None) => agentwork::recheck(),
        None => {}
    }
}

/// Stop every command the connection `conn_id` was running here.
pub(crate) fn drop_conn(conn_id: u64) {
    let pids: Vec<u32> = {
        let mut map = running().lock().unwrap();
        let keys: Vec<_> = map.keys().filter(|(c, _)| *c == conn_id).cloned().collect();
        keys.iter()
            .filter_map(|k| map.remove(k).flatten())
            .collect()
    };
    pids.into_iter().for_each(stop);
    agentwork::recheck();
}

pub(super) fn handle(
    app: &AppHandle,
    hub: &PeerHub,
    out: &SyncSender<String>,
    device_id: &str,
    conn_id: u64,
    t: &str,
    v: &Value,
) {
    let id = v["id"].as_str().unwrap_or_default().to_string();
    if t == "agentExecKill" {
        kill((conn_id, id));
        return;
    }
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let policy = policy_of(hub, device_id);
    let from = From {
        machine: hub.device_name(device_id),
        device: device_id.to_string(),
        conn_id,
    };
    // Listed now, so a stop that arrives right after it isn't missed.
    let listed = Listed::new((conn_id, id));
    let (app, out, v) = (app.clone(), out.clone(), v.clone());
    std::thread::spawn(move || {
        let res = policy
            .allows_run()
            .and_then(|_| run(&app, &out, &from, &listed, &v));
        let frame = match res {
            Ok(value) => result_frame(&req_id, true, value),
            Err(e) => result_frame(&req_id, false, Value::String(e)),
        };
        let _ = out.send(frame);
    });
}

/// The computer a command came from.
struct From {
    machine: String,
    device: String,
    conn_id: u64,
}

/// The folder a command starts in: `raw` with `~` read as this account's home,
/// which is also where it starts when nothing is named.
fn folder(raw: &str) -> Result<PathBuf, String> {
    let raw = raw.trim();
    let expanded = crate::config::expand_home(if raw.is_empty() { "~" } else { raw });
    let path = Path::new(&expanded);
    if !path.is_absolute() {
        return Err(format!("{raw} isn't a full path on the other computer"));
    }
    match std::fs::canonicalize(path) {
        Ok(found) if found.is_dir() => Ok(found),
        Ok(_) => Err(format!("{raw} isn't a folder on the other computer")),
        Err(_) => Err(format!("{raw} isn't there on the other computer")),
    }
}

type Env = BTreeMap<&'static str, String>;

/// As `lpm exec` sets it for a run on its own computer (cli/src/exec_here.rs): a
/// run that a command starts in turn would wait for that command.
const IN_TURN: &str = "LPM_EXEC_IN_TURN";

fn spawn(command: &str, start: &Start, cwd: &Path, env: &Env) -> std::io::Result<Child> {
    let mut cmd = crate::shellpath::login_line(cwd, &start.line(command));
    cmd.envs(env)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(unix)]
    crate::osproc::detach(&mut cmd);
    cmd.spawn()
}

/// Streams of their own, beside the command's "o" and "e": what the setup script
/// prints, and lpm's word on the run. Sent as "e" with this in `of`, which an lpm
/// from before them takes for the command's stderr.
const SETUP: &str = "setup";
const NOTE: &str = "note";

fn out_frame(id: &str, stream: &str, bytes: &[u8]) -> String {
    let mut frame = json!({ "t": "agentExecOut", "id": id, "s": stream, "d": B64.encode(bytes) });
    if [SETUP, NOTE].contains(&stream) {
        frame["s"] = json!("e");
        frame["of"] = json!(stream);
    }
    frame.to_string()
}

/// Send what `pipe` prints once the command has started as `agentExecOut` frames,
/// waiting for room so nothing is dropped. `done` goes when the pipe ends.
fn pass_on(
    mut pipe: impl Read + Send + 'static,
    out: SyncSender<String>,
    id: String,
    stream: &'static str,
    mut filter: Filter,
    done: Sender<()>,
) {
    std::thread::spawn(move || {
        let _done = done;
        let mut buf = vec![0u8; CHUNK];
        loop {
            let (bytes, ended) = match pipe.read(&mut buf) {
                Err(e) if e.kind() == std::io::ErrorKind::Interrupted => continue,
                Ok(0) | Err(_) => (filter.rest(), true),
                Ok(n) => (filter.pass(&buf[..n]), false),
            };
            if !bytes.is_empty() && out.send(out_frame(&id, stream, &bytes)).is_err() {
                return;
            }
            if ended {
                return;
            }
        }
    });
}

/// Wait for what the command printed to arrive, but not for a process it left
/// running in the background, which holds its output open for as long as it
/// lives: every reader has ended once their `done`s are all gone.
fn drain(done: &Receiver<()>) {
    let _ = done.recv_timeout(LINGER);
}

/// Run `command` to its end, sending what it prints as the `streams` named for
/// its stdout and stderr, in the order it came when they are the same.
fn follow(
    command: &str,
    cwd: &Path,
    env: &Env,
    streams: [&'static str; 2],
    out: &SyncSender<String>,
    listed: &Listed,
) -> Result<ExitStatus, String> {
    let id = &listed.0 .1;
    let start = Start::new().together(streams[0] == streams[1]);
    let mut child =
        spawn(command, &start, cwd, env).map_err(|e| format!("couldn't start the command: {e}"))?;
    if !listed.started(child.id()) {
        stop(child.id());
    }
    let (done, ended) = channel();
    if let Some(pipe) = child.stdout.take() {
        let filter = start.filter();
        pass_on(
            pipe,
            out.clone(),
            id.clone(),
            streams[0],
            filter,
            done.clone(),
        );
    }
    if let Some(pipe) = child.stderr.take() {
        pass_on(
            pipe,
            out.clone(),
            id.clone(),
            streams[1],
            start.filter(),
            done,
        );
    }
    let status = child.wait();
    listed.ended();
    drain(&ended);
    status.map_err(|e| e.to_string())
}

/// Run the setup script a folder still needs, saying so on the command's stderr.
/// The command runs even when that fails: it may not need what the script does.
fn set_up(
    landed: &agentwork::Landed,
    out: &SyncSender<String>,
    listed: &Listed,
) -> Result<(), String> {
    let Some(setup) = &landed.setup else {
        return Ok(());
    };
    let say = |line: &str| {
        let _ = out.send(out_frame(&listed.0 .1, NOTE, format!("{line}\n").as_bytes()));
    };
    say(&setup.said());
    let cwd = setup.runs_in(&landed.folder);
    let mut env = setup.env();
    env.insert(IN_TURN, "1".into());
    setup.begins(&landed.folder);
    let status = follow(&setup.command, &cwd, &env, [SETUP, SETUP], out, listed);
    if !listed.wanted() {
        return Err(STOPPED.into());
    }
    match status {
        Ok(status) if status.success() => setup.is_done(&landed.folder),
        Ok(_) => say(runsetup::FAILED),
        Err(e) => say(&format!("{} {e}", runsetup::FAILED)),
    }
    Ok(())
}

fn run(
    app: &AppHandle,
    out: &SyncSender<String>,
    from: &From,
    listed: &Listed,
    v: &Value,
) -> Result<Value, String> {
    let id = listed.0 .1.as_str();
    let command = v["command"].as_str().unwrap_or_default();
    if command.trim().is_empty() || id.is_empty() {
        return Err("there is no command to run".into());
    }
    let landed = match agentwork::claim(&from.device, from.conn_id, v)? {
        Some(work) => {
            let state = |state: &str, behind: &str| {
                let frame = json!({ "t": "agentExecState", "id": id, "state": state,
                    "behind": behind });
                let _ = out.send(frame.to_string());
            };
            let landed = work.land(command, &|| listed.wanted(), |what| state("queued", what))?;
            state("started", "");
            Some(landed.ok_or(STOPPED)?)
        }
        None => None,
    };
    let cwd = match &landed {
        Some(landed) => landed.cwd.clone(),
        None => folder(v["cwd"].as_str().unwrap_or_default())?,
    };
    let cwd_text = cwd.to_string_lossy().into_owned();
    let entry = json!({ "side": "host", "machine": from.machine, "op": "run", "command": command,
        "cwd": cwd_text });
    let _ = app.emit(SERVED_EVENT, &entry);
    let mut env = Env::new();
    let run = landed.as_ref().map(|landed| Run::of(&landed.folder));
    if let Some(why) = run.as_ref().and_then(Run::slow_because) {
        let _ = out.send(out_frame(id, NOTE, format!("{why}\n").as_bytes()));
    }
    if let Some(landed) = &landed {
        set_up(landed, out, listed)?;
        env.insert(IN_TURN, "1".into());
    }
    let err = if v["together"] == true { "o" } else { "e" };
    let status = follow(command, &cwd, &env, ["o", err], out, listed)?;
    #[cfg(unix)]
    let signal = std::os::unix::process::ExitStatusExt::signal(&status);
    #[cfg(not(unix))]
    let signal: Option<i32> = None;
    let mut logged = entry;
    logged["code"] = json!(status.code());
    crate::agentfiles::log(logged);
    let mut reply = json!({ "code": status.code(), "signal": signal, "cwd": cwd_text });
    if let Some(landed) = landed {
        if status.success() {
            crate::runroom::measure_new(&landed.folder);
        }
        if let Some(results) = landed.results(!status.success()) {
            reply["results"] = results;
            // Under the list's lock: a connection that went has been taken off
            // it, and would never give the turn back.
            let list = running().lock().unwrap();
            if list.contains_key(&listed.0) {
                landed.hold(from.conn_id, id, &from.device);
            }
        }
    }
    Ok(reply)
}

const STOPPED: &str = "the command was stopped before it ran";

#[cfg(test)]
#[path = "agentexec_tests.rs"]
mod tests;
