//! Host half of `lpm exec --on … --with-changes`: an agent on a paired computer
//! runs a command here on the code it has there, uncommitted work included. The
//! code arrives as a Git pack and lands in a folder of lpm's own (runfolder.rs).
//! Runs take turns (runqueue.rs), and one whose results are wanted keeps its
//! turn until they are copied, so the next can't write over them. Held to the
//! same setting as any command from that computer (peer/agentexec.rs).
use super::agentfiles::{policy_of, project_roots};
use super::{agentturn, result_frame, PeerHub};
use crate::handoffhost::{append_piece, MAX_PACK_BYTES};
use crate::ignoredhost::str_arg;
use crate::runfolder::CODE_GONE;
use crate::runfolder::{self, Sent};
use crate::runqueue::{Turn, HEAVY, TURN_GONE};
use crate::runresults::Before;
use crate::runroom::{self, InUse, Short};
use crate::runsetup::Setup;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::mpsc::SyncSender;
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};

/// Advertised in `ready`: this host takes a command's code along with it.
pub(crate) const FEATURE: &str = "agentExecCode";

const TTL_MS: i64 = 10 * 60 * 1000;
/// How long old folders may take to make way: the other computer gives up on the
/// answer after ten minutes, and a new folder may have to be cloned too.
const CLEARS_IN: Duration = Duration::from_secs(5 * 60);

/// Code on its way here, until the command that runs on it claims it.
struct Incoming {
    device: String,
    conn_id: u64,
    repo: String,
    folder: PathBuf,
    _in_use: InUse,
    pack: PathBuf,
    touched_at: i64,
}

impl Drop for Incoming {
    fn drop(&mut self) {
        let _ = std::fs::remove_file(&self.pack);
    }
}

fn arriving() -> MutexGuard<'static, HashMap<String, Incoming>> {
    static REG: OnceLock<Mutex<HashMap<String, Incoming>>> = OnceLock::new();
    REG.get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

/// Whether code for a run is on its way into `place` or a folder in it.
pub(crate) fn is_arriving(place: &Path) -> bool {
    let now = crate::status::now_millis();
    arriving()
        .values()
        .any(|i| now - i.touched_at <= TTL_MS && i.folder.starts_with(place))
}

/// A finished run whose results are being copied: it keeps its turn, and its
/// folder stays readable to the computer it ran for.
struct Held {
    device: String,
    folder: PathBuf,
    _in_use: InUse,
    _turn: Turn,
}

fn held() -> MutexGuard<'static, HashMap<(u64, String), Held>> {
    static HELD: OnceLock<Mutex<HashMap<(u64, String), Held>>> = OnceLock::new();
    HELD.get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

pub(super) fn handle(
    hub: &PeerHub,
    out: &SyncSender<String>,
    device_id: &str,
    conn_id: u64,
    t: &str,
    v: &Value,
) {
    if t == "agentWorkDone" {
        let key = (conn_id, str_arg(v, "id").to_string());
        let finished = held().remove(&key);
        drop(finished);
        let unclaimed = str_arg(v, "work");
        arriving().retain(|id, i| id != unclaimed || i.conn_id != conn_id);
        return;
    }
    let req_id = v.get("reqId").cloned().unwrap_or(Value::Null);
    let policy = policy_of(hub, device_id);
    let (out, device, verb, v) = (out.clone(), device_id.to_string(), t.to_string(), v.clone());
    std::thread::spawn(move || {
        let res = policy.allows_run().and_then(|_| match verb.as_str() {
            "agentWorkOpen" => open(&device, conn_id, &v),
            "agentWorkPut" => put(&device, &v),
            _ => Err(format!("unknown agent request: {verb}")),
        });
        let frame = match res {
            Ok(value) => result_frame(&req_id, true, value),
            Err(e) => result_frame(&req_id, false, Value::String(e)),
        };
        let _ = out.send(frame);
    });
}

/// A project here of the repository `repo` names, to start its folder from.
fn project_like(repo: &str) -> Option<PathBuf> {
    project_roots().into_iter().find(|root| {
        root.join(".git").exists()
            && crate::ignoredpath::origin_of(root)
                .is_some_and(|url| crate::ignoredpath::repo_key(&url) == repo)
    })
}

/// Ready the folder for the code, on a disk with room for it, and say what it
/// already has.
fn open(device: &str, conn_id: u64, v: &Value) -> Result<Value, String> {
    let now = crate::status::now_millis();
    arriving().retain(|_, i| now - i.touched_at <= TTL_MS);
    let (repo, origin) = (str_arg(v, "repo"), str_arg(v, "origin"));
    if repo.is_empty() {
        return Err("the code has no repository to go to".into());
    }
    let base = runfolder::base()?;
    runfolder::reap(&base);
    let folder = runfolder::locate(&base, device, repo, str_arg(v, "name"));
    let in_use = InUse::of(&folder);
    if !agentturn::has_room(conn_id, &folder) {
        let since = Instant::now();
        make_room(&folder, &|| since.elapsed() < CLEARS_IN)?;
    }
    let origin = Some(origin).filter(|o| !o.is_empty());
    runfolder::prepare(&folder, origin, || project_like(repo))?;
    let have = runfolder::haves(&folder.to_string_lossy());
    let id = uuid::Uuid::new_v4().to_string();
    let pack = std::env::temp_dir().join(format!("lpm-run-pack-{id}"));
    let incoming = Incoming {
        device: device.to_string(),
        conn_id,
        repo: repo.to_string(),
        folder,
        _in_use: in_use,
        pack,
        touched_at: crate::status::now_millis(),
    };
    arriving().insert(id.clone(), incoming);
    Ok(json!({ "id": id, "have": have }))
}

fn make_room(folder: &Path, wanted: &dyn Fn() -> bool) -> Result<(), String> {
    let on = |short: Short| short.on(&super::machine_name());
    runroom::make(folder, wanted, &mut || {}).map_err(on)
}

fn put(device: &str, v: &Value) -> Result<Value, String> {
    let pack = {
        let mut list = arriving();
        let incoming = list
            .get_mut(str_arg(v, "id"))
            .filter(|i| i.device == device)
            .ok_or(CODE_GONE)?;
        incoming.touched_at = crate::status::now_millis();
        incoming.pack.clone()
    };
    append_piece(&pack, str_arg(v, "b64"), MAX_PACK_BYTES)?;
    Ok(json!({}))
}

/// The code a command runs on, as its `agentExec` frame names it.
pub(super) struct Work {
    incoming: Incoming,
    sent: Sent,
    /// Where in the folder the command starts.
    sub: String,
    keep: bool,
    /// What it brings back, from the folder; a computer from before it was sent
    /// names nothing.
    bring: Vec<String>,
    setup: Option<Setup>,
    /// Its turn, when it waited for one before it sent the code.
    turn: Option<Turn>,
}

/// A command's place in line, with its code in the folder.
pub(super) struct Landed {
    pub(super) folder: PathBuf,
    pub(super) cwd: PathBuf,
    target: String,
    keep: bool,
    before: Before,
    /// The setup script this folder still needs.
    pub(super) setup: Option<Setup>,
    in_use: InUse,
    turn: Turn,
}

/// The code `v`, an `agentExec` frame, came with; None for a plain command.
pub(super) fn claim(device: &str, conn_id: u64, v: &Value) -> Result<Option<Work>, String> {
    let Some(work) = v.get("work").filter(|w| w.is_object()) else {
        return Ok(None);
    };
    let sub = str_arg(work, "sub").trim_end_matches('/').to_string();
    if !sub.is_empty() {
        crate::ignoredpath::clean_rel(&sub)?;
    }
    let mut list = arriving();
    let id = str_arg(work, "id");
    if list.get(id).is_none_or(|i| i.device != device) {
        return Err(CODE_GONE.into());
    }
    let incoming = list.remove(id).ok_or(CODE_GONE)?;
    drop(list);
    let turn = match str_arg(work, "turn") {
        "" => None,
        turn => Some(agentturn::take(conn_id, turn).ok_or(TURN_GONE)?),
    };
    let setup = Setup::from_frame(&work["setup"], || project_like(&incoming.repo));
    Ok(Some(Work {
        incoming,
        setup,
        sent: Sent {
            head: str_arg(work, "head").to_string(),
            snapshot: Some(str_arg(work, "snapshot").to_string()).filter(|s| !s.is_empty()),
        },
        sub,
        keep: work["keep"].as_bool().unwrap_or(false),
        bring: serde_json::from_value(work["bring"].clone()).unwrap_or_default(),
        turn,
    }))
}

impl Work {
    /// Wait for a turn, then put the code in the folder. None when the command
    /// was stopped before it got there.
    pub(super) fn land(
        self,
        command: &str,
        wanted: &dyn Fn() -> bool,
        behind: impl FnMut(&str),
    ) -> Result<Option<Landed>, String> {
        let folder = &self.incoming.folder;
        let turn = match self.turn {
            Some(turn) => turn,
            None => {
                let Some(turn) = HEAVY.turn(command, wanted, behind) else {
                    return Ok(None);
                };
                // The runs before it may have filled the disk.
                make_room(folder, wanted)?;
                turn
            }
        };
        let pack = Some(self.incoming.pack.as_path()).filter(|p| p.is_file());
        runfolder::land(&folder.to_string_lossy(), pack, &self.sent)?;
        let cwd = if self.sub.is_empty() {
            folder.clone()
        } else {
            crate::ignoredpath::resolve(folder, &self.sub)?
        };
        if !cwd.is_dir() {
            return Err(crate::agentcode::not_sent(&self.sub));
        }
        Ok(Some(Landed {
            folder: folder.clone(),
            cwd,
            target: self.sent.target().to_string(),
            keep: self.keep,
            before: Before::of(folder, &self.bring),
            setup: self.setup.filter(|setup| setup.is_due(folder)),
            in_use: InUse::of(folder),
            turn,
        }))
    }
}

impl Landed {
    /// What the run changed of the code it was sent, when its results are wanted,
    /// and after one that `failed` those it never touched.
    pub(super) fn results(&self, failed: bool) -> Option<Value> {
        self.keep.then(|| {
            let root = self.folder.to_string_lossy();
            match runfolder::changed_since(&root, &self.target) {
                Ok(changed) if failed => json!({ "root": root, "changed": changed,
                    "untouched": self.before.untouched(&self.folder) }),
                Ok(changed) => json!({ "root": root, "changed": changed }),
                Err(e) => json!({ "root": root, "changed": [], "error": e }),
            }
        })
    }

    /// Keep the turn until `agentWorkDone`, or until the connection goes.
    pub(super) fn hold(self, conn_id: u64, id: &str, device: &str) {
        let holding = Held {
            device: device.to_string(),
            folder: self.folder,
            _in_use: self.in_use,
            _turn: self.turn,
        };
        held().insert((conn_id, id.to_string()), holding);
    }
}

/// Whether `device` may read `path` now: the folder its last run finished in. A
/// copy names its `run`, so one that comes late doesn't get the files of the run
/// after it, which used the same folder. An lpm from before that names none.
pub(super) fn readable(device: &str, run: &str, path: &Path) -> bool {
    held().iter().any(|((_, id), h)| {
        h.device == device
            && (run.is_empty() || id == run)
            && std::fs::canonicalize(&h.folder).is_ok_and(|f| f == path)
    })
}

/// A command was stopped, perhaps while it waited for its turn.
pub(super) fn recheck() {
    HEAVY.recheck();
}

pub(super) fn drop_conn(conn_id: u64) {
    arriving().retain(|_, i| i.conn_id != conn_id);
    let gone: Vec<Held> = {
        let mut list = held();
        let keys: Vec<_> = list
            .keys()
            .filter(|(c, _)| *c == conn_id)
            .cloned()
            .collect();
        keys.iter().filter_map(|k| list.remove(k)).collect()
    };
    drop(gone);
}

#[cfg(test)]
pub(super) use tests::{hold_for_test, next_for_test};

#[cfg(test)]
#[path = "agentwork_tests.rs"]
mod tests;
