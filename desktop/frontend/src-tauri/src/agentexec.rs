// `lpm exec --on`: an agent runs a command on a computer this one connects to.
//
// That computer decides whether this one's agents may run anything there and
// holds every command to it (peer/agentexec.rs). This side decides who asks,
// as for a copy (agentcp.rs): the calling process must run inside the lpm tab
// it claims, and a person allows the command in lpm first — once, or for the
// rest of that tab's life. What the command prints comes back as it prints it,
// and when `lpm exec` goes away the command there is stopped. With
// `--with-changes` the code it runs on goes first (agentcode.rs).
use crate::agentapprove::{self, Caller, Decision, Kind, Request, What};
use crate::agentcode::Code;
use crate::peerclient::{take_computer, Computer, PeerClientHub};
use crate::runfolder::Sent;
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde::Deserialize;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::Write;
use std::sync::mpsc::{channel, RecvTimeoutError, Sender};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Manager};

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
    project: String,
    /// The folder it ran in, and what to copy back into it, for `--with-changes`.
    pub(crate) cwd: String,
    pub(crate) bring: Vec<String>,
    /// The computer `--on any` tries first.
    pub(crate) prefer: String,
}

/// The code that goes with a command, and the turn it already has, if any.
pub(crate) struct Along<'a> {
    pub(crate) code: &'a Code,
    pub(crate) sent: &'a Sent,
    pub(crate) turn: Option<&'a str>,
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
    Ok(ask)
}

enum Event {
    Out(&'static str, Vec<u8>),
    /// It waits for another run there, which runs this command.
    Queued(String),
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
    let stream = if v["s"].as_str() == Some("e") {
        "err"
    } else {
        "out"
    };
    if let Some(tx) = running().lock().unwrap().get(id) {
        let _ = tx.send(Event::Out(stream, bytes));
    }
}

/// An `agentExecState` frame: the command hasn't started, and why.
pub(crate) fn route_state(v: &Value) {
    let id = v["id"].as_str().unwrap_or_default();
    if v["state"] != "queued" {
        return;
    }
    if let Some(tx) = running().lock().unwrap().get(id) {
        let behind = v["behind"].as_str().unwrap_or_default();
        let _ = tx.send(Event::Queued(behind.to_string()));
        return;
    }
    crate::agentany::route_busy(id, v["short"] == true);
}

/// `NAME[:PATH]`: the computer, and the folder there the command starts in
/// (its home folder when none is named).
fn split_on(on: &str) -> (&str, &str) {
    match on.split_once(':') {
        Some((name, path)) => (name.trim(), path.trim()),
        None => (on.trim(), ""),
    }
}

fn target(on: &str, computers: Vec<Computer>) -> Result<(Computer, String), String> {
    let (name, path) = split_on(on);
    if name.is_empty() {
        return Err("say which computer to run it on: --on NAME".into());
    }
    let mut computers = computers;
    let computer = take_computer(name, &mut computers)?;
    if !computer.connected {
        return Err(format!("{} isn't connected right now", computer.name));
    }
    if !computer.runs {
        return Err(format!(
            "{} needs a newer lpm for agents to run commands there",
            computer.name
        ));
    }
    if !computer.policy.run {
        return Err(format!(
            "agents here can't run commands on {} yet. In lpm, open Settings → Connections → {} \
             and turn on letting this computer's agents run commands there",
            computer.name, computer.name
        ));
    }
    let cwd = if path.is_empty() { "~" } else { path }.to_string();
    Ok((computer, cwd))
}

/// [`target`] for a command that takes its code along, which starts in that
/// code's folder there rather than in one the person names.
fn code_target(on: &str, computers: Vec<Computer>) -> Result<Computer, String> {
    let (computer, _) = target(on, computers)?;
    if !split_on(on).1.is_empty() {
        return Err(
            "with --with-changes the command starts in the same folder of the code that is sent; \
             leave the path off --on and run it from that folder here"
                .into(),
        );
    }
    if !computer.takes_code {
        return Err(format!(
            "{} needs a newer lpm to take your code along (--with-changes)",
            computer.name
        ));
    }
    Ok(computer)
}

/// The question whether `ask` may run in `cwd` on `computer`.
pub(crate) fn request(
    who: &Caller,
    ask: &Ask,
    computer: &Computer,
    cwd: &str,
    code: Option<&Code>,
) -> Request {
    let run = What::Run {
        command: ask.command.clone(),
        cwd: format!("{}:{cwd}", computer.name),
        code: code.map(|c| c.root.clone()),
        brings: code.map(|c| c.bring.clone()).unwrap_or_default(),
    };
    Request::new(who, &ask.project, &computer.name, run, true)
}

/// A person's yes, unless the tab was already allowed to run commands there.
fn approve(
    app: &AppHandle,
    w: &mut impl Write,
    computer: &Computer,
    ask: &Ask,
    cwd: &str,
    code: Option<&Code>,
    who: &Caller,
) -> Result<(), String> {
    if who.granted(Kind::Run, &computer.slug) {
        return Ok(());
    }
    let req = request(who, ask, computer, cwd, code);
    let _ = writeln!(w, "PROGRESS waiting");
    let decision = agentapprove::ask(app, req)?;
    if decision == Decision::Deny {
        return Err("the command was denied in lpm".into());
    }
    who.keep(decision, Kind::Run, &computer.slug);
    Ok(())
}

/// Run the command there, passing on what it prints: `PROGRESS out|err <hex>`,
/// and `PROGRESS queued <hex>` while another run there goes first. Ends the
/// command there when `lpm exec` stops listening.
fn run_there(
    app: &AppHandle,
    w: &mut impl Write,
    slug: &str,
    id: &str,
    mut frame: Value,
) -> Result<Value, String> {
    let (tx, rx) = channel();
    running().lock().unwrap().insert(id.to_string(), tx.clone());
    frame["t"] = json!("agentExec");
    frame["id"] = json!(id);
    let (app2, slug2) = (app.clone(), slug.to_string());
    std::thread::spawn(move || {
        let hub = app2.state::<PeerClientHub>();
        let _ = tx.send(Event::Done(hub.peer_request(&slug2, LONGEST, frame)));
    });
    let result = loop {
        let sent = match rx.recv_timeout(TICK) {
            Ok(Event::Out(stream, bytes)) => {
                writeln!(w, "PROGRESS {stream} {}", hex::encode(&bytes))
            }
            Ok(Event::Queued(behind)) => writeln!(w, "PROGRESS queued {}", hex::encode(behind)),
            Ok(Event::Done(result)) => break result,
            Err(RecvTimeoutError::Timeout) => writeln!(w, "PROGRESS tick"),
            Err(RecvTimeoutError::Disconnected) => break Err("the command was lost".into()),
        };
        if sent.and_then(|_| w.flush()).is_err() {
            let stop = json!({ "t": "agentExecKill", "id": id }).to_string();
            let _ = app.state::<PeerClientHub>().send_waiting(slug, stop);
            break Err("lpm exec stopped, so the command was stopped too".into());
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
    let reply =
        run(args, app, peer, with_code, w).unwrap_or_else(|e| json!({ "ok": false, "error": e }));
    writeln!(w, "{reply}")
}

fn run(
    args: &[String],
    app: &AppHandle,
    peer: Option<u32>,
    with_code: bool,
    w: &mut impl Write,
) -> Result<Value, String> {
    let ask = parse(args)?;
    let hub = app.state::<PeerClientHub>();
    let computers = crate::peerclient::computers(hub.inner());
    let (computer, cwd, code) = if with_code {
        let computer = code_target(&ask.on, computers)?;
        let code = Code::at(&ask.cwd, &ask.bring)?;
        let sent = code.freeze()?;
        (computer, code.place(), Some((code, sent)))
    } else {
        let (computer, cwd) = target(&ask.on, computers)?;
        (computer, cwd, None)
    };
    let who = agentapprove::caller(app, peer, &ask.pane);
    let just_code = code.as_ref().map(|(code, _)| code);
    approve(app, w, &computer, &ask, &cwd, just_code, &who)?;
    let along = code.as_ref().map(|(code, sent)| Along {
        code,
        sent,
        turn: None,
    });
    run_on(app, w, &computer, &ask, &cwd, along, &who)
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
) -> Result<Value, String> {
    let hub = app.state::<PeerClientHub>();
    let id = uuid::Uuid::new_v4().to_string();
    let mut frame = json!({ "command": ask.command, "cwd": cwd });
    let sent = match along {
        Some(Along { code, sent, turn }) => {
            let sent = code.send(sent, hub.inner(), &computer.slug, &id, w)?;
            frame["work"] = sent.work();
            frame["work"]["turn"] = json!(turn);
            Some(sent)
        }
        None => None,
    };
    let result = run_there(app, w, &computer.slug, &id, frame);
    let (code, error) = match &result {
        Ok(v) => (v["code"].as_i64(), None),
        Err(e) => (None, Some(e.clone())),
    };
    crate::agentfiles::log(json!({
        "side": "asked", "op": "run", "machine": computer.name, "command": ask.command,
        "cwd": cwd, "code": code, "agent": who.agent, "project": ask.project, "error": error,
    }));
    let done = result?;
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
mod tests {
    use super::*;
    use crate::agentfiles::Policy;

    fn computer(name: &str, runs: bool, run: bool) -> Computer {
        Computer {
            slug: format!("{name}-slug"),
            name: name.into(),
            connected: true,
            supported: true,
            runs,
            takes_code: runs,
            policy: Policy {
                run,
                ..Default::default()
            },
            platform: "macos".into(),
            home: String::new(),
        }
    }

    #[test]
    fn the_folder_rides_after_the_computers_name() {
        assert_eq!(split_on("mini"), ("mini", ""));
        assert_eq!(split_on("mini:~/Projects/app"), ("mini", "~/Projects/app"));
        assert_eq!(split_on("pc:C:\\Users\\me"), ("pc", "C:\\Users\\me"));
    }

    #[test]
    fn a_command_starts_in_the_home_folder_unless_one_is_named() {
        let (c, cwd) = target("studio", vec![computer("Studio", true, true)]).unwrap();
        assert_eq!((c.name.as_str(), cwd.as_str()), ("Studio", "~"));
        let (_, cwd) = target("stu:/srv/app", vec![computer("Studio", true, true)]).unwrap();
        assert_eq!(cwd, "/srv/app");
    }

    #[test]
    fn a_computer_that_allows_no_commands_says_where_to_allow_them() {
        let err = target("studio", vec![computer("Studio", true, false)]).unwrap_err();
        assert!(err.contains("Settings → Connections → Studio"), "{err}");
        let err = target("studio", vec![computer("Studio", false, true)]).unwrap_err();
        assert!(err.contains("newer lpm"), "{err}");
        assert!(target("nas", vec![computer("Studio", true, true)]).is_err());
        assert!(target(":~/x", vec![computer("Studio", true, true)]).is_err());
    }

    #[test]
    fn a_command_that_takes_its_code_along_names_no_folder_there() {
        let studio = || vec![computer("Studio", true, true)];
        assert_eq!(code_target("studio", studio()).unwrap().name, "Studio");
        let err = code_target("studio:~/app", studio()).unwrap_err();
        assert!(err.contains("leave the path off"), "{err}");
        let mut old = computer("Studio", true, true);
        old.takes_code = false;
        let err = code_target("studio", vec![old]).unwrap_err();
        assert!(err.contains("newer lpm"), "{err}");
    }

    #[test]
    fn a_waiting_command_hears_what_goes_first() {
        let (tx, rx) = channel();
        running().lock().unwrap().insert("q1".into(), tx);
        route_state(&json!({ "id": "q1", "state": "queued", "behind": "./gradlew check" }));
        route_state(&json!({ "id": "q1", "state": "later", "behind": "x" }));
        running().lock().unwrap().remove("q1");
        assert!(matches!(rx.try_recv(), Ok(Event::Queued(b)) if b == "./gradlew check"));
        assert!(rx.try_recv().is_err());
    }

    #[test]
    fn output_reaches_the_waiting_command_only() {
        let (tx, rx) = channel();
        running().lock().unwrap().insert("x1".into(), tx);
        route_output(&json!({ "id": "x1", "s": "e", "d": B64.encode(b"boom\n") }));
        route_output(&json!({ "id": "other", "s": "o", "d": B64.encode(b"no") }));
        running().lock().unwrap().remove("x1");
        match rx.try_recv() {
            Ok(Event::Out(stream, bytes)) => {
                assert_eq!((stream, bytes), ("err", b"boom\n".to_vec()))
            }
            _ => panic!("expected the output"),
        }
        assert!(rx.try_recv().is_err());
    }
}
