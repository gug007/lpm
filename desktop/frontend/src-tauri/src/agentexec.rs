// `lpm exec --on`: an agent runs a command on a computer this one connects to.
//
// That computer decides whether this one's agents may run anything there and
// holds every command to it (peer/agentexec.rs). This side decides who asks,
// as for a copy (agentcp.rs): the calling process must run inside the lpm tab
// it claims, and a person allows the command in lpm first — once, or for the
// rest of that tab's life. What the command prints comes back as it prints it,
// and when `lpm exec` goes away the command there is stopped. With
// `--with-changes` the code it runs on goes first (agentcode.rs).
use crate::agentapprove::{self, Caller, Decision, Request, What};
use crate::agentbatch::Part;
use crate::agentcode::Code;
use crate::agentrace::DENIED;
use crate::peerclient::{take_computer, Computer, PeerClientHub};
use crate::refusal::Refusal;
use crate::rt::AppHandle;
use crate::runfolder::Sent;
use crate::runsetup::Setup;
use crate::workruns::{self, Run};
use crate::workwaits::{SentTo, Why};
use crate::{agentgrant, worksharing};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::Write;
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::Manager;

/// Advertised in `ready`: this host runs the agentExec frames (peer/agentexec.rs).
pub(crate) const FEATURE: &str = "agentExec";

/// How often `lpm exec` hears from the app while the command is quiet, which is
/// also how soon a gone `lpm exec` is noticed.
pub(crate) const TICK: Duration = Duration::from_secs(2);
/// Past this a command is given up on and stopped.
pub(crate) const LONGEST: Duration = Duration::from_secs(24 * 60 * 60);

/// What `lpm exec` sends: the computer (and folder) as typed, the command line,
/// and the tab it says it runs in.
#[derive(Default, Deserialize)]
#[serde(default)]
pub(crate) struct Ask {
    pub(crate) on: String,
    pub(crate) command: String,
    pub(crate) pane: String,
    pub(crate) project: String,
    /// The folder it ran in, and what to copy back into it, for `--with-changes`.
    pub(crate) cwd: String,
    pub(crate) bring: Vec<String>,
    /// The computer `--on any` tries first.
    pub(crate) prefer: String,
    /// `--on any` doesn't run it again when the connection to one is lost.
    pub(crate) once: bool,
    /// What it prints on stderr comes in its place among the rest, as stdout.
    pub(crate) together: bool,
    #[serde(flatten)]
    pub(crate) part: Part,
    /// The command and what to bring back as they were written, when this is only
    /// a part of them: a person is asked about all of it.
    #[serde(skip)]
    pub(crate) whole: Option<(String, Vec<String>)>,
}

impl Ask {
    /// Name the project whose code it is, which the tab's own word for it may not be.
    pub(crate) fn set_project(&mut self, app: &AppHandle, who: &Caller, code: &Code) {
        if let Some(project) = worksharing::project_of(app, who, &code.root) {
            self.project = project;
        }
    }
}

/// The code that goes with a command, what readies the folder it lands in, and
/// the turn it already has, if any.
pub(crate) struct Along<'a> {
    pub(crate) code: &'a Code,
    pub(crate) sent: &'a Sent,
    pub(crate) setup: Option<&'a Setup>,
    pub(crate) turn: Option<&'a str>,
    pub(crate) run: &'a Run,
}

pub(crate) fn parse(args: &[String]) -> Result<Ask, String> {
    let (_, options) = crate::socketsrv::parse_options(args);
    let ask: Ask = options
        .get("request")
        .and_then(|r| serde_json::from_str(r).ok())
        .ok_or("usage: agent_exec --request-hex=<JSON>")?;
    if ask.command.trim().is_empty() {
        return Err("say what to run after --".into());
    }
    ask.part.check()?;
    Ok(ask)
}

enum Event {
    Out(&'static str, Vec<u8>),
    /// It waits for another run there, which runs this command.
    Queued(String),
    /// Its turn came.
    Started,
    /// The user stopped it in lpm.
    Stopped,
    Done(Result<Value, String>),
}

fn running() -> &'static Mutex<HashMap<String, Sender<Event>>> {
    static RUNNING: OnceLock<Mutex<HashMap<String, Sender<Event>>>> = OnceLock::new();
    RUNNING.get_or_init(|| Mutex::new(HashMap::new()))
}

/// An `agentExecOut` frame from the computer running the command, handed to the
/// `lpm exec` waiting on it.
pub(crate) fn route_output(v: &Value) {
    let id = v["id"].as_str().unwrap_or_default();
    let Ok(bytes) = B64.decode(v["d"].as_str().unwrap_or_default()) else {
        return;
    };
    let stream = match (v["s"].as_str(), v["of"].as_str()) {
        (Some("e"), Some("setup")) => "setup",
        (Some("e"), Some("note")) => "note",
        (Some("e"), _) => "err",
        _ => "out",
    };
    if let Some(tx) = running().lock().unwrap().get(id) {
        let _ = tx.send(Event::Out(stream, bytes));
    }
}

/// An `agentExecState` frame: the command hasn't started, and why, or now has.
pub(crate) fn route_state(v: &Value) {
    let id = v["id"].as_str().unwrap_or_default();
    let event = match v["state"].as_str() {
        Some("queued") => Event::Queued(v["behind"].as_str().unwrap_or_default().to_string()),
        Some("started") => Event::Started,
        _ => return,
    };
    if let Some(tx) = running().lock().unwrap().get(id) {
        let _ = tx.send(event);
    } else if matches!(event, Event::Queued(_)) {
        crate::agentlook::route_busy(id, v["short"] == true);
    }
}

/// `NAME[:PATH]`: the computer, and the folder there the command starts in
/// (its home folder when none is named).
fn split_on(on: &str) -> (&str, &str) {
    match on.split_once(':') {
        Some((name, path)) => (name.trim(), path.trim()),
        None => (on.trim(), ""),
    }
}

fn target(on: &str, computers: Vec<Computer>) -> Result<(Computer, String), Refusal> {
    let (name, path) = split_on(on);
    if name.is_empty() {
        return Err(Refusal::usage(
            "say which computer to run it on: --on NAME",
        ));
    }
    let mut computers = computers;
    let computer = take_computer(name, &mut computers).map_err(Refusal::usage)?;
    if !computer.connected {
        return Err(format!("{} isn't connected right now", computer.name).into());
    }
    if !computer.runs {
        return Err(format!(
            "{} needs a newer lpm for agents to run commands there",
            computer.name
        )
        .into());
    }
    if !computer.policy.run {
        return Err(format!(
            "agents here can't run commands on {} yet. In lpm, open Settings → Connections → {} \
             and turn on agents working on both",
            computer.name, computer.name
        )
        .into());
    }
    let cwd = if path.is_empty() { "~" } else { path }.to_string();
    Ok((computer, cwd))
}

/// [`target`] for a command that takes its code along, which starts in that
/// code's folder there rather than in one the person names.
fn code_target(on: &str, computers: Vec<Computer>) -> Result<Computer, Refusal> {
    let (computer, _) = target(on, computers)?;
    if !split_on(on).1.is_empty() {
        return Err(Refusal::usage(
            "with --with-changes the command starts in the same folder of the code that is sent; \
             leave the path off --on and run it from that folder here",
        ));
    }
    if !computer.takes_code {
        return Err(format!(
            "{} needs a newer lpm to take your code along (--with-changes)",
            computer.name
        )
        .into());
    }
    Ok(computer)
}

/// The question whether `ask` may run in `cwd` on `computer`.
pub(crate) fn request(
    app: &AppHandle,
    who: &Caller,
    ask: &Ask,
    computer: &Computer,
    cwd: &str,
    code: Option<(&Code, Option<&Setup>)>,
) -> Request {
    let (command, brings) = ask.whole.clone().unwrap_or_else(|| {
        let brings = code.map(|(code, _)| code.bring.clone());
        (ask.command.clone(), brings.unwrap_or_default())
    });
    let run = What::Run {
        command,
        cwd: format!("{}:{cwd}", computer.name),
        code: code.map(|(code, _)| code.root.clone()),
        brings,
        setup: code.and_then(|(_, setup)| setup.map(|s| s.command.clone())),
        parts: ask.part.of(),
    };
    let mut req = Request::new(who, &ask.project, &computer.name, run, true);
    if let Some(project) = agentgrant::offered(app, who, computer) {
        req.project = project;
        req.project_grant = true;
    }
    req
}

/// Whether the program on the other end of `w` still reads it.
pub(crate) fn still_there(w: &mut impl Write) -> bool {
    writeln!(w, "PROGRESS tick").and_then(|_| w.flush()).is_ok()
}

/// A person's yes, unless the tab or its project was already allowed to run
/// commands there.
fn approve(
    app: &AppHandle,
    w: &mut impl Write,
    computer: &Computer,
    ask: &Ask,
    cwd: &str,
    code: Option<(&Code, Option<&Setup>)>,
    who: &Caller,
) -> Result<(), String> {
    if agentgrant::granted(app, who, computer) {
        return Ok(());
    }
    let req = request(app, who, ask, computer, cwd, code);
    let project = req.project.clone();
    let _ = writeln!(w, "PROGRESS waiting");
    let decision = agentapprove::ask_while(app, req, || still_there(w))?;
    if decision == Decision::Deny {
        return Err(DENIED.into());
    }
    agentgrant::keep(app, who, decision, computer, &project);
    Ok(())
}

/// Run the command there, passing on what it prints: `PROGRESS out|err <hex>`,
/// what the setup script before it does (`setup`) and lpm's word on it (`note`),
/// and `PROGRESS queued <hex>` while another run there goes first. Ends the
/// command there when `lpm exec` stops listening or the user stops its `menu` entry.
fn run_there(
    app: &AppHandle,
    w: &mut impl Write,
    slug: &str,
    id: &str,
    mut frame: Value,
    menu: Option<&Run>,
) -> Result<Value, String> {
    let (tx, rx) = channel();
    running().lock().unwrap().insert(id.to_string(), tx.clone());
    if let Some(menu) = menu {
        let tx = tx.clone();
        menu.on_stop(move || {
            let _ = tx.send(Event::Stopped);
        });
        if menu.stopped() {
            running().lock().unwrap().remove(id);
            return Err(workruns::STOPPED.into());
        }
    }
    frame["t"] = json!("agentExec");
    frame["id"] = json!(id);
    let (app2, slug2) = (app.clone(), slug.to_string());
    std::thread::spawn(move || {
        let hub = app2.state::<PeerClientHub>();
        let _ = tx.send(Event::Done(hub.peer_request(&slug2, LONGEST, frame)));
    });
    let stop = |why: &str| {
        let frame = json!({ "t": "agentExecKill", "id": id }).to_string();
        let _ = app.state::<PeerClientHub>().send_waiting(slug, frame);
        Err(why.to_string())
    };
    let result = loop {
        let sent = match rx.recv_timeout(TICK) {
            Ok(Event::Out(stream, bytes)) => {
                menu.iter().for_each(|m| m.prints(&bytes));
                writeln!(w, "PROGRESS {stream} {}", hex::encode(&bytes))
            }
            Ok(Event::Queued(behind)) => {
                if let Some(m) = menu {
                    m.waits();
                    m.kept_by(slug, Some(Why::Busy));
                }
                writeln!(w, "PROGRESS queued {}", hex::encode(behind))
            }
            Ok(Event::Started) => {
                menu.iter().for_each(|m| m.runs_on(slug));
                Ok(())
            }
            Ok(Event::Stopped) => break stop(workruns::STOPPED),
            Ok(Event::Done(result)) => break result,
            Err(RecvTimeoutError::Timeout) => writeln!(w, "PROGRESS tick"),
            Err(RecvTimeoutError::Disconnected) => break Err("the command was lost".into()),
        };
        if sent.and_then(|_| w.flush()).is_err() {
            break stop("lpm exec stopped, so the command was stopped too");
        }
    };
    running().lock().unwrap().remove(id);
    result
}

/// `agent_exec --request-hex=<JSON>`: `PROGRESS waiting` while lpm asks, then
/// `PROGRESS out|err <hex>` as the command prints and `PROGRESS tick` while it
/// is quiet, then one JSON line with its exit code. `agent_exec_code` is the same
/// on the code in `cwd` (`--with-changes`): its own verb, so an lpm from before
/// it refuses rather than running the command on whatever is there.
pub fn cmd_agent_exec(
    args: &[String],
    app: &AppHandle,
    peer: Option<u32>,
    with_code: bool,
    w: &mut impl Write,
) -> std::io::Result<()> {
    let reply = run(args, app, peer, with_code, w).unwrap_or_else(|e| e.reply());
    writeln!(w, "{reply}")
}

fn run(
    args: &[String],
    app: &AppHandle,
    peer: Option<u32>,
    with_code: bool,
    w: &mut impl Write,
) -> Result<Value, Refusal> {
    let mut ask = parse(args)?;
    let hub = app.state::<PeerClientHub>();
    let computers = crate::peerclient::computers(hub.inner());
    let (computer, cwd, code) = if with_code {
        let computer = code_target(&ask.on, computers)?;
        let code = Code::at(&ask.cwd, &ask.bring).map_err(Refusal::usage)?;
        let sent = code.freeze()?;
        (computer, code.place(), Some((code, sent)))
    } else {
        let (computer, cwd) = target(&ask.on, computers)?;
        (computer, cwd, None)
    };
    let who = agentapprove::caller(app, peer, &ask.pane);
    let Some((code, sent)) = code else {
        if let Some(project) = worksharing::tab_project(app, &who) {
            ask.project = project;
        }
        approve(app, w, &computer, &ask, &cwd, None, &who)?;
        return Ok(run_on(app, w, &computer, &ask, &cwd, None, &who)?);
    };
    ask.set_project(app, &who, &code);
    let setup = Setup::of(&ask.project, &code.root, &sent);
    let what = Some((&code, setup.as_ref()));
    approve(app, w, &computer, &ask, &cwd, what, &who)?;
    let sent_to = SentTo {
        on: computer.slug.clone(),
        prefer: String::new(),
    };
    let along = Along {
        code: &code,
        sent: &sent,
        setup: setup.as_ref(),
        turn: None,
        run: &Run::new(app, &ask.project, &ask.command, sent_to),
    };
    Ok(run_on(app, w, &computer, &ask, &cwd, Some(along), &who)?)
}

/// Why a command sent to another computer has no exit code.
#[derive(Debug)]
pub(crate) struct Failed {
    pub(crate) why: String,
    /// Its code had arrived, so it may have run there.
    pub(crate) sent: bool,
}

impl From<Failed> for String {
    fn from(failed: Failed) -> String {
        failed.why
    }
}

/// Run the allowed command on `computer`: the reply `lpm exec` reads.
pub(crate) fn run_on(
    app: &AppHandle,
    w: &mut impl Write,
    computer: &Computer,
    ask: &Ask,
    cwd: &str,
    along: Option<Along>,
    who: &Caller,
) -> Result<Value, Failed> {
    let hub = app.state::<PeerClientHub>();
    let id = uuid::Uuid::new_v4().to_string();
    let mut frame = json!({ "command": ask.command, "cwd": cwd, "together": ask.together });
    let menu = along.as_ref().map(|along| along.run);
    let sent = match along {
        Some(Along {
            code,
            sent,
            setup,
            turn,
            run,
        }) => {
            run.runs_on(&computer.slug);
            let sent = code
                .send(sent, hub.inner(), &computer.slug, &id, run, w)
                .map_err(|why| Failed { why, sent: false })?;
            frame["work"] = sent.work();
            frame["work"]["turn"] = json!(turn);
            frame["work"]["setup"] = json!(setup.map(Setup::frame));
            Some(sent)
        }
        None => None,
    };
    let result = run_there(app, w, &computer.slug, &id, frame, menu);
    let (code, error) = match &result {
        Ok(v) => (v["code"].as_i64(), None),
        Err(e) => (None, Some(e.clone())),
    };
    if let (Some(menu), Ok(_)) = (menu, &result) {
        menu.ended(code);
    }
    crate::agentfiles::log(json!({
        "side": "asked", "op": "run", "machine": computer.name, "command": ask.command,
        "cwd": cwd, "code": code, "agent": who.agent, "project": ask.project, "error": error,
    }));
    let done = result.map_err(|why| Failed { why, sent: true })?;
    let mut reply = json!({
        "ok": true, "machine": computer.name, "cwd": done["cwd"], "code": done["code"],
        "signal": done["signal"],
    });
    if let Some(sent) = sent.filter(|_| !ask.bring.is_empty()) {
        reply["brought"] = sent.bring(&done["results"], w);
    }
    Ok(reply)
}

#[cfg(test)]
#[path = "agentexec_tests.rs"]
mod tests;
