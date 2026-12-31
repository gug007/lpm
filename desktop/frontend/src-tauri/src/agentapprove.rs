// A person's yes before an agent copies files to or runs a command on another
// computer (agentcp.rs, agentexec.rs). The agent waits here while lpm shows
// what it would do; "for this tab" is remembered against the tab's shell, so it
// ends with the tab and is never handed to a process outside it, and a copy's
// yes never lets the tab run commands. A yes for the whole project is kept with
// the project's computers (agentgrant.rs).
use crate::agentexec::TICK;
use crate::rt::AppHandle;
use serde::Serialize;
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{sync_channel, Receiver, RecvTimeoutError, SyncSender};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager};

pub(crate) const REQUEST_EVENT: &str = "agent-files-request";
const WAIT: Duration = Duration::from_secs(5 * 60);
const NOT_NEEDED: &str = "the question is no longer needed";

/// Which yes a tab holds: a copy's never covers commands.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash)]
pub(crate) enum Kind {
    Copy,
    Run,
}

/// What a request would do on the other computer.
#[derive(Serialize, Clone)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub(crate) enum What {
    Copy {
        /// Copying from the other computer to this one.
        pulling: bool,
        from: String,
        to: String,
        files: u64,
        bytes: u64,
        /// Files among them that always need a yes, as the other computer names them.
        sensitive: Vec<String>,
        replaces: bool,
    },
    /// A command, and the folder there it starts in (`Studio:~/app`).
    Run {
        command: String,
        cwd: String,
        /// The folder here whose code goes along, uncommitted changes included,
        /// and what comes back into it (`--with-changes`, `--bring`).
        #[serde(skip_serializing_if = "Option::is_none")]
        code: Option<String>,
        #[serde(skip_serializing_if = "Vec::is_empty")]
        brings: Vec<String>,
        /// The script that may run there before it (runsetup.rs).
        #[serde(skip_serializing_if = "Option::is_none")]
        setup: Option<String>,
        /// How many parts the command is split into (agentbatch.rs).
        #[serde(skip_serializing_if = "Option::is_none")]
        parts: Option<u32>,
    },
}

impl What {
    /// The notice shown when nobody is looking at lpm.
    fn notice(&self, machine: &str) -> (&'static str, String) {
        match self {
            What::Copy { pulling, files, .. } => {
                let way = if *pulling { "from" } else { "to" };
                (
                    "An agent wants to copy files",
                    format!(
                        "{} {way} {machine}. Open lpm to allow or deny it.",
                        count(*files)
                    ),
                )
            }
            What::Run { command, .. } => (
                "An agent wants to run a command",
                format!("On {machine}: {command}. Open lpm to allow or deny it."),
            ),
        }
    }

    /// (what it is, what didn't happen) for a sentence about it.
    fn words(&self) -> (&'static str, &'static str) {
        match self {
            What::Copy { .. } => ("the copy", "nothing was copied"),
            What::Run { .. } => ("the command", "nothing ran"),
        }
    }
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Request {
    pub id: String,
    pub machine: String,
    #[serde(flatten)]
    pub what: What,
    /// Who asks: the agent and project of the tab, when lpm could tell.
    pub agent: String,
    pub project: String,
    /// The tab that asks, when lpm could tell.
    pub pane: String,
    /// Whether "for this tab" may be offered: the tab is known and nothing in
    /// the request always asks.
    pub tab_grant: bool,
    /// Whether a yes for every agent in the project may be offered (agentgrant.rs).
    pub project_grant: bool,
}

impl Request {
    /// `what` on `machine`, asked by `who` from `project`; "for this tab" is
    /// offered when lpm knows the tab and `grantable`.
    pub(crate) fn new(
        who: &Caller,
        project: &str,
        machine: &str,
        what: What,
        grantable: bool,
    ) -> Self {
        let known = who.tab.is_some();
        let pane = who.tab.as_ref().map(|(pane, _)| pane.clone());
        Request {
            id: uuid::Uuid::new_v4().to_string(),
            machine: machine.to_string(),
            what,
            agent: who.agent.clone(),
            project: if known {
                project.to_string()
            } else {
                String::new()
            },
            pane: pane.unwrap_or_default(),
            tab_grant: known && grantable,
            project_grant: false,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Decision {
    Deny,
    Once,
    Tab,
    /// For commands, and every agent in the tab's project.
    Project,
}

struct Pending {
    req: Request,
    answer: SyncSender<Decision>,
}

fn pending() -> &'static Mutex<Vec<Pending>> {
    static PENDING: OnceLock<Mutex<Vec<Pending>>> = OnceLock::new();
    PENDING.get_or_init(|| Mutex::new(Vec::new()))
}

type GrantKey = (String, String, Kind);

/// (tab, machine, kind) → the tab's shell when it was allowed.
fn grants() -> &'static Mutex<HashMap<GrantKey, i32>> {
    static GRANTS: OnceLock<Mutex<HashMap<GrantKey, i32>>> = OnceLock::new();
    GRANTS.get_or_init(|| Mutex::new(HashMap::new()))
}

pub(crate) fn granted(kind: Kind, pane: &str, slug: &str, shell: i32) -> bool {
    grants()
        .lock()
        .unwrap()
        .get(&(pane.to_string(), slug.to_string(), kind))
        == Some(&shell)
}

pub(crate) fn grant(kind: Kind, pane: &str, slug: &str, shell: i32) {
    grants()
        .lock()
        .unwrap()
        .insert((pane.to_string(), slug.to_string(), kind), shell);
}

/// Who asks, when lpm can tell: the tab the caller runs in, its shell, and the
/// agent above it.
pub(crate) struct Caller {
    pub tab: Option<(String, i32)>,
    pub agent: String,
}

impl Caller {
    pub(crate) fn granted(&self, kind: Kind, slug: &str) -> bool {
        self.tab
            .as_ref()
            .is_some_and(|(pane, shell)| granted(kind, pane, slug, *shell))
    }

    /// Note `decision` for the rest of the tab's life when it was "for this tab".
    pub(crate) fn keep(&self, decision: Decision, kind: Kind, slug: &str) {
        if let (Decision::Tab, Some((pane, shell))) = (decision, &self.tab) {
            grant(kind, pane, slug, *shell);
        }
    }
}

/// The caller of a socket request whose process is `peer`, if it runs inside
/// the lpm tab `pane` it claims.
pub(crate) fn caller(app: &AppHandle, peer: Option<u32>, pane: &str) -> Caller {
    let unknown = Caller {
        tab: None,
        agent: String::new(),
    };
    let (Some(pid), false) = (peer, pane.is_empty()) else {
        return unknown;
    };
    let state = app.state::<crate::pty::PtyState>();
    let Some(shell) = crate::pty::local_session_pid(&state, pane) else {
        return unknown;
    };
    match crate::agentnest::pane_caller(pid as i32, shell) {
        Some(agent) => Caller {
            tab: Some((pane.to_string(), shell)),
            agent: agent
                .and_then(|a| crate::agentkind::AgentKind::from_id(&a))
                .map(|kind| kind.name().to_string())
                .unwrap_or_default(),
        },
        None => unknown,
    }
}

pub(crate) fn capitalized(s: &str) -> String {
    let mut chars = s.chars();
    chars
        .next()
        .map(|c| c.to_uppercase().collect::<String>() + chars.as_str())
        .unwrap_or_default()
}

/// Take back a question whose answer no longer matters. What was to ask it is
/// told first (`ask_unless`), so one on its way isn't shown after this.
pub(crate) fn withdraw(app: &AppHandle, id: &str) {
    let mut list = pending().lock().unwrap();
    let before = list.len();
    list.retain(|p| p.req.id != id);
    let gone = list.len() < before;
    drop(list);
    if gone {
        let _ = app.emit(REQUEST_EVENT, ());
    }
}

/// Wait for the answer to `req`, unless it is `over` already; [`withdraw`] ends
/// a question asked before that.
pub(crate) fn ask_unless(
    app: &AppHandle,
    req: Request,
    over: &AtomicBool,
) -> Result<Decision, String> {
    let answer = show(app, &req, over)?;
    answer.recv_timeout(WAIT).map_err(|e| match e {
        RecvTimeoutError::Timeout => unanswered(app, &req),
        RecvTimeoutError::Disconnected => NOT_NEEDED.into(),
    })
}

/// Wait for the answer to `req` on behalf of a program that may end before it
/// comes: `there` is asked every [`TICK`] whether that still listens. Once it
/// doesn't, the question goes too, and a yes that came too late for it is none.
pub(crate) fn ask_while(
    app: &AppHandle,
    req: Request,
    mut there: impl FnMut() -> bool,
) -> Result<Decision, String> {
    let answer = show(app, &req, &AtomicBool::new(false))?;
    match wait_while(&answer, WAIT, TICK, &mut there) {
        Waited::For(decision) => Ok(decision),
        Waited::TooLong => Err(unanswered(app, &req)),
        Waited::Alone => {
            withdraw(app, &req.id);
            Err("what asked is gone, so nothing was done".into())
        }
    }
}

#[derive(Debug, PartialEq)]
enum Waited {
    For(Decision),
    TooLong,
    /// What asked is gone.
    Alone,
}

fn wait_while(
    answer: &Receiver<Decision>,
    most: Duration,
    tick: Duration,
    there: &mut dyn FnMut() -> bool,
) -> Waited {
    let until = Instant::now() + most;
    loop {
        let left = until.saturating_duration_since(Instant::now());
        match answer.recv_timeout(left.min(tick)) {
            Ok(decision) if there() => return Waited::For(decision),
            Ok(_) => return Waited::Alone,
            Err(RecvTimeoutError::Timeout) if left > tick => {
                if !there() {
                    return Waited::Alone;
                }
            }
            Err(_) => return Waited::TooLong,
        }
    }
}

/// Put `req` on the list the dialog shows, and say so.
fn show(app: &AppHandle, req: &Request, over: &AtomicBool) -> Result<Receiver<Decision>, String> {
    if crate::sys::headless() {
        return Err(format!(
            "nobody is at this computer to allow {}. Run it on a computer with lpm open",
            req.what.words().0
        ));
    }
    let (tx, rx) = sync_channel(1);
    {
        let mut list = pending().lock().unwrap();
        if over.load(Ordering::SeqCst) {
            return Err(NOT_NEEDED.into());
        }
        list.push(Pending {
            req: req.clone(),
            answer: tx,
        });
    }
    let _ = app.emit(REQUEST_EVENT, req);
    if !crate::statusnotify::window_attended(app) {
        let (title, body) = req.what.notice(&req.machine);
        crate::statusnotify::notify_now(app, title, &body);
    }
    Ok(rx)
}

fn unanswered(app: &AppHandle, req: &Request) -> String {
    // One answered as its time ran out isn't on the list any more.
    if take(&req.id).is_some() {
        crate::agentmissed::note(app, req, WAIT);
    }
    let _ = app.emit(REQUEST_EVENT, ());
    format!(
        "nobody answered in lpm within 5 minutes, so {}",
        req.what.words().1
    )
}

pub(crate) fn count(files: u64) -> String {
    if files == 1 {
        "1 file".into()
    } else {
        format!("{files} files")
    }
}

/// The copies waiting for an answer, oldest first.
#[tauri::command]
pub fn peer_agent_requests() -> Vec<Request> {
    pending()
        .lock()
        .unwrap()
        .iter()
        .map(|p| p.req.clone())
        .collect()
}

/// Answer request `id`: "deny", "once", "tab" or "project".
#[tauri::command]
pub fn peer_agent_answer(app: AppHandle, id: String, decision: String) -> Result<(), String> {
    let decision = match decision.as_str() {
        "once" => Decision::Once,
        "tab" => Decision::Tab,
        "project" => Decision::Project,
        _ => Decision::Deny,
    };
    let req = take_answer(&id, decision)?;
    crate::agentmissed::answered(&app, &req);
    let _ = app.emit(REQUEST_EVENT, ());
    Ok(())
}

/// Hands `decision` to the request's waiting side and takes the request off the
/// list in the same step, so the list the dialog reads on this answer's event no
/// longer holds it, however long the waiting side takes to wake.
fn take_answer(id: &str, decision: Decision) -> Result<Request, String> {
    let p = take(id).ok_or("that request is gone")?;
    let decision = match decision {
        Decision::Tab if !p.req.tab_grant => Decision::Once,
        Decision::Project if !p.req.project_grant => Decision::Once,
        decision => decision,
    };
    let _ = p.answer.try_send(decision);
    Ok(p.req)
}

fn take(id: &str) -> Option<Pending> {
    let mut list = pending().lock().unwrap();
    let at = list.iter().position(|p| p.req.id == id)?;
    Some(list.remove(at))
}

#[cfg(test)]
#[path = "agentapprove_tests.rs"]
mod tests;
