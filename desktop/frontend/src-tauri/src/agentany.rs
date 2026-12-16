//! `lpm exec --on any --with-changes`: run on whichever computer is free first,
//! this one or a paired one like it that lets this one's agents run commands.
//! None is favoured: of those that are free, the one that has gone longest
//! without a run takes it, unless `--prefer` names another. The command tries
//! that one, then stands in every computer's line at once (runqueue.rs,
//! peer/agentturn.rs) and leaves the others when its turn comes at one. `--on
//! here` is this computer alone, in turn with the rest. The computers switched
//! off for the project (worksharing.rs) take no part in `--on any`.
//!
//! Here too the command runs on a copy of the code as it was asked (agentcode.rs).
//! `lpm exec` runs it itself, as the agent could have: this side keeps its turn,
//! copies the results back, and ends the command when `lpm exec` goes without it.
use crate::agentapprove::{self, Caller, Decision, Kind};
use crate::agentcode::Code;
use crate::agentexec::{self, Along, Ask, LONGEST};
use crate::agentrace::{note_run, order, race, runs, Event, Spot, Won, HERE, STOPPED};
use crate::peerclient::{take_computer, Computer, PeerClientHub};
use crate::runfolder::Sent;
use crate::runqueue::HEAVY;
use crate::worksharing;
use serde_json::json;
use std::collections::{BTreeSet, HashMap, HashSet};
use std::io::{ErrorKind, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{channel, Sender};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Manager};

/// How long a question is left open before the next computer is tried as well,
/// so work doesn't stand still while nobody is there to answer.
const PATIENCE: Duration = Duration::from_secs(30);
const NONE_ON: &str = "none of the computers switched on for this project can take work now. \
    The user can switch another one on in the menu at the foot of the project in lpm";

/// A turn on another computer, given back when this goes unless the command
/// there has taken it.
struct Reserved {
    hub: PeerClientHub,
    slug: String,
    id: String,
}

impl Drop for Reserved {
    fn drop(&mut self) {
        give_back(&self.hub, &self.slug, &self.id);
    }
}

fn give_back(hub: &PeerClientHub, slug: &str, id: &str) {
    let done = json!({ "t": "agentTurnDone", "id": id }).to_string();
    let _ = hub.send_waiting(slug, done);
}

/// The computers a command can be sent to without saying which, less the ones
/// switched `off` for its project.
fn others(computers: Vec<Computer>, off: &BTreeSet<String>) -> Vec<Computer> {
    computers
        .into_iter()
        .filter(|c| worksharing::state_of(c) == worksharing::READY && !off.contains(&c.slug))
        .collect()
}

type Remote = Event<Reserved>;

/// Which of the other computers can't take the command for now: short of memory,
/// or lost.
type Unable = Arc<Mutex<HashSet<usize>>>;

/// An `lpm exec` waiting for its turn on another computer, `i` of those it can use.
struct Waiting {
    tx: Sender<Remote>,
    i: usize,
    unable: Unable,
}

/// By turn id.
fn waiting() -> &'static Mutex<HashMap<String, Waiting>> {
    static WAITING: OnceLock<Mutex<HashMap<String, Waiting>>> = OnceLock::new();
    WAITING.get_or_init(Default::default)
}

/// An `agentExecState` frame for a turn rather than a command. `short`: that
/// computer holds off for lack of memory, not behind another run.
pub(crate) fn route_busy(id: &str, short: bool) {
    if let Some(waiting) = waiting().lock().unwrap().get(id) {
        let mut unable = waiting.unable.lock().unwrap();
        if short {
            unable.insert(waiting.i);
        } else {
            unable.remove(&waiting.i);
        }
        let _ = waiting.tx.send(Event::Busy);
    }
}

/// What one command started while it looked for a computer, ended with the look.
struct Look {
    app: AppHandle,
    hub: PeerClientHub,
    ask: Ask,
    code: Code,
    sent: Sent,
    who: Caller,
    here: bool,
    others: Vec<Computer>,
    unable: Unable,
    over: AtomicBool,
    /// Questions lpm shows for it, and (computer, turn) it waits for.
    questions: Mutex<Vec<String>>,
    turns: Mutex<Vec<(String, String)>>,
}

impl Look {
    fn over(&self) -> bool {
        self.over.load(Ordering::SeqCst)
    }

    fn here(&self, tx: &Sender<Remote>) {
        let behind = |_: Option<&str>| {
            let _ = tx.send(Event::Busy);
        };
        // With no other computer left to take it, it runs here all the same.
        let short =
            || self.unable.lock().unwrap().len() < self.others.len() && crate::memroom::short();
        let turn = HEAVY.spare_turn(&self.ask.command, &short, &|| !self.over(), behind);
        if let Some(turn) = turn {
            let _ = tx.send(Event::Won(Won::Here(turn)));
        }
    }

    /// A person's yes to running on `computer`, asked one at a time: "for this
    /// tab" then answers for the other commands waiting to ask.
    fn allowed(&self, computer: &Computer, tx: &Sender<Remote>) -> Result<bool, String> {
        static ONE: Mutex<()> = Mutex::new(());
        if self.who.granted(Kind::Run, &computer.slug) {
            return Ok(true);
        }
        let _ = tx.send(Event::Asking);
        let _one = ONE.lock().unwrap_or_else(|e| e.into_inner());
        if self.who.granted(Kind::Run, &computer.slug) {
            return Ok(true);
        }
        let place = self.code.place();
        let req = agentexec::request(&self.who, &self.ask, computer, &place, Some(&self.code));
        self.questions.lock().unwrap().push(req.id.clone());
        let decision = agentapprove::ask_unless(&self.app, req, &self.over)?;
        self.who.keep(decision, Kind::Run, &computer.slug);
        Ok(decision != Decision::Deny)
    }

    fn there(&self, i: usize, tx: &Sender<Remote>) {
        let computer = &self.others[i];
        let event = match self.allowed(computer, tx) {
            Ok(false) => Event::Denied,
            Err(e) => Event::Lost(e),
            Ok(true) => match self.reserve(i, tx) {
                Ok(turn) => Event::Won(Won::There(i, turn)),
                Err(e) => Event::Lost(e),
            },
        };
        if matches!(event, Event::Lost(_)) {
            self.unable.lock().unwrap().insert(i);
        }
        let _ = tx.send(event);
    }

    fn reserve(&self, i: usize, tx: &Sender<Remote>) -> Result<Reserved, String> {
        let turn = Reserved {
            hub: self.hub.clone(),
            slug: self.others[i].slug.clone(),
            id: uuid::Uuid::new_v4().to_string(),
        };
        let mut turns = self.turns.lock().unwrap();
        if self.over() {
            return Err(STOPPED.into());
        }
        turns.push((turn.slug.clone(), turn.id.clone()));
        drop(turns);
        let frame = json!({ "t": "agentTurnWait", "id": turn.id, "command": self.ask.command });
        let place = Waiting {
            tx: tx.clone(),
            i,
            unable: self.unable.clone(),
        };
        waiting().lock().unwrap().insert(turn.id.clone(), place);
        let granted = self.hub.peer_request(&turn.slug, LONGEST, frame);
        waiting().lock().unwrap().remove(&turn.id);
        granted.map(|_| turn)
    }

    /// Leave every line but the one `won` came from.
    fn end(&self, won: Option<&str>) {
        self.over.store(true, Ordering::SeqCst);
        HEAVY.recheck();
        for id in self.questions.lock().unwrap().iter() {
            agentapprove::withdraw(&self.app, id);
        }
        for (slug, id) in self.turns.lock().unwrap().iter() {
            if won != Some(id) {
                give_back(&self.hub, slug, id);
            }
        }
    }
}

fn pick(look: &Arc<Look>, prefer: &str, w: &mut impl Write) -> Result<Won<Reserved>, String> {
    let (tx, rx) = channel();
    let start = |spot: Spot| {
        let (look, tx) = (look.clone(), tx.clone());
        std::thread::spawn(move || match spot {
            Spot::Here => look.here(&tx),
            Spot::There(i) => look.there(i, &tx),
        });
    };
    let others: Vec<&str> = look.others.iter().map(|c| c.slug.as_str()).collect();
    let spots = order(look.here, &others, prefer, &runs().lock().unwrap());
    let won = race(spots, &rx, PATIENCE, start, |word| {
        writeln!(w, "PROGRESS {word}").and_then(|_| w.flush())
    });
    match &won {
        Ok(Won::Here(_)) => note_run(&mut runs().lock().unwrap(), HERE),
        Ok(Won::There(i, _)) => note_run(&mut runs().lock().unwrap(), others[*i]),
        Err(_) => {}
    }
    look.end(match &won {
        Ok(Won::There(_, turn)) => Some(&turn.id),
        _ => None,
    });
    won
}

/// Keep the turn while `lpm exec`, the process `peer`, runs the command here. It
/// says `pid <n>` once it has started it and `done` when it is over. When it goes
/// without that, the command is stopped, as it is on another computer. Returns
/// whether it ran to its end.
fn hold(lines: &mut impl Iterator<Item = std::io::Result<String>>, peer: Option<u32>) -> bool {
    let mut started = None;
    for line in lines {
        let line = match line {
            Ok(line) => line,
            Err(e) if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => continue,
            Err(_) => break,
        };
        if line == "done" {
            return true;
        }
        if let Some(pid) = line.strip_prefix("pid ").and_then(|p| p.parse().ok()) {
            started = child_of(pid, peer);
        }
    }
    if let Some((pid, start)) = started {
        if crate::osproc::start_of(pid) == Some(start) {
            crate::proctree::hang_up_tree_async(pid as i32);
        }
    }
    false
}

/// `pid` with when it started, if it is a child of `parent`: a caller may only
/// have its own command stopped.
fn child_of(pid: u32, parent: Option<u32>) -> Option<(u32, u64)> {
    crate::osproc::process_starts()
        .into_iter()
        .find(|(p, ppid, _)| *p == pid && Some(*ppid) == parent)
        .map(|(pid, _, start)| (pid, start))
}

/// `agent_exec_any --request-hex=<JSON>`, as `agent_exec_code` for `--on any` and
/// `--on here`: `PROGRESS alone` when only this one can take it, `PROGRESS busy`
/// while none is free, and `PROGRESS on <hex name>` once another one has it. When
/// this one does, the first reply is `{ ok, here, shell, cwd }`, and once `lpm
/// exec` has run the command ([`hold`]) a second one says what was `brought`.
pub(crate) fn cmd_agent_exec_any(
    args: &[String],
    app: &AppHandle,
    peer: Option<u32>,
    lines: &mut impl Iterator<Item = std::io::Result<String>>,
    w: &mut impl Write,
) -> std::io::Result<()> {
    let failed = |e: String| json!({ "ok": false, "error": e });
    let (look, won) = match find(args, app, peer, w) {
        Ok(found) => found,
        Err(e) => return writeln!(w, "{}", failed(e)),
    };
    match won {
        Won::Here(turn) => {
            let folder = match look.code.land_here(&look.sent) {
                Ok(folder) => folder,
                Err(e) => return writeln!(w, "{}", failed(e)),
            };
            let _running = worksharing::running(app, &look.ask.project, HERE, &look.ask.command);
            let reply = json!({ "ok": true, "here": true, "shell": crate::sys::login_shell(),
                "cwd": look.code.start_in(&folder) });
            writeln!(w, "{reply}")?;
            w.flush()?;
            if !hold(lines, peer) {
                return Ok(());
            }
            let mut reply = json!({ "ok": true });
            if !look.code.bring.is_empty() {
                reply["brought"] = look.code.bring_here(&look.sent, &folder, w);
            }
            drop(turn);
            writeln!(w, "{reply}")
        }
        Won::There(i, turn) => {
            let computer = &look.others[i];
            writeln!(w, "PROGRESS on {}", hex::encode(&computer.name))?;
            let place = look.code.place();
            let along = Some(Along {
                code: &look.code,
                sent: &look.sent,
                turn: Some(&turn.id),
            });
            let reply = agentexec::run_on(app, w, computer, &look.ask, &place, along, &look.who);
            writeln!(w, "{}", reply.unwrap_or_else(failed))
        }
    }
}

fn find(
    args: &[String],
    app: &AppHandle,
    peer: Option<u32>,
    w: &mut impl Write,
) -> Result<(Arc<Look>, Won<Reserved>), String> {
    let mut ask = agentexec::parse(args)?;
    let code = Code::at(&ask.cwd, &ask.bring)?;
    let hub = app.state::<PeerClientHub>().inner().clone();
    let mut computers = crate::peerclient::computers(&hub);
    let prefer = match ask.prefer.as_str() {
        "" | HERE => ask.prefer.clone(),
        name => {
            let computer = take_computer(name, &mut computers)?;
            let slug = computer.slug.clone();
            computers.push(computer);
            slug
        }
    };
    let who = agentapprove::caller(app, peer, &ask.pane);
    ask.set_project(app, &who, &code);
    let mut here = true;
    let mut sharing = Vec::new();
    if ask.on != HERE {
        let off = worksharing::off_for(&ask.project);
        here = !off.contains(HERE);
        sharing = others(computers, &off);
        if sharing.is_empty() && !here {
            return Err(NONE_ON.into());
        }
    }
    let sent = code.freeze()?;
    if sharing.is_empty() && ask.on != HERE {
        writeln!(w, "PROGRESS alone").map_err(|_| STOPPED)?;
    }
    let look = Arc::new(Look {
        app: app.clone(),
        who,
        here,
        hub,
        ask,
        code,
        sent,
        others: sharing,
        unable: Unable::default(),
        over: AtomicBool::new(false),
        questions: Mutex::default(),
        turns: Mutex::default(),
    });
    let won = pick(&look, &prefer, w)?;
    Ok((look, won))
}

#[cfg(test)]
#[path = "agentany_tests.rs"]
mod tests;
