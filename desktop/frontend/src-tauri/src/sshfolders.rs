//! The folders on a server, for picking where an SSH project lives before there
//! is a project.
//!
//! It connects the way the project will: the same `config::ssh_exec_args`, so
//! the same port, key, `~/.ssh/config` and shared connection. Nobody can answer
//! ssh here, so it never asks: a server this computer doesn't know comes back as
//! a question for the person, one whose identity changed as a refusal, and one
//! that wants a password as a sentence.
use crate::config::{self, SshSettings};
use crate::peersshexplain::{self as explain, SshFailure};
use crate::peersshidentity;
use crate::peersshrun::{Tail, PIPE_GRACE};
use crate::peersshsetup::{needs, Need};
use crate::peertunnel::SshTarget;
use crate::projects_crud::SshConfig;
use crate::sshfolderlist::{self as list, Listing, Problem};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::Read;
use std::process::{Command, Stdio};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::{LazyLock, Mutex};
use std::time::Duration;

/// Longer than a slow sign-in, and well past ssh's own `ConnectTimeout`.
pub(crate) const LIMIT: Duration = Duration::from_secs(25);
const MAX_ANSWER: u64 = 4 * 1024 * 1024;

type Runs = HashMap<String, Sender<Event>>;
static RUNS: LazyLock<Mutex<Runs>> = LazyLock::new(Mutex::default);

fn runs() -> std::sync::MutexGuard<'static, Runs> {
    RUNS.lock().unwrap_or_else(|e| e.into_inner())
}

enum Event {
    Answer(Vec<u8>),
    Cancel,
}

#[derive(Debug, PartialEq)]
pub(crate) enum End {
    /// What was printed, and ssh's own lines when it is of no use.
    Answer(Vec<u8>, String),
    Cancelled,
    TimedOut,
}

/// The folders in `path` on the server, `{ "listing": … }`. A blank `path` is
/// the home folder, which `orHome` also settles for when `path` can't be opened.
/// Otherwise `{ "needs": … }` for a server this computer has never connected to,
/// and `{ "identity": … }` for one that isn't the one it knows. `trustHost` is
/// the person's answer to the first, and never lets the second pass.
#[tauri::command(async)]
pub fn ssh_list_folders(
    id: String,
    ssh: SshConfig,
    path: String,
    or_home: bool,
    trust_host: bool,
) -> Result<Value, String> {
    let ssh = settings(ssh)?;
    let out = run(&id, command(&ssh, &path, or_home, trust_host)?, LIMIT)?;
    let host = ssh.host.clone();
    let (out, stderr) = match out {
        End::Answer(out, stderr) => (out, stderr),
        End::Cancelled => return Err("cancelled".into()),
        End::TimedOut => {
            return Err(format!(
                "{host} took too long to answer. Try again, or type the folder's path instead."
            ))
        }
    };
    match list::parse(&out) {
        Some(answer) => {
            let why = answer.problem.map(|p| problem_words(p, &path, &ssh));
            match (answer.listing, why) {
                (Some(listing), note) => Ok(json!({ "listing": Listing { note, ..listing } })),
                (None, why) => Err(why.unwrap_or_else(|| no_answer(&host))),
            }
        }
        None => not_in(&ssh, &stderr, trust_host),
    }
}

/// Stops the listing `id` and ends its ssh. One that has finished is left alone.
#[tauri::command(async)]
pub fn cancel_ssh_list_folders(id: String) {
    if let Some(run) = runs().get(&id) {
        let _ = run.send(Event::Cancel);
    }
}

pub(crate) fn settings(ssh: SshConfig) -> Result<SshSettings, String> {
    let word = |text: &str| {
        let text = text.trim().to_string();
        let ok = !text.is_empty()
            && !text.starts_with('-')
            && !text.contains(|c: char| c.is_whitespace() || c.is_control());
        ok.then_some(text)
    };
    let (Some(host), Some(user)) = (word(&ssh.host), word(&ssh.user)) else {
        return Err("Type the server and the user to sign in as first.".into());
    };
    Ok(SshSettings {
        host,
        user,
        port: ssh.port,
        key: ssh.key.trim().to_string(),
        dir: String::new(),
    })
}

pub(crate) fn command(
    ssh: &SshSettings,
    path: &str,
    or_home: bool,
    trust_host: bool,
) -> Result<Command, String> {
    config::ensure_ssh_control_dir()?;
    let mut cmd = crate::osproc::command("ssh");
    cmd.args(options(trust_host))
        .args(config::ssh_exec_args(ssh))
        .arg(list::command(path, or_home))
        .env("SSH_ASKPASS_REQUIRE", "never");
    Ok(cmd)
}

/// Ahead of the project's own options, as ssh keeps the first of each. Without
/// `accept-new` ssh follows the person's config, which asks unless it says
/// otherwise, and in batch mode a question is a no.
fn options(trust_host: bool) -> Vec<&'static str> {
    let mut options = vec!["-o", "BatchMode=yes", "-o", "LogLevel=ERROR"];
    if trust_host {
        options.extend(["-o", "StrictHostKeyChecking=accept-new"]);
    }
    options
}

struct Registered<'a>(&'a str);

impl Drop for Registered<'_> {
    fn drop(&mut self) {
        runs().remove(self.0);
    }
}

pub(crate) fn run(id: &str, mut cmd: Command, limit: Duration) -> Result<End, String> {
    let (tx, rx) = mpsc::channel();
    runs().insert(id.to_string(), tx.clone());
    let _registered = Registered(id);
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    // With no terminal of its own, nothing ssh starts (a jump host) can stop to
    // ask on one either.
    #[cfg(unix)]
    crate::osproc::detach(&mut cmd);
    let mut child = cmd
        .spawn()
        .map_err(|e| format!("lpm couldn't start ssh: {e}"))?;
    let stderr = child.stderr.take().map(Tail::drain);
    let stdout = child.stdout.take();
    std::thread::spawn(move || {
        let mut out = Vec::new();
        if let Some(stdout) = stdout {
            let _ = stdout.take(MAX_ANSWER).read_to_end(&mut out);
        }
        let _ = tx.send(Event::Answer(out));
    });
    let end = match rx.recv_timeout(limit) {
        Ok(Event::Answer(out)) => {
            let useful = list::parse(&out).is_some();
            let said = stderr.filter(|_| !useful).map(|s| s.collect(PIPE_GRACE));
            let said = said.unwrap_or_default().join("\n");
            End::Answer(out, said)
        }
        Ok(Event::Cancel) | Err(RecvTimeoutError::Disconnected) => End::Cancelled,
        Err(RecvTimeoutError::Timeout) => End::TimedOut,
    };
    if !matches!(end, End::Answer(..)) {
        crate::proctree::kill_tree_async(child.id() as i32);
    }
    std::thread::spawn(move || {
        let _ = child.wait();
    });
    Ok(end)
}

pub(crate) fn problem_words(problem: Problem, path: &str, ssh: &SshSettings) -> String {
    let (host, user) = (&ssh.host, &ssh.user);
    let path = match path.trim() {
        "" => "~",
        path => path,
    };
    match problem {
        Problem::Missing => format!("There is no folder {path} on {host}."),
        Problem::Denied => format!("{user} isn't allowed to open {path} on {host}."),
        Problem::NotAFolder => format!("{path} on {host} is a file, not a folder."),
    }
}

fn no_answer(host: &str) -> String {
    format!("{host} let lpm in but didn't list its folders. Type the folder's path instead.")
}

pub(crate) fn target_of(ssh: &SshSettings) -> SshTarget {
    SshTarget {
        host: ssh.host.clone(),
        user: ssh.user.clone(),
        port: u16::try_from(ssh.port).unwrap_or(0),
        key: ssh.key.clone(),
    }
}

/// ssh gave no answer: what to ask the person, or to tell them.
fn not_in(ssh: &SshSettings, stderr: &str, trusted: bool) -> Result<Value, String> {
    let target = target_of(ssh);
    let failure = explain::classify(stderr);
    question(&target, &failure, stderr, trusted)
        .ok_or_else(|| refused_words(&target, &failure, stderr))
}

/// What the person can settle about a server's identity, None for any other failure.
pub(crate) fn question(
    target: &SshTarget,
    failure: &SshFailure,
    stderr: &str,
    trusted: bool,
) -> Option<Value> {
    match failure {
        SshFailure::ChangedHost => {
            let identity = peersshidentity::refused(target, failure, stderr);
            Some(json!({ "identity": identity }))
        }
        SshFailure::UnknownHost if !trusted => {
            let key = crate::sshhostkey::scan(target);
            Some(needs(Need::TrustHost {
                key_type: key.as_ref().map(|k| k.kind.clone()),
                fingerprint: key.map(|k| k.fingerprint),
            }))
        }
        _ => None,
    }
}

/// What to say of a failure that means the same whatever ssh was run for, with the
/// part of the login at fault, "" when it is none of them.
pub(crate) fn common_fault(
    target: &SshTarget,
    failure: &SshFailure,
) -> Option<(&'static str, String)> {
    let host = &target.host;
    let key = target.key.trim();
    match failure {
        SshFailure::Refused { .. }
            if !key.is_empty() && !std::path::Path::new(&config::ssh_local_path(key)).exists() =>
        {
            Some((
                "key",
                format!("There is no identity file {key} on this computer."),
            ))
        }
        SshFailure::ConnectionRefused => Some((
            "port",
            format!(
                "{host} turned the connection away. Check the port, and that SSH is running there."
            ),
        )),
        SshFailure::UnknownHost => Some((
            "",
            format!(
                "lpm couldn't check the identity of {host}, or of a server on the way to it. \
                 Connect once from a terminal (ssh {}), then try again.",
                target.destination()
            ),
        )),
        _ => None,
    }
}

fn refused_words(target: &SshTarget, failure: &SshFailure, stderr: &str) -> String {
    if let Some((_, words)) = common_fault(target, failure) {
        return words;
    }
    let host = &target.host;
    match failure {
        SshFailure::Refused { password: true } => format!(
            "{host} asks for a password or a code, which lpm can't answer while it looks for \
             folders. Type the folder's path instead, or set up an SSH key for {host}."
        ),
        SshFailure::Other if stderr.trim().is_empty() => no_answer(host),
        _ => explain::plain_words(target, failure, stderr.trim()),
    }
}

#[cfg(test)]
#[path = "sshfolders_tests.rs"]
mod tests;
