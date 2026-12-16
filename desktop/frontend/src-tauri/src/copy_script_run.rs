//! Runs one of a copy's scripts (copy_scripts.rs) to its end: in the copy's
//! folder through the login shell, with nothing to type into and a time limit.
//! What it prints goes to a file, not a pipe: a script that leaves something
//! running behind it (`docker compose up -d`, `redis-server &`) would hold a
//! pipe open and never look finished.
use std::collections::BTreeMap;
use std::io::{Read, Seek, SeekFrom};
use std::path::Path;
use std::process::{ExitStatus, Stdio};
use std::sync::mpsc;
use std::time::Duration;

const TAIL_BYTES: u64 = 8 * 1024;
const TAIL_LINES: usize = 12;

pub(crate) fn run(
    script: &str,
    root: &Path,
    env: &BTreeMap<String, String>,
    limit: Duration,
) -> Result<(), String> {
    let log = tempfile::NamedTempFile::new().map_err(|e| e.to_string())?;
    let out = log.reopen().map_err(|e| e.to_string())?;
    let err = out.try_clone().map_err(|e| e.to_string())?;

    let mut cmd = crate::shellpath::login_line(root, script);
    cmd.envs(env).stdin(Stdio::null()).stdout(out).stderr(err);
    #[cfg(unix)]
    crate::osproc::detach(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| format!("it couldn't start: {e}"))?;
    let pid = child.id();

    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let _ = tx.send(child.wait());
    });
    let failed = match rx.recv_timeout(limit) {
        Ok(Ok(status)) if status.success() => return Ok(()),
        Ok(Ok(status)) => ended(status),
        Ok(Err(e)) => e.to_string(),
        Err(_) => {
            crate::proctree::kill_tree_async(pid as i32);
            format!("it ran for {} and was stopped", minutes(limit))
        }
    };
    let said = log.reopen().map(tail).unwrap_or_default();
    Err(if said.is_empty() {
        failed
    } else {
        format!("{failed}\n{said}")
    })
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

/// The last lines the script printed, without colors and the interactive
/// shell's own notices.
fn tail(mut log: impl Read + Seek) -> String {
    let len = log.seek(SeekFrom::End(0)).unwrap_or(0);
    let _ = log.seek(SeekFrom::Start(len.saturating_sub(TAIL_BYTES)));
    let mut bytes = Vec::new();
    let _ = log.read_to_end(&mut bytes);
    let text = String::from_utf8_lossy(&bytes);
    let lines: Vec<String> = text
        .lines()
        .map(|line| crate::action_exec::strip_ansi_keeping(line, |c| !c.is_control() || c == '\t'))
        .map(|line| line.trim_end().to_string())
        .filter(|line| !line.trim().is_empty() && line != "logout")
        .filter(|line| !crate::shellpath::is_job_control_notice(line))
        .collect();
    lines[lines.len().saturating_sub(TAIL_LINES)..].join("\n")
}

#[cfg(all(test, unix))]
#[path = "copy_script_run_tests.rs"]
mod tests;
