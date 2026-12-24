//! Duplicate's Pull latest: brings a new copy's branch to the newest commits on
//! its upstream, or says why it couldn't. They are fetched while the rest of the
//! copy is still being made. A remote that never answers (a company server off the
//! VPN) is given up on, and once for the copies of one batch.
use crate::git::{git_command, git_out, git_out_env};
use crate::rt::AppHandle;
use crate::ttl_cache::TtlCache;
use std::io::Read;
use std::path::Path;
use std::process::Stdio;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{mpsc, Arc};
use std::thread::JoinHandle;
use std::time::{Duration, Instant};
use tauri::Emitter;

pub(crate) const FAILED_EVENT: &str = "copy-pull-failed";

/// How long the remote may take to say something, and to go on once it has.
const ANSWER: Duration = Duration::from_secs(30);
const STALL: Duration = Duration::from_secs(120);
const TICK: Duration = Duration::from_millis(50);

const ENGLISH: (&str, &str) = ("LC_ALL", "C");

/// The remotes that just didn't answer, by URL.
static SILENT: TtlCache<String, ()> = TtlCache::new(ANSWER);

enum Failure {
    NoAnswer,
    Stopped,
    Git(String),
}

/// The newest commits on their way into a copy. Dropped before `finish`, it ends
/// the fetch first, so the copy's folder can be deleted.
pub(crate) struct Pull {
    cwd: String,
    /// The upstream as people write it, and in full.
    name: String,
    full: String,
    stop: Arc<AtomicBool>,
    fetching: Option<JoinHandle<Result<(), Failure>>>,
}

impl Drop for Pull {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        if let Some(fetching) = self.fetching.take() {
            let _ = fetching.join();
        }
    }
}

/// Starts fetching into the copy at `root`, which needs no more than its `.git`
/// yet. None when it has no upstream to pull from.
pub(crate) fn begin(root: &Path) -> Option<Pull> {
    if !root.join(".git").exists() {
        return None;
    }
    let cwd = root.to_string_lossy().into_owned();
    let upstream = |form: &str| git_out(&cwd, &["rev-parse", form, "@{upstream}"]).ok();
    let (name, full) = (upstream("--abbrev-ref")?, upstream("--symbolic-full-name")?);
    let stop = Arc::new(AtomicBool::new(false));
    let fetching = {
        let (cwd, stop) = (cwd.clone(), stop.clone());
        std::thread::spawn(move || fetch_once(&cwd, &stop))
    };
    Some(Pull {
        cwd,
        name,
        full,
        stop,
        fetching: Some(fetching),
    })
}

impl Pull {
    /// Fast-forwards the copy, now that all of it is there. None when it's on the
    /// newest commits, otherwise what kept it behind, for the user.
    pub(crate) fn finish(mut self) -> Option<String> {
        let (cwd, name, full) = (&self.cwd, &self.name, &self.full);
        let remote = name.split('/').next().unwrap_or_default();
        let mut fetched = self.fetching.take()?.join();
        if matches!(fetched, Ok(Err(Failure::Git(_)))) {
            // It began with the `.git` alone, and what Git needs to reach the remote,
            // like an included config or an ssh script, can be among the other files.
            fetched = Ok(fetch_once(cwd, &self.stop));
        }
        match fetched.unwrap_or(Err(Failure::Stopped)) {
            Ok(()) => {}
            Err(Failure::NoAnswer) => {
                return Some(format!(
                    "{remote} didn't answer. Check your connection or VPN, then pull in the copy."
                ));
            }
            Err(Failure::Stopped) => return Some(fetch_failure("")),
            Err(Failure::Git(said)) => return Some(fetch_failure(&said)),
        }
        let news = git_out(cwd, &["rev-list", "--count", &format!("HEAD..{full}")]);
        if news.is_ok_and(|n| n == "0") || git_out(cwd, &["rev-parse", "--verify", full]).is_err() {
            return None;
        }
        let pulled = git_out_env(cwd, &["pull", "--ff-only", ".", full], &[ENGLISH]);
        if pulled.as_ref().is_err_and(|e| moved_apart(e)) {
            return Some(format!(
                "It has commits that aren't on {name}, so the new ones need a merge or a rebase. Pull in the copy to choose."
            ));
        }
        crate::gitconflict::explain_pull(cwd, "ff", pulled).err()
    }
}

fn moved_apart(said: &str) -> bool {
    said.contains("Not possible to fast-forward")
}

/// Tells this window, and every Mac showing the project, that a copy of
/// `original` was made without the newest commits.
pub(crate) fn report(app: &AppHandle, original: &str, why: &str) {
    let _ = app.emit(
        FAILED_EVENT,
        serde_json::json!({ "project": original, "message": why }),
    );
}

/// One line for the copies that couldn't be pulled, as `(copy, why)`.
pub(crate) fn summary(behind: &[(String, String)]) -> Option<String> {
    let (first, why) = behind.first()?;
    let copies = match behind.len() {
        1 => first.clone(),
        n => format!("{n} copies"),
    };
    Some(format!(
        "Couldn't pull the latest changes into {copies}. {why}"
    ))
}

fn fetch_once(cwd: &str, stop: &AtomicBool) -> Result<(), Failure> {
    let url = git_out(cwd, &["ls-remote", "--get-url"]).unwrap_or_default();
    let silent = SILENT.try_get_or(url, || match fetch(cwd, ANSWER, stop) {
        Err(Failure::NoAnswer) => Ok(()),
        done => Err(done),
    });
    match silent {
        Ok(()) => Err(Failure::NoAnswer),
        Err(done) => done,
    }
}

/// `git fetch` for as long as it has something to say and isn't stopped.
fn fetch(cwd: &str, answer: Duration, stop: &AtomicBool) -> Result<(), Failure> {
    let mut cmd = git_command(
        cwd,
        &["fetch", "--progress"],
        &[("GIT_TERMINAL_PROMPT", "0"), ENGLISH],
    );
    cmd.stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    crate::gitorigin::own_group(&mut cmd);
    let mut child = cmd.spawn().map_err(|e| Failure::Git(e.to_string()))?;
    let (tx, rx) = mpsc::channel();
    let mut stderr = child.stderr.take();
    std::thread::spawn(move || {
        let mut chunk = [0u8; 4096];
        while let Some(n) = stderr.as_mut().and_then(|s| s.read(&mut chunk).ok()) {
            if n == 0 || tx.send(chunk[..n].to_vec()).is_err() {
                break;
            }
        }
    });

    let mut said = Vec::new();
    let mut heard = Instant::now();
    // Ends with git, not with its stderr: an ssh connection kept for later holds that open.
    let status = loop {
        if stop.load(Ordering::SeqCst) {
            crate::gitorigin::end_group(&mut child);
            return Err(Failure::Stopped);
        }
        match rx.recv_timeout(TICK) {
            Ok(chunk) => {
                said.extend(chunk);
                heard = Instant::now();
                continue;
            }
            Err(mpsc::RecvTimeoutError::Disconnected) => std::thread::sleep(TICK / 5),
            Err(mpsc::RecvTimeoutError::Timeout) => {}
        }
        match child.try_wait() {
            Ok(Some(status)) => break status,
            Ok(None) => {}
            Err(e) => return Err(Failure::Git(e.to_string())),
        }
        if heard.elapsed() >= if said.is_empty() { answer } else { STALL } {
            crate::gitorigin::end_group(&mut child);
            return Err(Failure::NoAnswer);
        }
    };
    if status.success() {
        return Ok(());
    }
    said.extend(rx.try_iter().flatten());
    Err(Failure::Git(String::from_utf8_lossy(&said).into_owned()))
}

fn fetch_failure(said: &str) -> String {
    if let Some(known) = crate::clonerun::known_failure(said) {
        return known.to_string();
    }
    let mut lines = said.split(['\r', '\n']).map(str::trim);
    let fatal = lines.find_map(|l| l.strip_prefix("fatal: ").or(l.strip_prefix("error: ")));
    match fatal {
        Some(line) => format!("Git said: {line}"),
        None => "Git couldn't fetch the new commits.".into(),
    }
}

#[cfg(test)]
#[path = "copy_pull_tests.rs"]
mod tests;
