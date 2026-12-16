//! The permission modes a new tab can start an agent in, for a phone's New Tab
//! sheet. Each is offered only where this computer's own CLI lists it in its
//! `--help`, and one that stops asking altogether never is. Codex and OpenCode
//! take no flag for a plan mode, so they have none.
use crate::agent_screen_mode::Mode;
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::mpsc::{channel, SyncSender};
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant, SystemTime};

/// Agents in `agentOptions` carry `modes`, `newTerminal` takes a `mode`,
/// `conversation` frames say the one Claude Code is in, and `setAgentMode`
/// switches it.
pub(crate) const FEATURE: &str = "agentMode";

const HELP_TIMEOUT: Duration = Duration::from_secs(20);
/// A CLI whose help couldn't be read is asked again only after this long.
const RETRY: Duration = Duration::from_secs(10 * 60);
/// How long a phone's list waits for a CLI's help before it goes out without it.
const WAIT: Duration = Duration::from_secs(2);

struct Cli {
    id: &'static str,
    flag: &'static str,
    /// The CLI's own word for each mode.
    modes: [(&'static str, Mode); 2],
}

const CLIS: [Cli; 2] = [
    Cli {
        id: "claude",
        flag: "--permission-mode",
        modes: [("plan", Mode::Plan), ("acceptEdits", Mode::AcceptEdits)],
    },
    Cli {
        id: "gemini",
        flag: "--approval-mode",
        modes: [("plan", Mode::Plan), ("auto_edit", Mode::AcceptEdits)],
    },
];

type Stamp = (PathBuf, SystemTime, u64);

struct Probe {
    binary: Stamp,
    at: Instant,
    words: Option<Vec<String>>,
}

static PROBES: [Mutex<Option<Probe>>; 2] = [Mutex::new(None), Mutex::new(None)];

/// Reads the CLIs' help ahead of the first New Tab.
pub(crate) fn warm() {
    std::thread::spawn(all);
}

/// Answers `agentOptions` with `agents` and the modes each takes. The first read
/// of a CLI's help can take seconds: the list goes out without it then, and again
/// once it's known.
pub(crate) fn reply(out: &SyncSender<String>, agents: Value) {
    let out = out.clone();
    std::thread::spawn(move || {
        let (tx, rx) = channel();
        std::thread::spawn(move || tx.send(all()));
        let send = |modes: &[Value; 2]| {
            let _ = out.try_send(with_modes(agents.clone(), modes).to_string());
        };
        if let Ok(modes) = rx.recv_timeout(WAIT) {
            return send(&modes);
        }
        send(&[Value::Null, Value::Null]);
        if let Ok(modes) = rx.recv() {
            send(&modes);
        }
    });
}

fn all() -> [Value; 2] {
    std::thread::scope(|scope| {
        let gemini = scope.spawn(|| of(1));
        [of(0), gemini.join().unwrap_or_default()]
    })
}

fn with_modes(mut agents: Value, modes: &[Value; 2]) -> Value {
    for agent in agents.as_array_mut().into_iter().flatten() {
        let at = CLIS.iter().position(|cli| agent["id"] == cli.id);
        if let Some(modes) = at.map(|at| &modes[at]).filter(|modes| modes.is_array()) {
            agent["modes"] = modes.clone();
        }
    }
    json!({ "t": "agentOptions", "agents": agents })
}

/// The modes of `CLIS[at]`, its own default first; null when it takes none.
fn of(at: usize) -> Value {
    let cli = &CLIS[at];
    words(cli, PROBES[at].lock().unwrap_or_else(|e| e.into_inner()))
        .map_or(Value::Null, |words| offered(cli, &words))
}

fn offered(cli: &Cli, words: &[String]) -> Value {
    let modes: Vec<Value> = cli
        .modes
        .iter()
        .filter(|(word, _)| words.iter().any(|w| w == word))
        .map(|(_, mode)| json!({ "value": mode.value(), "label": mode.label() }))
        .collect();
    if modes.is_empty() {
        return Value::Null;
    }
    let default = json!({ "value": "", "label": "Default" });
    std::iter::once(default).chain(modes).collect()
}

/// `probe` is held through the read, so asks that arrive together run it once.
fn words(cli: &Cli, mut probe: MutexGuard<Option<Probe>>) -> Option<Vec<String>> {
    let binary = stamp(cli.id)?;
    if let Some(probe) = probe.as_ref() {
        if probe.binary == binary && (probe.words.is_some() || probe.at.elapsed() < RETRY) {
            return probe.words.clone();
        }
    }
    let words = help(cli.id).and_then(|text| choices(&text, cli.flag));
    *probe = Some(Probe {
        binary,
        at: Instant::now(),
        words: words.clone(),
    });
    words
}

fn stamp(cli: &str) -> Option<Stamp> {
    let path = std::fs::canonicalize(crate::sys::find_on_path(cli)?).ok()?;
    let meta = std::fs::metadata(&path).ok()?;
    Some((path, meta.modified().ok()?, meta.len()))
}

fn help(cli: &str) -> Option<String> {
    let mut cmd = crate::shellpath::cli_command(cli, &["--help".to_string()]);
    crate::claude_usage_read::clear_session_env(&mut cmd);
    cmd.current_dir(std::env::temp_dir());
    let out = crate::statusfwd::run_with_timeout(cmd, HELP_TIMEOUT)?;
    Some(String::from_utf8_lossy(&out).into_owned())
}

/// The quoted values `flag` lists in a CLI's help, over the lines up to the next
/// flag's; None when the CLI has no such flag.
fn choices(help: &str, flag: &str) -> Option<Vec<String>> {
    let mut lines = help.lines();
    let first = lines.find(|line| {
        let line = line.trim_start();
        line.starts_with('-') && line.split([' ', ',']).any(|word| word == flag)
    })?;
    let rest = lines.take_while(|line| !line.trim_start().starts_with('-'));
    let said: Vec<&str> = std::iter::once(first).chain(rest).collect();
    let words = said.join(" ");
    Some(
        words
            .split('"')
            .skip(1)
            .step_by(2)
            .map(str::to_string)
            .collect(),
    )
}

#[cfg(test)]
#[path = "agent_launch_modes_tests.rs"]
mod tests;
