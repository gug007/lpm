//! `lpm exec --on any --with-changes`: run on whichever computer is free first,
//! this one or a paired one like it that lets this one's agents run commands.
//! None is favoured: of those that are free, the one that has gone longest
//! without a run takes it, unless `--prefer` names another or this one is spared
//! while on battery. The command tries that one, then stands in every computer's
//! line at once (agentlook.rs) and leaves the others when its turn comes at one.
//! When the connection to that one is lost, it goes to another. `--on here` is
//! this computer alone, in turn with the rest. The computers switched off for
//! the project (worksharing.rs) take no part in `--on any`, and one without room
//! on its disk (runroom.rs) leaves it to the others.
//!
//! Here too the command runs on a copy of the code as it was asked (agentcode.rs).
//! `lpm exec` runs it itself, as the agent could have: this side keeps its turn,
//! copies the results back, and ends the command when `lpm exec` goes without it.
use crate::agentapprove::{self, Caller};
use crate::agentbatch::{self, Batch};
use crate::agentcode::Code;
use crate::agentexec::{self, Along, Ask, Failed};
use crate::agentlook::{able, pick, Place, Reserved, Taken};
use crate::agentrace::{DENIED, HERE, NONE_ON, STOPPED};
use crate::disk::run_trim;
use crate::peerclient::{is_lost, take_computer, PeerClientHub, PEER_REQUEST_TIMED_OUT};
use crate::refusal::Refusal;
use crate::rt::AppHandle;
use crate::runfolder::{Sent, CODE_GONE};
use crate::runqueue::{Turn, TURN_GONE};
use crate::runresults::Before;
use crate::runroom::{self, InUse};
use crate::runsetup::{self, Setup};
use crate::workruns::{self, Run};
use crate::workwaits::SentTo;
use serde_json::{json, Value};
use std::io::{ErrorKind, Write};
use std::sync::Arc;
use tauri::Manager;

/// Past this many computers lost in the middle of one command, something else is
/// wrong than a computer going to sleep.
const TRIES: usize = 3;

type Lines<'a> = dyn Iterator<Item = std::io::Result<String>> + 'a;

/// A command for any computer, with all it takes along.
pub(crate) struct Job {
    pub(crate) app: AppHandle,
    pub(crate) hub: PeerClientHub,
    pub(crate) ask: Ask,
    /// The computer to try first, by slug or [`HERE`].
    pub(crate) prefer: String,
    pub(crate) code: Code,
    pub(crate) sent: Sent,
    pub(crate) setup: Option<Setup>,
    pub(crate) who: Caller,
    pub(crate) run: Run,
    /// What it shares with the other parts, when it is one of several.
    pub(crate) batch: Arc<Batch>,
}

/// Keep the turn while `lpm exec`, the process `peer`, runs the command here. It
/// says `pid <n>` for each process it starts, the setup script first when there
/// is one, `setup ok` or `setup failed` after that, and `code <n>` and `done` when
/// the command is over, and until then `out <hex>` with the end of what it printed
/// since the last time. When it goes without that, the command is stopped, as it is
/// on another computer. Returns the exit code of one that ran to its end, which an
/// `lpm exec` from before it was told leaves out.
fn hold(
    lines: &mut Lines,
    peer: Option<u32>,
    mut started: impl FnMut(u32, u64),
    mut set_up: impl FnMut(bool),
    mut printed: impl FnMut(&[u8]),
) -> Option<i32> {
    let mut running = None;
    let mut code = 0;
    for line in lines {
        let line = match line {
            Ok(line) => line,
            Err(e) if matches!(e.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => continue,
            Err(_) => break,
        };
        match line.as_str() {
            "done" => return Some(code),
            "setup ok" => set_up(true),
            "setup failed" => set_up(false),
            _ => {
                if let Some(ended) = line.strip_prefix("code ") {
                    code = ended.parse().unwrap_or(0);
                    continue;
                }
                if let Some(bytes) = line.strip_prefix("out ") {
                    printed(&hex::decode(bytes).unwrap_or_default());
                    continue;
                }
                let pid = line.strip_prefix("pid ").and_then(|p| p.parse().ok());
                running = pid.and_then(|pid| child_of(pid, peer));
                if let Some((pid, start)) = running {
                    started(pid, start);
                }
            }
        }
    }
    if let Some((pid, start)) = running {
        hang_up(pid, start);
    }
    None
}

/// Stop `pid` and all it started, if it is still the process that began at `start`.
fn hang_up(pid: u32, start: u64) {
    if crate::osproc::start_of(pid) == Some(start) {
        crate::proctree::hang_up_tree_async(pid as i32);
    }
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
/// while none is free, `PROGRESS on <hex name>` once another one has it, and
/// `PROGRESS again <hex name>` when that one was lost and the command starts over.
/// When this one takes it, the first reply is `{ ok, here, shell, cwd, output, setup? }`,
/// where `output` asks for `out` and is how much of it is shown,
/// one more `{ ok }` says to go on after the setup script,
/// and once `lpm exec` has run the command ([`hold`]) a second one says what was
/// `brought`, or that the user stopped it.
pub(crate) fn cmd_agent_exec_any(
    args: &[String],
    app: &AppHandle,
    peer: Option<u32>,
    lines: &mut Lines,
    w: &mut impl Write,
) -> std::io::Result<()> {
    let reply = find(args, app, peer, w)
        .and_then(|job| Ok(run(&Arc::new(job), peer, lines, w)?))
        .unwrap_or_else(|e| {
            let mut reply = e.reply();
            reply["denied"] = json!(e.why == DENIED);
            Some(reply)
        });
    match reply {
        Some(reply) => writeln!(w, "{reply}"),
        None => Ok(()),
    }
}

/// The last reply, or None when `lpm exec` is gone.
fn run(
    job: &Arc<Job>,
    peer: Option<u32>,
    lines: &mut Lines,
    w: &mut impl Write,
) -> Result<Option<Value>, String> {
    let mut tries = 1;
    loop {
        let (place, turn) = match pick(job, w)? {
            Taken::Here(turn) => return run_here(job, turn, peer, lines, w),
            Taken::There(place, turn) => (place, turn),
        };
        let failed = match run_there(job, &place, &turn, w) {
            Ok(reply) => return Ok(Some(reply)),
            Err(failed) => failed,
        };
        let name = &place.computer().name;
        let Some(ran) = lost(&failed) else {
            return Err(failed.why);
        };
        if ran && job.ask.once || tries == TRIES {
            return Err(format!(
                "the connection to {name} was lost while it ran this"
            ));
        }
        tries += 1;
        job.run.waits();
        writeln!(w, "PROGRESS again {}", hex::encode(name)).map_err(|_| STOPPED)?;
    }
}

/// Whether the computer was lost rather than the command refused, and then
/// whether the command may have run there. One that answers nothing while the
/// code is sent is lost too, long before its connection is given up on.
fn lost(failed: &Failed) -> Option<bool> {
    let why = failed.why.as_str();
    // The connection went and came back before the command started.
    if [CODE_GONE, TURN_GONE].contains(&why) {
        return Some(false);
    }
    let silent = !failed.sent && why == PEER_REQUEST_TIMED_OUT;
    (silent || is_lost(why)).then_some(failed.sent)
}

fn run_there(
    job: &Job,
    place: &Place,
    turn: &Reserved,
    w: &mut impl Write,
) -> Result<Value, Failed> {
    let computer = place.computer();
    writeln!(w, "PROGRESS on {}", hex::encode(&computer.name)).map_err(|_| Failed {
        why: STOPPED.into(),
        sent: false,
    })?;
    let along = Along {
        code: &job.code,
        sent: &job.sent,
        setup: job.setup.as_ref(),
        turn: Some(&turn.id),
        run: &job.run,
    };
    let cwd = job.code.place();
    agentexec::run_on(&job.app, w, computer, &job.ask, &cwd, Some(along), &job.who)
}

fn run_here(
    job: &Arc<Job>,
    turn: Turn,
    peer: Option<u32>,
    lines: &mut Lines,
    w: &mut impl Write,
) -> Result<Option<Value>, String> {
    let gone = |_| STOPPED.to_string();
    job.run.runs_on(HERE);
    let folder = job.code.folder_here()?;
    let _in_use = InUse::of(&folder);
    job.code.land_here(&job.sent, &folder)?;
    if job.run.stopped() {
        return Err(workruns::STOPPED.into());
    }
    let run = run_trim::Run::of(&folder);
    let slow = run.slow_because();
    if let Some(why) = &slow {
        job.run.prints(format!("{why}\n").as_bytes());
    }
    let before = Before::of(&folder, &job.code.bring);
    let mut reply = json!({ "ok": true, "here": true, "said": slow, "shell": crate::sys::login_shell(),
        "cwd": job.code.start_in(&folder)?, "output": crate::workoutput::SHOWN });
    let setup = job.setup.as_ref().filter(|s| s.is_due(&folder));
    if let Some(setup) = setup {
        setup.begins(&folder);
        reply["setup"] = json!({ "command": setup.command, "cwd": setup.runs_in(&folder),
            "env": setup.env(), "said": setup.said(), "failed": runsetup::FAILED });
    }
    writeln!(w, "{reply}")
        .and_then(|_| w.flush())
        .map_err(gone)?;
    let started = |pid, start| job.run.on_stop(move || hang_up(pid, start));
    // `lpm exec` waits for the word to go on, so a stop meanwhile holds.
    let set_up = |worked| {
        if let Some(setup) = setup.filter(|_| worked) {
            setup.is_done(&folder);
        }
        let error = job.run.stopped().then_some(workruns::STOPPED);
        let reply = json!({ "ok": error.is_none(), "error": error });
        let _ = writeln!(w, "{reply}").and_then(|_| w.flush());
    };
    let Some(code) = hold(lines, peer, started, set_up, |bytes| job.run.prints(bytes)) else {
        return Ok(None);
    };
    job.run.ended(Some(code.into()));
    if code == 0 {
        runroom::measure_new(&folder);
    }
    if job.run.stopped() {
        return Err(workruns::STOPPED.into());
    }
    let mut reply = json!({ "ok": true });
    if !job.code.bring.is_empty() {
        let before = (code != 0).then_some(&before);
        reply["brought"] = job.code.bring_here(&job.sent, &folder, before, w);
    }
    drop(turn);
    Ok(Some(reply))
}

fn find(
    args: &[String],
    app: &AppHandle,
    peer: Option<u32>,
    w: &mut impl Write,
) -> Result<Job, Refusal> {
    let mut ask = agentexec::parse(args)?;
    let mut code = Code::at(&ask.cwd, &ask.bring).map_err(Refusal::usage)?;
    let batch = agentbatch::of(peer, &ask);
    if ask.part.of().is_some() {
        let command = ask.part.number(&ask.command);
        let written = std::mem::replace(&mut ask.command, command);
        ask.whole = Some((written, code.bring.clone()));
        for path in &mut code.bring {
            *path = ask.part.number(path);
        }
    }
    let hub = app.state::<PeerClientHub>().inner().clone();
    let prefer = match ask.prefer.as_str() {
        "" | HERE => ask.prefer.clone(),
        name => {
            let mut computers = crate::peerclient::computers(&hub);
            let one = take_computer(name, &mut computers).map_err(Refusal::usage)?;
            one.slug
        }
    };
    let who = agentapprove::caller(app, peer, &ask.pane);
    ask.set_project(app, &who, &code);
    let (sent, setup) = batch.code(|| {
        let sent = code.freeze()?;
        let setup = Setup::of(&ask.project, &code.root, &sent);
        Ok((sent, setup))
    })?;
    let sent_to = SentTo {
        on: ask.on.clone(),
        prefer: prefer.clone(),
    };
    let job = Job {
        app: app.clone(),
        hub,
        prefer,
        setup,
        run: Run::new(app, &ask.project, &ask.command, sent_to),
        ask,
        code,
        sent,
        who,
        batch,
    };
    let able = able(&job);
    if able.is_empty() {
        return Err(NONE_ON.into());
    }
    if job.ask.on != HERE && able.iter().all(Option::is_none) {
        writeln!(w, "PROGRESS alone").map_err(|_| STOPPED)?;
    }
    Ok(job)
}

#[cfg(all(test, unix))]
#[path = "agentany_tests.rs"]
mod tests;
