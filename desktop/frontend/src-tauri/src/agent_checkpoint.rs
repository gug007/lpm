//! Checkpoints of the files every agent lpm runs works on. As a turn starts and
//! as it ends (the agent's own hooks say when, socketsrv.rs), the agent's
//! folder is saved on a thread of its own (agent_checkpoint_git.rs) and noted
//! against the turn (agent_checkpoint_store.rs), so the turn can be undone
//! later (agent_checkpoint_restore.rs). A folder outside Git, or a worktree
//! that already has saves waiting, is skipped.
use crate::agent_checkpoint_git::{self as cgit, Repo, Snap};
use crate::agent_checkpoint_store::{self as store, Record};
use crate::agent_checkpoint_whose::not_its;
use crate::agentkind::AgentKind;
use crate::rt::AppHandle;
use crate::status::{is_live, now_millis, StatusEntry, STATUS_DONE, STATUS_ERROR};
use std::collections::{HashMap, VecDeque};
use std::sync::{Arc, LazyLock, Mutex};
use std::time::{Duration, Instant};
use tauri::Manager;

/// A folder found outside Git is asked again after this.
const ASK_AGAIN: Duration = Duration::from_secs(300);
/// Saves waiting on one worktree past this are dropped: they'd be stale.
const MAX_WAITING: usize = 2;
/// A save no record holds yet is kept this long before a sweep takes it.
const SWEEP_GRACE_MS: u64 = 10 * 60 * 1000;
const SWEEP_EVERY: Duration = Duration::from_secs(6 * 3600);

#[derive(Clone, Copy, PartialEq)]
enum Phase {
    Start {
        queued: bool,
    },
    End,
    /// Stopped by a key, or its agent went away: the agent says nothing of it.
    Stop,
}

struct Job {
    project: String,
    key: String,
    pane: String,
    /// The turn's own folder, for an agent whose terminal can't say it any more.
    dir: Option<String>,
    at: i64,
    phase: Phase,
}

#[derive(Default)]
struct Worktree {
    /// Held while a save or a restore runs here; the last save, to reuse.
    last: Mutex<Option<Snap>>,
    /// Saves waiting, taken in the order the agents reported, and whether a
    /// thread is taking them.
    queue: Mutex<(VecDeque<(Job, String, Repo)>, bool)>,
    swept: Mutex<Option<Instant>>,
}

static REPOS: LazyLock<Mutex<HashMap<String, (Option<Repo>, Instant)>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
static WORKTREES: LazyLock<Mutex<HashMap<String, Arc<Worktree>>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));
#[cfg(unix)]
static FOLDERS: LazyLock<Mutex<HashMap<(String, i32), String>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

/// A report the status store kept: a turn that just started or just ended.
pub(crate) fn reported(app: &AppHandle, project: &str, held: &StatusEntry) {
    if held.compact || held.pane_id.is_empty() || AgentKind::of_key(&held.key).is_none() {
        return;
    }
    let phase = if is_live(&held.value) && held.turn_start > 0 && held.turn_start == held.timestamp
    {
        Phase::Start { queued: false }
    } else if (held.value == STATUS_DONE || held.value == STATUS_ERROR) && held.ended_at > 0 {
        Phase::End
    } else {
        return;
    };
    let at = if phase == Phase::End {
        held.ended_at
    } else {
        held.turn_start
    };
    spawn(app, project, held, at, phase);
}

/// A prompt that waited for the turn ending now starts its own, with no hook
/// of its own to say so.
pub(crate) fn queued_turn(app: &AppHandle, project: &str, done: &StatusEntry) {
    if done.pane_id.is_empty() || AgentKind::of_key(&done.key).is_none() {
        return;
    }
    let state = app.state::<crate::pty::PtyState>();
    let home = crate::pty::project_of(&state, &done.pane_id).unwrap_or_else(|| project.to_string());
    spawn(
        app,
        &home,
        done,
        now_millis(),
        Phase::Start { queued: true },
    );
}

/// The person stopped the turn `entry` was on (agentturn.rs).
pub(crate) fn stopped(app: &AppHandle, project: &str, entry: &StatusEntry) {
    if entry.pane_id.is_empty() || AgentKind::of_key(&entry.key).is_none() {
        return;
    }
    spawn(app, project, entry, now_millis(), Phase::Stop);
}

/// The agent under `key` went away, maybe in the middle of a turn: it crashed,
/// was killed or quit. A turn still open ends with the files as they are now,
/// or whatever is edited later would pass for the agent's work.
pub(crate) fn gone(app: &AppHandle, project: &str, key: &str) {
    let at = now_millis();
    let open = store::read(|records| {
        store::open_turn(records, key, project, at, false)
            .map(|r| (r.pane.clone(), r.dir.clone()))
    });
    if let Some((pane, dir)) = open {
        start(
            app,
            Job {
                project: project.to_string(),
                key: key.to_string(),
                pane,
                dir: Some(dir),
                at,
                phase: Phase::Stop,
            },
        );
    }
}

/// [`gone`] for every agent on a terminal that is closing.
pub(crate) fn pane_gone(app: &AppHandle, pane: &str) {
    let agents = store::read(|records| store::agents_on(records, pane));
    for (project, key) in agents {
        gone(app, &project, &key);
    }
}

fn spawn(app: &AppHandle, project: &str, entry: &StatusEntry, at: i64, phase: Phase) {
    let job = Job {
        project: project.to_string(),
        key: entry.key.clone(),
        pane: entry.pane_id.clone(),
        dir: None,
        at,
        phase,
    };
    start(app, job);
}

fn start(app: &AppHandle, job: Job) {
    let app = app.clone();
    let _ = std::thread::Builder::new()
        .name("lpm-checkpoint".into())
        .spawn(move || run(&app, job));
}

fn run(app: &AppHandle, job: Job) {
    let dir = job
        .dir
        .clone()
        .or_else(|| folder(app, &job.project, &job.pane));
    let Some(dir) = dir else {
        return;
    };
    let Some(repo) = repo_of(&dir) else {
        return;
    };
    let tree = worktree(&repo.top);
    {
        let mut queue = tree.queue.lock().unwrap();
        if queue.0.len() >= MAX_WAITING {
            return;
        }
        queue.0.push_back((job, dir.clone(), repo.clone()));
        if queue.1 {
            return;
        }
        queue.1 = true;
    }
    loop {
        let next = {
            let mut queue = tree.queue.lock().unwrap();
            let next = queue.0.pop_front();
            queue.1 = next.is_some();
            next
        };
        let Some((job, dir, repo)) = next else {
            break;
        };
        save_turn(app, &tree, &job, &dir, &repo);
    }
    sweep(&tree, &dir, &repo.top);
}

fn save_turn(app: &AppHandle, tree: &Worktree, job: &Job, dir: &str, repo: &Repo) {
    let snap = {
        let mut last = tree.last.lock().unwrap();
        let Ok(snap) = cgit::snapshot(dir, repo, last.as_ref()) else {
            return;
        };
        *last = Some(snap.clone());
        snap
    };
    let session = session_of(app, &job.key, &job.pane);
    if end_open_turn(job, dir, &session, &snap) {
        crate::gitmoved::announce_turn(&job.project);
    }
    if let Phase::Start { queued } = job.phase {
        keep(Record {
            id: store::next_id(job.at),
            session: session.clone(),
            key: job.key.clone(),
            pane: job.pane.clone(),
            project: job.project.clone(),
            dir: dir.to_string(),
            top: repo.top.clone(),
            at: job.at,
            taken: now_millis(),
            start: snap,
            end: None,
            ended: None,
            files: None,
            theirs: Vec::new(),
            taken_back: Vec::new(),
            stopped: false,
            queued,
            undone: false,
            safety: false,
            undid: Vec::new(),
            undid_files: Vec::new(),
        });
    }
    let unnamed = |r: &Record| r.pane == job.pane && r.session.is_empty();
    if !session.is_empty() && store::read(|records| records.iter().any(unnamed)) {
        store::change(|records| {
            for r in records.iter_mut().filter(|r| unnamed(r)) {
                r.session = session.clone();
            }
        });
    }
}

/// Notes a record and lets go of the saves no record holds any more.
pub(crate) fn keep(record: Record) {
    let gone = store::change(|records| {
        records.push(record);
        store::prune(records, now_millis())
    });
    for (dir, ids) in gone {
        cgit::forget(&dir, &ids);
    }
}

/// The newest turn of `job`'s agent still open ends at `snap`: one nothing said
/// the end of is over by the time the next starts. Whether there was one.
fn end_open_turn(job: &Job, dir: &str, session: &str, snap: &Snap) -> bool {
    let open = store::read(|records| {
        let agents_word = job.phase == Phase::End;
        store::open_turn(records, &job.key, &job.project, job.at, agents_word)
            .cloned()
    });
    let Some(turn) = open else {
        return false;
    };
    end_turn(&turn, dir, session, snap, job.phase == Phase::Stop);
    true
}

/// `turn` ended with the files as `snap` has them.
pub(crate) fn end_turn(turn: &Record, dir: &str, session: &str, snap: &Snap, stopped: bool) {
    let ended = now_millis();
    let changed = cgit::changed_files(dir, &turn.start.commit, &snap.commit).ok();
    let session = match turn.session.as_str() {
        "" => session,
        known => known,
    };
    let theirs = not_its(turn, session, changed.as_deref().unwrap_or_default(), ended);
    let files = changed.map(|all| u32::try_from(all.len() - theirs.len()).unwrap_or(u32::MAX));
    store::change(|records| {
        if let Some(r) = records.iter_mut().find(|r| r.id == turn.id) {
            r.end = Some(snap.clone());
            r.ended = Some(ended);
            r.files = files;
            r.theirs.clone_from(&theirs);
            r.stopped = stopped;
        }
    });
}

/// Saves left behind by a run that stopped before noting them.
fn sweep(tree: &Worktree, dir: &str, top: &str) {
    {
        let mut swept = tree.swept.lock().unwrap();
        if swept.is_some_and(|at| at.elapsed() < SWEEP_EVERY) {
            return;
        }
        *swept = Some(Instant::now());
    }
    let held = store::held_in(top);
    let cutoff = crate::gitscratch::now_ms().saturating_sub(SWEEP_GRACE_MS);
    let stray: Vec<String> = cgit::kept_ids(dir)
        .into_iter()
        .filter(|id| !held.contains(id) && id.parse::<u64>().is_ok_and(|at| at < cutoff))
        .collect();
    cgit::forget(dir, &stray);
}

/// Runs `f` with the worktree's last save, no other save or restore running
/// there meanwhile.
pub(crate) fn with_worktree<T>(top: &str, f: impl FnOnce(&mut Option<Snap>) -> T) -> T {
    let tree = worktree(top);
    let mut last = tree.last.lock().unwrap();
    f(&mut last)
}

fn worktree(top: &str) -> Arc<Worktree> {
    WORKTREES
        .lock()
        .unwrap()
        .entry(top.to_string())
        .or_default()
        .clone()
}

pub(crate) fn repo_of(dir: &str) -> Option<Repo> {
    if let Some((repo, at)) = REPOS.lock().unwrap().get(dir) {
        if repo.is_some() || at.elapsed() < ASK_AGAIN {
            return repo.clone();
        }
    }
    let repo = cgit::repo(dir);
    REPOS
        .lock()
        .unwrap()
        .insert(dir.to_string(), (repo.clone(), Instant::now()));
    repo
}

/// Where the tab's agent works: the folder its foreground job is in, a remote
/// tab's project folder on its host, else the project's root.
fn folder(app: &AppHandle, project: &str, pane: &str) -> Option<String> {
    let state = app.state::<crate::pty::PtyState>();
    if let Some(sess) = crate::pty::session(&state, pane) {
        if sess.remote {
            let dir = sess.ssh.as_ref().map(|s| s.dir.trim().to_string());
            return dir.filter(|d| !d.is_empty());
        }
        #[cfg(unix)]
        if let Some(dir) = foreground_folder(&sess, pane) {
            return Some(dir);
        }
    }
    crate::config::project_root(project)
        .ok()
        .map(|(root, _)| root)
        .filter(|root| !root.is_empty())
}

#[cfg(unix)]
fn foreground_folder(sess: &crate::pty::PtySession, pane: &str) -> Option<String> {
    let pid = crate::pty::foreground_leader(sess)?;
    let key = (pane.to_string(), pid);
    if let Some(dir) = FOLDERS.lock().unwrap().get(&key) {
        return Some(dir.clone());
    }
    let dir = crate::procinfo::cwds(&[pid]).remove(&pid)?;
    let mut folders = FOLDERS.lock().unwrap();
    folders.retain(|(p, _), _| p != pane);
    folders.insert(key, dir.clone());
    Some(dir)
}

/// "provider/session" of the conversation the report is from, when known.
fn session_of(app: &AppHandle, key: &str, pane: &str) -> String {
    let Some(agent) = AgentKind::of_key(key) else {
        return String::new();
    };
    let named = key
        .strip_prefix(agent.key_prefix())
        .filter(|id| !id.is_empty() && *id != pane);
    if let (AgentKind::Claude | AgentKind::OpenCode, Some(id)) = (agent, named) {
        return format!("{}/{id}", agent.id());
    }
    app.state::<crate::remote::RemoteHub>()
        .agent_session(pane)
        .filter(|s| s.provider == agent.id())
        .map(|s| s.key())
        .unwrap_or_default()
}
