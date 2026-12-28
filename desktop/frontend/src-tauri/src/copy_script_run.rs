//! Runs one of a copy's scripts (copy_scripts.rs) to its end: in the copy's
//! folder through the login shell, with nothing to type into and a time limit.
//! What it prints goes to a file, not a pipe: a script that leaves something
//! running behind it (`docker compose up -d`, `redis-server &`) would hold a
//! pipe open and never look finished.
use std::cell::Cell;
use std::collections::BTreeMap;
use std::fs::OpenOptions;
use std::io::{self, Read, Seek, SeekFrom, Write};
use std::path::Path;
use std::process::{ExitStatus, Stdio};
use std::sync::mpsc::{self, Receiver, Sender};
use std::time::{Duration, Instant};

const TAIL_BYTES: u64 = 8 * 1024;
const TAIL_LINES: usize = 12;
/// How often what's read is looked at for more.
const LOOK_EVERY: Duration = Duration::from_millis(400);

/// What a script that runs is told.
pub(crate) enum Told {
    Ended(io::Result<ExitStatus>),
    /// Its output was read up to this byte: say once when there's more.
    Read(u64),
    Stop,
}

/// Where a script that can be followed prints, and hears.
pub(crate) struct Line<'a> {
    pub log: &'a Path,
    pub ear: &'a Receiver<Told>,
    pub mouth: &'a Sender<Told>,
    pub more: &'a dyn Fn(),
    /// How far its output was read by someone who waits to hear of more, across all
    /// the scripts that print there.
    pub read: Cell<Option<u64>>,
}

pub(crate) fn run(
    script: &str,
    root: &Path,
    env: &BTreeMap<String, String>,
    limit: Duration,
) -> Result<(), String> {
    let log = tempfile::NamedTempFile::new().map_err(|e| e.to_string())?;
    let (mouth, ear) = mpsc::channel();
    let line = Line {
        log: log.path(),
        ear: &ear,
        mouth: &mouth,
        more: &|| {},
        read: Cell::new(None),
    };
    follow(script, root, env, Some(limit), &line)
}

/// `run` for one that others can read along with and stop, and that may take as long
/// as it needs without a `limit`. Stopped, it's back once nothing of it runs anymore.
pub(crate) fn follow(
    script: &str,
    root: &Path,
    env: &BTreeMap<String, String>,
    limit: Option<Duration>,
    line: &Line,
) -> Result<(), String> {
    let mut out = OpenOptions::new()
        .append(true)
        .open(line.log)
        .map_err(|e| e.to_string())?;
    writeln!(out, "$ {script}").map_err(|e| e.to_string())?;
    let printed_from = length(line.log);
    let err = out.try_clone().map_err(|e| e.to_string())?;

    let mut cmd = crate::shellpath::login_line(root, script);
    cmd.envs(env).stdin(Stdio::null()).stdout(out).stderr(err);
    #[cfg(unix)]
    crate::osproc::detach(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| format!("it couldn't start: {e}"))?;
    let pid = child.id();

    let mouth = line.mouth.clone();
    std::thread::spawn(move || {
        let _ = mouth.send(Told::Ended(child.wait()));
    });
    let Err(failed) = wait(limit, line, pid) else {
        return Ok(());
    };
    let said = std::fs::File::open(line.log)
        .map(|log| tail(log, printed_from))
        .unwrap_or_default();
    Err(if said.is_empty() {
        failed
    } else {
        format!("{failed}\n{said}")
    })
}

fn wait(limit: Option<Duration>, line: &Line, pid: u32) -> Result<(), String> {
    let end = limit.and_then(|limit| Some((Instant::now().checked_add(limit)?, limit)));
    loop {
        let left = end.map(|(at, _)| at.saturating_duration_since(Instant::now()));
        let heard = match (left, line.read.get().map(|_| LOOK_EVERY)) {
            (None, None) => line.ear.recv().ok(),
            (left, look) => {
                let first = left.into_iter().chain(look).min().unwrap_or_default();
                line.ear.recv_timeout(first).ok()
            }
        };
        match heard {
            Some(Told::Ended(Ok(status))) if status.success() => return Ok(()),
            Some(Told::Ended(Ok(status))) => return Err(ended(status)),
            Some(Told::Ended(Err(e))) => return Err(e.to_string()),
            Some(Told::Read(upto)) => line.read.set(Some(upto)),
            Some(Told::Stop) => {
                crate::proctree::hang_up_tree(pid as i32);
                return Err("it was stopped".into());
            }
            None => {
                if let Some((_, limit)) = end.filter(|(at, _)| *at <= Instant::now()) {
                    crate::proctree::hang_up_tree(pid as i32);
                    return Err(format!("it ran for {} and was stopped", minutes(limit)));
                }
                let upto = line.read.get();
                if upto.is_some_and(|upto| length(line.log) > upto) {
                    line.read.set(None);
                    (line.more)();
                }
            }
        }
    }
}

pub(crate) fn length(log: &Path) -> u64 {
    std::fs::metadata(log).map_or(0, |m| m.len())
}

fn ended(status: ExitStatus) -> String {
    match status.code() {
        Some(code) => format!("it exited with code {code}"),
        None => "it was stopped".into(),
    }
}

fn minutes(limit: Duration) -> String {
    match limit.as_secs() / 60 {
        0 => format!("{} seconds", limit.as_secs()),
        1 => "a minute".into(),
        n => format!("{n} minutes"),
    }
}

/// The last lines the script printed after byte `from`.
fn tail(log: impl Read + Seek, from: u64) -> String {
    let lines: Vec<String> = lines_after(log, from, TAIL_BYTES)
        .into_iter()
        .filter(|line| !line.trim().is_empty())
        .collect();
    lines[lines.len().saturating_sub(TAIL_LINES)..].join("\n")
}

/// The lines in the last `most` bytes after byte `from`, without colors and the
/// interactive shell's own notices.
pub(crate) fn lines_after(mut log: impl Read + Seek, from: u64, most: u64) -> Vec<String> {
    let len = log.seek(SeekFrom::End(0)).unwrap_or(0);
    let _ = log.seek(SeekFrom::Start(len.saturating_sub(most).max(from)));
    let mut bytes = Vec::new();
    let _ = log.read_to_end(&mut bytes);
    String::from_utf8_lossy(&bytes)
        .lines()
        .map(crate::action_exec::plain_line)
        .filter(|line| line != "logout" && !crate::shellpath::is_job_control_notice(line))
        .collect()
}

#[cfg(all(test, unix))]
#[path = "copy_script_run_tests.rs"]
mod tests;
