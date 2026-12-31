//! `lpm exec --on … --with-changes`: the code a command runs on goes with it.
//! What the folder it ran in holds when it is asked, uncommitted work included,
//! is sent to a folder of lpm's own on the other computer (peer/agentwork.rs), as
//! the Git objects it lacks. What git ignores stays here. A run that this computer
//! takes itself (`--on any`, agentany.rs) gets such a folder here: an edit made
//! while it waits or runs doesn't reach it, so runs started together test the
//! same code wherever each one goes.
//!
//! `--bring PATH` copies results back to the same place here: the files there
//! that weren't in the code sent, and those the command changed, but after a
//! failure none an earlier run left there (runresults.rs). A file that
//! changed here in the meantime is left alone, and what is replaced is kept for
//! a week, as for any copy (ignoredwrite.rs).
use crate::git::git_out;
use crate::gitbringhost as packing;
use crate::gitbringrun::string_of;
use crate::handoff::{each_piece, CHUNK_TIMEOUT};
use crate::handoffhost::MAX_PACK_BYTES;
use crate::ignoredpath::{clean_rel, origin_of, repo_key, within};
use crate::ignoredrun::{self, AgentCopy, Outcome, Remote, Side};
use crate::ignoredscan::FileRec;
use crate::peerclient::PeerClientHub;
use crate::runfolder::{self, changed_since, split_names, Sent};
use crate::runresults::{same, Before};
use crate::workruns::{self, Run};
use serde_json::{json, Value};
use std::cell::Cell;
use std::collections::{HashMap, HashSet};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::Duration;
use tempfile::TempPath;

/// Whose runs a folder here is for when they are this computer's own.
const HERE: &str = "here";
/// The other computer may have to clone a project of its own first.
const OPEN_TIMEOUT: Duration = Duration::from_secs(10 * 60);
/// The files a result names before the rest are only counted.
const NAMED: usize = 10;
const STOPPED: &str = "lpm exec stopped, so nothing ran";

/// The repository a command is run in here.
pub(crate) struct Code {
    pub(crate) root: String,
    /// The folder in it the command starts in, `/`-separated; empty at its root.
    sub: String,
    /// What to copy back, from `root`.
    pub(crate) bring: Vec<String>,
    /// Where its remote is.
    origin: Option<String>,
}

/// Why a command can't start in `sub`.
pub(crate) fn not_sent(sub: &str) -> String {
    format!(
        "{sub} isn't in the copy of the code this runs on: Git ignores it, or it has no \
         files. Run this from another folder of the project"
    )
}

/// `raw`, typed in `sub`, as a path from the repository's root.
fn bring_path(sub: &str, raw: &str) -> Result<String, String> {
    let outside = || format!("--bring {raw} must be a path inside the project, from this folder");
    let raw_slashed = if cfg!(windows) {
        raw.replace('\\', "/")
    } else {
        raw.to_string()
    };
    if raw_slashed.starts_with(['/', '~']) || Path::new(raw).is_absolute() {
        return Err(outside());
    }
    let mut parts: Vec<&str> = sub.split('/').filter(|p| !p.is_empty()).collect();
    for part in raw_slashed.split('/') {
        match part {
            "" | "." => {}
            ".." => {
                parts.pop().ok_or_else(outside)?;
            }
            name => parts.push(name),
        }
    }
    if parts.is_empty() {
        return Err("name the files or folders to bring back, not the whole project".into());
    }
    clean_rel(&parts.join("/")).map_err(|_| outside())
}

/// `url` without a name or password a web address may hold.
fn without_login(url: &str) -> String {
    match url.split_once("://") {
        Some((scheme, rest)) if scheme.starts_with("http") => {
            let (host, path) = rest.split_once('/').unwrap_or((rest, ""));
            let host = host.rsplit_once('@').map_or(host, |(_, h)| h);
            format!("{scheme}://{host}/{path}")
        }
        _ => url.to_string(),
    }
}

/// What the other computer tells repositories apart by, and the name the folder
/// there gets: the repository's own, so a copy of the project shares it.
fn identity(root: &str, origin: Option<&str>) -> (String, String) {
    let last = |path: &str| {
        path.trim_end_matches('/')
            .rsplit(['/', '\\'])
            .next()
            .unwrap_or_default()
            .to_string()
    };
    match origin.map(repo_key) {
        Some(key) => {
            let name = last(&key);
            (key, name)
        }
        None => (format!("folder:{root}"), last(root)),
    }
}

impl Code {
    /// The repository holding `cwd`, and what `lpm exec` was asked to bring back.
    pub(crate) fn at(cwd: &str, bring: &[String]) -> Result<Code, String> {
        if cwd.is_empty() || !Path::new(cwd).is_dir() {
            return Err("the folder this ran in is gone".into());
        }
        let root = git_out(cwd, &["rev-parse", "--show-toplevel"]).map_err(|_| {
            "--with-changes sends a Git repository's code, and this folder isn't in one".to_string()
        })?;
        crate::gitworkstate::head_sha(&root)
            .map_err(|_| "this repository has no commits yet".to_string())?;
        let prefix = git_out(cwd, &["rev-parse", "--show-prefix"])?;
        let sub = prefix.trim_end_matches('/').to_string();
        let bring = bring
            .iter()
            .map(|raw| bring_path(&sub, raw))
            .collect::<Result<Vec<_>, _>>()?;
        let origin = origin_of(Path::new(&root));
        Ok(Code {
            root,
            sub,
            bring,
            origin,
        })
    }

    /// Where the command starts, as the person allowing it reads it.
    pub(crate) fn place(&self) -> String {
        let (_, name) = self.identity();
        if self.sub.is_empty() {
            name
        } else {
            format!("{name}/{}", self.sub)
        }
    }

    /// The code as it is now, uncommitted work included.
    pub(crate) fn freeze(&self) -> Result<Sent, String> {
        let head = crate::gitworkstate::head_sha(&self.root)?;
        let tree = crate::gitworkstate::quick_state_tree(&self.root, &head)?;
        Ok(Sent {
            snapshot: packing::snapshot_of(&self.root, &head, tree)?.sha,
            head,
        })
    }

    /// What another computer tells this repository by, and its folder's name there.
    pub(crate) fn identity(&self) -> (String, String) {
        identity(&self.root, self.origin.as_deref())
    }

    /// This computer's own folder for its runs.
    pub(crate) fn folder_here(&self) -> Result<PathBuf, String> {
        let (repo, name) = self.identity();
        Ok(runfolder::locate(&runfolder::base()?, HERE, &repo, &name))
    }

    /// Put `sent` in `folder`, this computer's own for it, with the turn to do so.
    pub(crate) fn land_here(&self, sent: &Sent, folder: &Path) -> Result<(), String> {
        let root = &self.root;
        runfolder::reap(&runfolder::base()?);
        let like = || Some(PathBuf::from(root));
        runfolder::prepare(folder, self.origin.as_deref(), like)?;
        let there = folder.to_string_lossy();
        let haves = packing::filter_haves(root, Some(&json!(runfolder::haves(&there))));
        let pack = TempPath::try_from_path(packing::pack(root, sent.target(), &haves)?)
            .map_err(|e| e.to_string())?;
        runfolder::land(&there, Some(&pack), sent)
    }

    /// Where in `folder`, which holds this code, the command starts.
    pub(crate) fn start_in(&self, folder: &Path) -> Result<PathBuf, String> {
        let parts = self.sub.split('/').filter(|part| !part.is_empty());
        let dir = parts.fold(folder.to_path_buf(), |dir, part| dir.join(part));
        if !dir.is_dir() {
            return Err(not_sent(&self.sub));
        }
        Ok(dir)
    }

    /// Copy the results of a run in `folder` here back into the project; of one
    /// that failed, those it changed `before`.
    pub(crate) fn bring_here(
        &self,
        sent: &Sent,
        folder: &Path,
        before: Option<&Before>,
        w: &mut impl Write,
    ) -> Value {
        let source = Side::Here(folder.to_path_buf());
        let untouched = before.map_or_else(Vec::new, |before| before.untouched(folder));
        brought(
            changed_since(&folder.to_string_lossy(), sent.target())
                .and_then(|there| self.copy_back(sent, &source, there, untouched, w)),
        )
    }

    /// Send `sent` for the command `exec_id`, unless the user stops its `menu`
    /// entry: `PROGRESS sending <bytes> <total>`.
    pub(crate) fn send<'a>(
        &'a self,
        sent: &'a Sent,
        hub: &'a PeerClientHub,
        slug: &'a str,
        exec_id: &str,
        menu: &Run,
        w: &mut impl Write,
    ) -> Result<SentCode<'a>, String> {
        writeln!(w, "PROGRESS sending 0 0").map_err(|_| STOPPED)?;
        let root = &self.root;
        let (repo, name) = self.identity();
        let open = json!({
            "t": "agentWorkOpen",
            "repo": repo,
            "name": name,
            "origin": self.origin.as_deref().map(without_login),
        });
        let opened = hub.peer_request(slug, OPEN_TIMEOUT, open)?;
        let code = SentCode {
            code: self,
            hub,
            slug,
            work_id: string_of(&opened, "id"),
            exec_id: exec_id.to_string(),
            sent,
        };
        let haves = packing::filter_haves(root, opened.get("have"));
        let pack = TempPath::try_from_path(packing::pack(root, code.sent.target(), &haves)?)
            .map_err(|e| e.to_string())?;
        each_piece(&pack, MAX_PACK_BYTES, |b64, done, total| {
            if menu.stopped() {
                return Err(workruns::STOPPED.to_string());
            }
            let piece = json!({ "t": "agentWorkPut", "id": code.work_id, "b64": b64 });
            hub.peer_request(slug, CHUNK_TIMEOUT, piece)?;
            writeln!(w, "PROGRESS sending {done} {total}").map_err(|_| STOPPED.to_string())
        })?;
        Ok(code)
    }

    /// Copy what the paths to bring hold at `source` into the project, `there`
    /// being the files changed at it since `sent` and `untouched` the ones to leave.
    fn copy_back(
        &self,
        sent: &Sent,
        source: &Side,
        there: Vec<String>,
        untouched: Vec<String>,
        w: &mut impl Write,
    ) -> Result<Value, String> {
        let (root, bring) = (&self.root, &self.bring);
        let names = |v: Vec<String>| v.into_iter().collect::<HashSet<_>>();
        let untouched = names(untouched);
        let mut found = source.files(bring)?;
        found.retain(|f| !untouched.contains(&f.path));
        let paths: Vec<String> = found.iter().map(|f| f.path.clone()).collect();
        let missing: Vec<&String> = bring
            .iter()
            .filter(|b| !paths.iter().any(|p| within(std::slice::from_ref(b), p)))
            .collect();
        let target = sent.target();
        let listed = crate::git::path_args(
            &["ls-tree", "-r", "-z", "--name-only", target],
            &bring.iter().map(String::as_str).collect::<Vec<_>>(),
        );
        let known = names(split_names(&git_out(root, &listed)?));
        let here = names(changed_since(root, target)?);
        let sorted = sort_out(&paths, &known, &names(there), &here);
        let take: HashSet<&String> = sorted.take.iter().collect();
        let here = Side::Here(PathBuf::from(root));
        let mine = here.files(bring).unwrap_or_default();
        let mine: HashMap<&str, &FileRec> = mine.iter().map(|f| (f.path.as_str(), f)).collect();
        let files: Vec<_> = found
            .iter()
            .filter(|f| take.contains(&f.path))
            .filter(|f| !mine.get(f.path.as_str()).is_some_and(|m| same(m, f)))
            .cloned()
            .collect();
        let out = if files.is_empty() {
            Outcome::default()
        } else {
            let gone = Cell::new(false);
            let stop = || match gone.get() {
                true => Err("the copy back was stopped".to_string()),
                false => Ok(()),
            };
            ignoredrun::copy(source, &here, &files, &stop, |done, total, _| {
                let said = writeln!(w, "PROGRESS bringing {done} {total}");
                gone.set(said.and_then(|_| w.flush()).is_err());
            })
        };
        Ok(json!({
            "files": out.files,
            "replaced": out.replaced,
            "missing": missing,
            "changedHere": sorted.both.iter().take(NAMED).collect::<Vec<_>>(),
            "changedHereCount": sorted.both.len(),
            "error": out.error,
        }))
    }
}

/// What `lpm exec` is told of results copied back, or not.
fn brought(copied: Result<Value, String>) -> Value {
    copied.unwrap_or_else(|e| json!({ "files": 0, "replaced": 0, "error": e }))
}

/// Code the other computer has, or is being sent. Dropping it ends the run's turn
/// there, or the transfer when no command took it.
pub(crate) struct SentCode<'a> {
    code: &'a Code,
    hub: &'a PeerClientHub,
    slug: &'a str,
    work_id: String,
    exec_id: String,
    sent: &'a Sent,
}

impl Drop for SentCode<'_> {
    fn drop(&mut self) {
        let done = json!({ "t": "agentWorkDone", "id": self.exec_id, "work": self.work_id });
        let _ = self.hub.send_waiting(self.slug, done.to_string());
    }
}

/// What to do with the files the paths hold there.
#[derive(Debug, Default, PartialEq)]
struct Sorted {
    take: Vec<String>,
    /// Changed there and, since the code was sent, here too.
    both: Vec<String>,
}

/// `files` is everything there; `sent` the ones that were in the code, `there`
/// and `here` the ones changed since on each side.
fn sort_out(
    files: &[String],
    sent: &HashSet<String>,
    there: &HashSet<String>,
    here: &HashSet<String>,
) -> Sorted {
    let mut out = Sorted::default();
    for file in files {
        if sent.contains(file) && !there.contains(file) {
            continue;
        }
        if here.contains(file) {
            out.both.push(file.clone());
        } else {
            out.take.push(file.clone());
        }
    }
    out
}

impl SentCode<'_> {
    /// The code's part of the command's `agentExec` frame.
    pub(crate) fn work(&self) -> Value {
        json!({
            "id": self.work_id,
            "head": self.sent.head,
            "snapshot": self.sent.snapshot,
            "sub": self.code.sub,
            "keep": !self.code.bring.is_empty(),
            "bring": self.code.bring,
        })
    }

    /// Copy the results back, `results` being what the host said of them:
    /// `PROGRESS bringing <bytes> <total>`.
    pub(crate) fn bring(&self, results: &Value, w: &mut impl Write) -> Value {
        if let Some(e) = results["error"].as_str() {
            return brought(Err(format!("couldn't tell what the command changed: {e}")));
        }
        let source = Side::There(Remote {
            hub: self.hub,
            slug: self.slug.to_string(),
            cwd: string_of(results, "root"),
            agent: Some(AgentCopy {
                force: false,
                run: self.exec_id.clone(),
            }),
        });
        // An older lpm there doesn't say what the run left as it was.
        let untouched = serde_json::from_value(results["untouched"].clone()).unwrap_or_default();
        brought(
            serde_json::from_value(results["changed"].clone())
                .map_err(|_| "the other computer didn't say what the command changed".to_string())
                .and_then(|there| self.code.copy_back(self.sent, &source, there, untouched, w)),
        )
    }
}

#[cfg(test)]
#[path = "agentcode_tests.rs"]
mod tests;
