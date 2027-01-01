// Git subsystem — port of desktop/git.go + desktop/watcher.go. All commands are
// synchronous `git`/`gh` subprocess wrappers; the watcher uses the `notify`
// crate. Struct JSON field names must match what the frontend deserializes.
use crate::githeaddiff::{diff_head, PLAIN};
use crate::gitpaths::{blob, Place};
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use std::borrow::Cow;
use std::collections::{HashMap, HashSet};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::RecvTimeoutError;
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::Emitter;

// ---- helpers ----------------------------------------------------------------

/// Build a git/gh invocation, routed to the project's SSH host when `cwd`
/// resolves to a remote project, else run as a local subprocess. Remote commands
/// carry the cwd + env inside the ssh script (see sshexec); local commands set
/// them on the child directly. Every downstream helper funnels through here, so a
/// remote project's whole git surface follows without per-command changes.
pub(crate) fn tool_command(
    cwd: &str,
    program: &str,
    args: &[&str],
    envs: &[(&str, &str)],
) -> Command {
    // A WSL folder's git is the distro's, which reads its own files natively.
    #[cfg(windows)]
    if let Some(target) = crate::wsl::parse(cwd) {
        return crate::wsl::tool_command(&target, program, args, envs);
    }
    match crate::sshexec::remote_project_for_path(cwd) {
        Some(ssh) => crate::sshexec::remote_command(&ssh, cwd, program, args, envs),
        None => {
            let mut cmd = crate::osproc::command(program);
            cmd.args(args).current_dir(cwd);
            for (k, v) in envs {
                cmd.env(k, v);
            }
            cmd
        }
    }
}

pub(crate) fn git_command(cwd: &str, args: &[&str], envs: &[(&str, &str)]) -> Command {
    tool_command(cwd, "git", args, envs)
}

/// A git command's arguments over real file names, read literally: otherwise
/// `[ab].txt` is a pattern that also matches `a.txt`. Not for `:/` and friends.
pub(crate) fn path_args<'a>(verb: &[&'a str], paths: &[&'a str]) -> Vec<&'a str> {
    [&["--literal-pathspecs"], verb, &["--"], paths].concat()
}

/// Run git in `cwd`, trimmed stdout on success; trimmed stderr (or status) on error.
pub(crate) fn git_out(cwd: &str, args: &[&str]) -> Result<String, String> {
    git_out_env(cwd, args, &[])
}

/// Like `git_out`, with extra environment variables set on the git process.
pub(crate) fn git_out_env(
    cwd: &str,
    args: &[&str],
    envs: &[(&str, &str)],
) -> Result<String, String> {
    tool_out(cwd, "git", args, envs)
}

/// Run `program` in `cwd`, trimmed stdout on success; trimmed stderr (or status) on error.
pub(crate) fn tool_out(
    cwd: &str,
    program: &str,
    args: &[&str],
    envs: &[(&str, &str)],
) -> Result<String, String> {
    command_out(tool_command(cwd, program, args, envs), program)
}

/// Run `cmd`, trimmed stdout on success; trimmed stderr (or status) on error.
pub(crate) fn command_out(mut cmd: Command, program: &str) -> Result<String, String> {
    let out = cmd.output().map_err(|e| e.to_string())?;
    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
        if !stderr.is_empty() {
            return Err(stderr);
        }
        return Err(format!("{program} exited with status {}", out.status));
    }
    Ok(String::from_utf8_lossy(&out.stdout).trim().to_string())
}

/// Raw stdout (NOT trimmed, exit code ignored). For porcelain -z (leading
/// spaces matter) and `diff --no-index` (exits 1 on differences).
fn git_raw(cwd: &str, args: &[&str]) -> String {
    git_command(cwd, args, &[])
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).into_owned())
        .unwrap_or_default()
}

/// Raw stdout bytes of a successful command, empty otherwise. Bytes (not lossy
/// UTF-8) so binary content is detectable before it is decoded for display.
pub(crate) fn git_bytes(cwd: &str, args: &[&str]) -> Vec<u8> {
    git_command(cwd, args, &[])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| o.stdout)
        .unwrap_or_default()
}

fn branch_exists(cwd: &str, ref_: &str) -> bool {
    git_out(cwd, &["show-ref", "--verify", "--quiet", ref_]).is_ok()
}

/// A branch's name as a revision. A tag of the same name would win, so the
/// branch is then spelled out.
pub(crate) fn branch_rev(cwd: &str, name: &str) -> String {
    let named = |kind: &str| branch_exists(cwd, &format!("refs/{kind}/{name}"));
    if named("tags") && named("heads") {
        return format!("heads/{name}");
    }
    name.to_string()
}

/// Resolve a branch name to a usable ref: local head as-is, else origin/<name>,
/// else first other remote/<name>, else unchanged.
fn resolve_branch_ref(cwd: &str, name: &str) -> String {
    if branch_exists(cwd, &format!("refs/heads/{name}")) {
        return branch_rev(cwd, name);
    }
    let heads = format!("refs/heads/{name}");
    let remotes = format!("refs/remotes/*/{name}");
    let out = git_out(
        cwd,
        &["for-each-ref", "--format=%(refname)", &heads, &remotes],
    )
    .unwrap_or_default();
    let origin = format!("refs/remotes/origin/{name}");
    let mut first_remote = String::new();
    for line in out.lines() {
        let l = line.trim();
        if l == origin {
            return format!("origin/{name}");
        }
        if first_remote.is_empty() {
            if let Some(rest) = l.strip_prefix("refs/remotes/") {
                first_remote = rest.to_string();
            }
        }
    }
    if !first_remote.is_empty() {
        return first_remote;
    }
    name.to_string()
}

/// Resolve and validate a base branch for the `_ref` (base...HEAD) commands.
pub(crate) fn resolve_base(cwd: &str, base: &str) -> Result<String, String> {
    if base.is_empty() {
        return Err("base branch required".into());
    }
    Ok(resolve_branch_ref(cwd, base))
}

/// Shared prefix for read-only porcelain status queries. --no-optional-locks
/// keeps these frequently-polled reads from contending on the index lock.
const STATUS_PORCELAIN: &[&str] = &["--no-optional-locks", "status", "--porcelain=v1", "-z"];

/// Map a porcelain/diff status code byte to its display status.
pub(crate) fn status_label(code: u8) -> &'static str {
    match code {
        b'A' => "added",
        b'D' => "deleted",
        b'R' | b'C' => "renamed",
        _ => "modified",
    }
}

pub(crate) fn parse_ahead_behind(tail: &str) -> (i64, i64) {
    let (mut ahead, mut behind) = (0i64, 0i64);
    if let (Some(s), Some(e)) = (tail.find('['), tail.find(']')) {
        for part in tail[s + 1..e].split(',') {
            let p = part.trim();
            if let Some(n) = p.strip_prefix("ahead ") {
                ahead = n.trim().parse().unwrap_or(0);
            } else if let Some(n) = p.strip_prefix("behind ") {
                behind = n.trim().parse().unwrap_or(0);
            }
        }
    }
    (ahead, behind)
}

fn pull_args(strategy: &str) -> Vec<&'static str> {
    match strategy {
        "rebase" => vec!["pull", "--rebase"],
        // Spelled out: a bare `git pull` on a branch that is also ahead refuses to
        // run unless the user configured pull.rebase.
        "ff" => vec!["pull", "--no-rebase"],
        _ => vec!["pull", "--ff-only"],
    }
}

/// `git pull`, run once more when another fetch in the same repo (the origin
/// check, an editor, an agent) finished mid-pull: both list the branch in
/// FETCH_HEAD, and git refuses before it changes anything.
pub(crate) fn pull_out(cwd: &str, args: &[&str]) -> Result<String, String> {
    match git_out(cwd, args) {
        Err(e) if e.contains("to multiple branches") => git_out(cwd, args),
        pulled => pulled,
    }
}

// ---- structs (JSON field names must match the frontend) ---------------------

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct GitStatus {
    pub branch: String,
    pub detached: bool,
    pub uncommitted: i64,
    pub is_git_repo: bool,
    pub has_upstream: bool,
    pub ahead: i64,
    pub behind: i64,
    // Whether any remote is configured, so a branch with no upstream can offer
    // a first push. Implied by an upstream; probed only without one.
    pub has_remote: bool,
    // Git failed on a folder that has a repository, so nothing here says what's in it.
    #[serde(skip_serializing_if = "std::ops::Not::not")]
    pub unreadable: bool,
    // Files still in conflict, and the merge or rebase left open around them.
    #[serde(skip_serializing_if = "none_left")]
    pub conflicts: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub halfway: Option<crate::git_halfway::Halfway>,
}

fn none_left(count: &i64) -> bool {
    *count == 0
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangedFile {
    pub path: String,
    pub status: String,
    pub staged: bool,
    /// Where a renamed file was, when git's answer says.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub old_path: Option<String>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Branch {
    pub name: String,
    pub committer_date: i64,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub remote: String,
}

#[derive(Serialize)]
pub struct BranchCommit {
    pub hash: String,
    pub subject: String,
    pub author: String,
    pub date: String, // relative (%ar)
}

/// The `git log` format `parse_commits` reads.
pub(crate) const COMMIT_LOG_FORMAT: &str = "--format=%h%x00%s%x00%an%x00%ar";

/// `git log` output in `COMMIT_LOG_FORMAT`, one commit per line.
pub(crate) fn parse_commits(out: &str) -> Vec<BranchCommit> {
    out.lines()
        .filter_map(|line| {
            let parts: Vec<&str> = line.splitn(4, '\u{0}').collect();
            if parts.len() < 4 {
                return None;
            }
            Some(BranchCommit {
                hash: parts[0].to_string(),
                subject: parts[1].to_string(),
                author: parts[2].to_string(),
                date: parts[3].to_string(),
            })
        })
        .collect()
}

// ---- status / changed files / diff ------------------------------------------

fn parse_status_header(header: &str, st: &mut GitStatus, cwd: &str) {
    if header == "HEAD (no branch)" {
        st.detached = true;
        st.branch = git_out(cwd, &["rev-parse", "--short", "HEAD"]).unwrap_or_default();
        return;
    }
    if let Some(rest) = header.strip_prefix("No commits yet on ") {
        // A clone of an empty repository tracks a branch that isn't there yet:
        // `main...origin/main [gone]`.
        st.branch = rest.split("...").next().unwrap_or(rest).to_string();
        return;
    }
    if let Some(i) = header.find("...") {
        let tail = &header[i + 3..];
        st.branch = header[..i].to_string();
        // Git keeps naming an upstream that has been deleted on the remote.
        st.has_upstream = !tail.ends_with(" [gone]");
        let (a, b) = parse_ahead_behind(tail);
        st.ahead = a;
        st.behind = b;
        return;
    }
    st.branch = match header.find(' ') {
        Some(i) => header[..i].to_string(),
        None => header.to_string(),
    };
}

#[tauri::command(async)]
pub fn git_status(cwd: String) -> GitStatus {
    // Note: default (collapsed) untracked counting — a wholly-untracked dir
    // counts as one entry here; the file list (git_changed_files) expands it.
    let out = match git_out(&cwd, &[STATUS_PORCELAIN, &["--branch"]].concat()) {
        Ok(o) => o,
        Err(_) => return crate::git_unreadable::status(&cwd),
    };
    let mut st = GitStatus {
        is_git_repo: true,
        ..Default::default()
    };
    let entries: Vec<&str> = out.split('\u{0}').collect();
    let mut start = 0;
    if let Some(first) = entries.first() {
        if let Some(header) = first.strip_prefix("## ") {
            parse_status_header(header, &mut st, &cwd);
            start = 1;
        }
    }
    let (mut staged, mut unstaged, mut untracked) = (0i64, 0i64, 0i64);
    let mut i = start;
    while i < entries.len() {
        let entry = entries[i];
        if entry.len() < 2 {
            i += 1;
            continue;
        }
        let b = entry.as_bytes();
        let (x, y) = (b[0], b[1]);
        if matches!(x, b'R' | b'C') || matches!(y, b'R' | b'C') {
            i += 1; // skip the from-path chunk
        }
        if x == b'?' && y == b'?' {
            untracked += 1;
        } else {
            if x != b' ' {
                staged += 1;
            }
            if y != b' ' {
                unstaged += 1;
            }
            if crate::gitconflict::is_unmerged(x, y) {
                st.conflicts += 1;
            }
        }
        i += 1;
    }
    st.uncommitted = if staged > unstaged {
        staged + untracked
    } else {
        unstaged + untracked
    };
    st.halfway = crate::git_halfway::of(&cwd);
    fill_has_remote(&mut st, &cwd);
    st
}

fn fill_has_remote(st: &mut GitStatus, cwd: &str) {
    st.has_remote = st.has_upstream
        || (st.is_git_repo
            && git_out(cwd, &["remote"])
                .map(|o| !o.is_empty())
                .unwrap_or(false));
}

/// Where `cwd` sits inside its repository (`apps/web/`, empty at the top
/// level). Git's own listings and `HEAD:` blobs are named from there, so a
/// cwd-relative path needs this prefix to be looked up in either.
#[tauri::command(async)]
pub fn git_show_prefix(cwd: String) -> Result<String, String> {
    git_out(&cwd, &["rev-parse", "--show-prefix"])
}

#[tauri::command(async)]
pub fn git_changed_files(cwd: String) -> Vec<ChangedFile> {
    // --untracked-files=all lists each untracked file individually; without it
    // git collapses a wholly-untracked directory into one `dir/` entry, which
    // renders as a blank (no filename) row.
    let raw = git_raw(
        &cwd,
        &[STATUS_PORCELAIN, &["--untracked-files=all"]].concat(),
    );
    let entries: Vec<&str> = raw.split('\u{0}').collect();
    let mut files = Vec::new();
    let mut i = 0;
    while i < entries.len() {
        let entry = entries[i];
        if entry.len() < 4 {
            i += 1;
            continue;
        }
        let b = entry.as_bytes();
        let (x, y) = (b[0], b[1]);
        // Trailing slash can survive for an untracked nested repo even with
        // --untracked-files=all; trim it so the path never renders blank.
        let path = entry[3..].trim_end_matches('/').to_string();
        let consumes_two = matches!(x, b'R' | b'C') || matches!(y, b'R' | b'C');
        if x == b'?' && y == b'?' {
            files.push(ChangedFile {
                path,
                status: "untracked".into(),
                staged: false,
                old_path: None,
            });
        } else {
            let mut status = "modified";
            let mut staged = false;
            if crate::gitconflict::is_unmerged(x, y) {
                status = "conflicted";
            } else if x != b' ' && x != b'?' {
                staged = true;
                status = status_label(x);
            } else if y == b'D' {
                status = "deleted";
            }
            files.push(ChangedFile {
                path,
                status: status.into(),
                staged,
                old_path: None,
            });
        }
        if consumes_two {
            i += 1;
        }
        i += 1;
    }
    Place::of(&cwd).listed(files)
}

/// Parse a single `git status --porcelain -z --branch --untracked-files=all`
/// output into both the status header (branch/ahead-behind) and the expanded
/// changed-file list, reusing the same parsing rules as `git_status` +
/// `git_changed_files`. Pure so it is unit-testable without a real repo. `cwd`
/// is only consulted for the detached/no-commits header cases.
fn parse_status_and_files(raw: &str, cwd: &str) -> (GitStatus, Vec<ChangedFile>) {
    let mut st = GitStatus {
        is_git_repo: true,
        ..Default::default()
    };
    let entries: Vec<&str> = raw.split('\u{0}').collect();
    let mut start = 0;
    if let Some(first) = entries.first() {
        if let Some(header) = first.strip_prefix("## ") {
            parse_status_header(header, &mut st, cwd);
            start = 1;
        }
    }
    let (mut staged, mut unstaged, mut untracked) = (0i64, 0i64, 0i64);
    let mut files = Vec::new();
    let mut i = start;
    while i < entries.len() {
        let entry = entries[i];
        // Too short to be one, or a file Git ignores.
        if entry.len() < 4 || entry.starts_with("!! ") {
            i += 1;
            continue;
        }
        let b = entry.as_bytes();
        let (x, y) = (b[0], b[1]);
        let consumes_two = matches!(x, b'R' | b'C') || matches!(y, b'R' | b'C');
        // Trailing slash can survive for an untracked nested repo even with
        // --untracked-files=all; trim it so the path never renders blank.
        let path = entry[3..].trim_end_matches('/').to_string();
        if x == b'?' && y == b'?' {
            untracked += 1;
            files.push(ChangedFile {
                path,
                status: "untracked".into(),
                staged: false,
                old_path: None,
            });
        } else {
            if x != b' ' {
                staged += 1;
            }
            if y != b' ' {
                unstaged += 1;
            }
            let mut status = "modified";
            let mut staged_f = false;
            if crate::gitconflict::is_unmerged(x, y) {
                status = "conflicted";
            } else if x != b' ' && x != b'?' {
                staged_f = true;
                status = status_label(x);
            } else if y == b'D' {
                status = "deleted";
            }
            files.push(ChangedFile {
                path,
                status: status.into(),
                staged: staged_f,
                old_path: None,
            });
        }
        if consumes_two {
            i += 1; // skip the from-path chunk of a rename/copy
        }
        i += 1;
    }
    st.uncommitted = if staged > unstaged {
        staged + untracked
    } else {
        unstaged + untracked
    };
    (st, files)
}

/// Status header + expanded changed-file list from ONE porcelain scan, for
/// callers that need both without paying for two `git status` invocations (the
/// phone's review snapshot). Note the counting difference from `git_status`:
/// `--untracked-files=all` counts every untracked file, so a wholly-untracked
/// directory inflates `uncommitted` here — acceptable where the expanded file
/// list is shown anyway. `git_status`/`git_changed_files` keep their behavior.
pub fn git_status_and_files(cwd: &str) -> (GitStatus, Vec<ChangedFile>) {
    let (st, files, _) = scan(cwd, &[]);
    (st, files)
}

/// The same scan, with the files and folders Git ignores.
pub(crate) fn git_status_files_and_ignored(
    cwd: &str,
) -> (GitStatus, Vec<ChangedFile>, Vec<String>) {
    let (st, files, raw) = scan(cwd, &["--ignored=matching"]);
    (st, files, crate::ignored_own::Status::of(&raw).ignored)
}

fn scan(cwd: &str, more: &[&str]) -> (GitStatus, Vec<ChangedFile>, String) {
    let args = [
        STATUS_PORCELAIN,
        &["--branch", "--untracked-files=all"],
        more,
    ]
    .concat();
    let raw = match git_command(cwd, &args, &[]).output() {
        Ok(o) if o.status.success() => String::from_utf8_lossy(&o.stdout).into_owned(),
        _ => {
            return (
                crate::git_unreadable::status(cwd),
                Vec::new(),
                String::new(),
            )
        }
    };
    let (mut st, files) = parse_status_and_files(&raw, cwd);
    fill_has_remote(&mut st, cwd);
    (st, Place::of(cwd).listed(files), raw)
}

/// Which of `paths` git tracks. `-z` keeps names as they are: otherwise git
/// quotes non-ASCII ones, and they match nothing.
fn tracked_files(cwd: &str, paths: &[&str]) -> Result<HashSet<String>, String> {
    Ok(git_out(cwd, &path_args(&["ls-files", "-z"], paths))?
        .split('\0')
        .filter(|p| !p.is_empty())
        .map(String::from)
        .collect())
}

/// One text's diff to another, "" when they are the same.
pub(crate) fn text_diff(name: &str, before: &str, after: &str) -> Result<String, String> {
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    let at = |side: &str| std::path::Path::new(side).join(name);
    for (side, text) in [("a", before), ("b", after)] {
        std::fs::create_dir(dir.path().join(side)).map_err(|e| e.to_string())?;
        std::fs::write(dir.path().join(at(side)), text).map_err(|e| e.to_string())?;
    }
    let (a, b) = (at("a"), at("b"));
    let verb = [&["diff", "--no-index"], &PLAIN[..]].concat();
    let files = ["--", &a.to_string_lossy(), &b.to_string_lossy()].map(str::to_string);
    let files: Vec<&str> = files.iter().map(String::as_str).collect();
    Ok(git_raw(&dir.path().to_string_lossy(), &[&verb[..], &files].concat()))
}

/// An untracked file's diff, all of it added.
pub(crate) fn new_file_diff(cwd: &str, path: &str) -> String {
    let verb = [&["diff", "--no-index"], &PLAIN[..]].concat();
    git_raw(cwd, &[&verb[..], &["--", "/dev/null", path]].concat())
}

#[tauri::command(async)]
pub fn git_diff(cwd: String, files: Vec<String>) -> Result<String, String> {
    if files.is_empty() {
        return Err("no files".into());
    }
    let paths: Vec<&str> = files.iter().map(String::as_str).collect();
    let tracked = diff_head(&cwd, &[], &paths).unwrap_or_default();
    let tracked_set = tracked_files(&cwd, &paths).unwrap_or_default();

    let mut out = String::new();
    out.push_str(&tracked);
    if !tracked.is_empty() {
        out.push('\n');
    }
    for f in &files {
        if !tracked_set.contains(f.as_str()) {
            let d = new_file_diff(&cwd, f);
            if !d.is_empty() {
                out.push_str(&d);
                out.push('\n');
            }
        }
    }
    Ok(out)
}

/// `git_diff` of what a commit takes: `files` whole, and the changes picked in
/// `parts`.
pub(crate) fn picked_diff(
    cwd: String,
    files: Vec<String>,
    parts: &[crate::gitparts::PickedParts],
) -> Result<String, String> {
    let some = crate::gitparts::picked_diff(&cwd, parts)?;
    if files.is_empty() {
        return Ok(some);
    }
    git_diff(cwd, files).map(|whole| whole + &some)
}

/// One file's raw diff in a batch reply. `diff` is the unified diff text (empty
/// for a file with no changes); binary detection + size capping are applied by
/// the caller, exactly as the single-file path does. `error` is reserved for a
/// per-file failure that shouldn't sink the whole batch (unused today — a file
/// that can't be diffed degrades to an empty `diff`, mirroring `git_diff`).
pub struct BatchDiff {
    pub path: String,
    pub diff: String,
    pub error: Option<String>,
}

/// Tokenize a `diff --git …` header tail into whitespace-separated tokens,
/// keeping a C-quoted token (`"…"`, with `\"`/`\\` escapes) intact even when it
/// contains spaces. Quote/space/backslash are ASCII, and non-ASCII bytes only
/// appear octal-escaped inside quotes (core.quotePath) or raw inside an
/// unquoted token, so byte scanning never splits a multibyte char.
fn header_tokens(s: &str) -> Vec<&str> {
    let bytes = s.as_bytes();
    let mut toks = Vec::new();
    let mut i = 0;
    while i < bytes.len() {
        while i < bytes.len() && bytes[i] == b' ' {
            i += 1;
        }
        if i >= bytes.len() {
            break;
        }
        let start = i;
        if bytes[i] == b'"' {
            i += 1;
            while i < bytes.len() {
                match bytes[i] {
                    b'\\' => i += 2,
                    b'"' => {
                        i += 1;
                        break;
                    }
                    _ => i += 1,
                }
            }
        } else {
            while i < bytes.len() && bytes[i] != b' ' {
                i += 1;
            }
        }
        toks.push(&s[start..i.min(s.len())]);
    }
    toks
}

/// Decode git's C-style quoted path (`"caf\303\251.txt"`) to its literal form.
/// Handles `\n \t \r \" \\` and 3-digit octal byte escapes; reassembled bytes
/// are lossily decoded so a UTF-8 path round-trips.
pub(crate) fn c_unquote(tok: &str) -> String {
    let inner = tok
        .strip_prefix('"')
        .and_then(|s| s.strip_suffix('"'))
        .unwrap_or(tok);
    let bytes = inner.as_bytes();
    let mut out: Vec<u8> = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'\\' && i + 1 < bytes.len() {
            match bytes[i + 1] {
                b'n' => {
                    out.push(b'\n');
                    i += 2;
                }
                b't' => {
                    out.push(b'\t');
                    i += 2;
                }
                b'r' => {
                    out.push(b'\r');
                    i += 2;
                }
                b'"' => {
                    out.push(b'"');
                    i += 2;
                }
                b'\\' => {
                    out.push(b'\\');
                    i += 2;
                }
                b'0'..=b'7' => {
                    let mut val: u32 = 0;
                    let mut j = i + 1;
                    let mut n = 0;
                    while j < bytes.len() && n < 3 && (b'0'..=b'7').contains(&bytes[j]) {
                        val = val * 8 + u32::from(bytes[j] - b'0');
                        j += 1;
                        n += 1;
                    }
                    out.push(val as u8);
                    i = j;
                }
                _ => {
                    out.push(bytes[i]);
                    i += 1;
                }
            }
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// Extract the current-side (`b/`) path from a `diff --git a/… b/…` header,
/// unquoting git's C-style form. Returns None when the header is the ambiguous
/// unquoted-path-with-spaces form (more than two tokens), so the caller can fall
/// back to a per-file diff for that path.
fn diff_git_b_path(line: &str) -> Option<String> {
    let rest = line.trim_end().strip_prefix("diff --git ")?;
    let toks = header_tokens(rest);
    if toks.len() != 2 {
        return None;
    }
    let b = toks[1];
    let b = if b.starts_with('"') {
        c_unquote(b)
    } else {
        b.to_string()
    };
    b.strip_prefix("b/").map(str::to_string)
}

/// Split a multi-file `git diff` into (b-path, chunk) pairs, one per `diff
/// --git` header. A chunk whose header path can't be resolved is paired with an
/// empty path so the caller can fall back to a per-file diff for it.
fn split_diff_by_file(diff: &str) -> Vec<(String, String)> {
    let mut out = Vec::new();
    let mut path: Option<String> = None;
    let mut chunk = String::new();
    for line in diff.split_inclusive('\n') {
        if line.starts_with("diff --git ") {
            if let Some(p) = path.take() {
                out.push((p, std::mem::take(&mut chunk)));
            } else {
                chunk.clear(); // drop any preamble before the first header
            }
            path = Some(diff_git_b_path(line).unwrap_or_default());
        }
        chunk.push_str(line);
    }
    if let Some(p) = path.take() {
        out.push((p, chunk));
    }
    out
}

/// Batch form of `git_diff`: one entry per requested path (order preserved),
/// from a single `git diff HEAD -- <tracked paths>` split per file, plus a
/// `git diff --no-index` for each untracked path. A tracked path whose header
/// couldn't be matched (or that had no changes) falls back to a per-file
/// `git diff HEAD --`, so every requested path yields an entry.
pub fn git_diffs(cwd: &str, paths: &[String]) -> Vec<BatchDiff> {
    if paths.is_empty() {
        return Vec::new();
    }
    let names: Vec<&str> = paths.iter().map(String::as_str).collect();
    // Without this answer a file that has changes would read as a new one.
    let tracked = match tracked_files(cwd, &names) {
        Ok(tracked) => tracked,
        Err(error) => {
            return paths
                .iter()
                .map(|p| BatchDiff {
                    path: p.clone(),
                    diff: String::new(),
                    error: Some(error.clone()),
                })
                .collect()
        }
    };

    let tracked_paths: Vec<&str> = names
        .iter()
        .copied()
        .filter(|p| tracked.contains(*p))
        .collect();
    let mut matched: HashMap<String, String> = HashMap::new();
    if !tracked_paths.is_empty() {
        let batch = diff_head(cwd, &[], &tracked_paths).unwrap_or_default();
        let place = Place::of(cwd);
        for (p, chunk) in split_diff_by_file(&batch) {
            if !p.is_empty() {
                matched.insert(place.from_top(&p), chunk);
            }
        }
    }

    paths
        .iter()
        .map(|p| {
            let (diff, error) = if tracked.contains(p.as_str()) {
                match matched.remove(p) {
                    Some(d) => (d, None),
                    // Ambiguous header or no changes: cheap per-file fallback.
                    None => match diff_head(cwd, &[], &[p]) {
                        Ok(d) => (d, None),
                        Err(e) => (String::new(), Some(e)),
                    },
                }
            } else {
                (new_file_diff(cwd, p), None)
            };
            BatchDiff {
                path: p.clone(),
                diff,
                error,
            }
        })
        .collect()
}

#[tauri::command(async)]
pub fn git_diff_branch(cwd: String, base: String) -> Result<String, String> {
    let base = crate::git_branch_base::pull_base(&cwd, &base)?;
    let range = format!("{base}...HEAD");
    git_out(&cwd, &[&["diff"], &PLAIN[..], &[&range]].concat())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileDiff {
    original: String,
    modified: String,
    binary: bool,
    too_large: bool,
}

// Either side beyond this ships two full strings over IPC and makes Monaco diff
// them; past it we render a placeholder instead (like the binary case).
const MAX_DIFF_SIDE_BYTES: usize = 4 * 1024 * 1024;

pub(crate) fn is_binary(bytes: &[u8]) -> bool {
    bytes.iter().take(8000).any(|&b| b == 0)
}

/// HEAD vs working-tree content of one file, for a side-by-side (Monaco) view.
/// `original` is empty for an added file, `modified` empty for a deleted one.
#[tauri::command(async)]
pub fn git_file_diff(
    cwd: String,
    path: String,
    status: Option<String>,
) -> Result<FileDiff, String> {
    let work = std::path::Path::new(&cwd).join(&path);
    let mod_bytes = std::fs::read(&work).unwrap_or_default();

    let mut orig_bytes = git_bytes(&cwd, &["show", &blob("HEAD", &path)]);
    // Only a renamed file needs the rename probe.
    // A missing status (legacy caller) keeps the old always-probe behavior.
    let probe = matches!(status.as_deref(), Some("renamed") | None);
    if probe && orig_bytes.is_empty() && work.exists() {
        if let Some(src) = crate::gitdiscards::rename_sources(&cwd, &[&path]).first() {
            orig_bytes = git_bytes(&cwd, &["show", &blob("HEAD", src)]);
        }
    }

    Ok(file_diff_from_blobs(orig_bytes, mod_bytes))
}

/// Walk `--name-status -z` output as (status code, old path, path). A
/// rename/copy emits `<code>\0<old>\0<new>\0`; the new path is the one shown.
pub(crate) fn name_status_entries_z(raw: &str) -> Vec<(u8, Option<&str>, &str)> {
    let parts: Vec<&str> = raw.split('\u{0}').filter(|e| !e.is_empty()).collect();
    let mut entries = Vec::new();
    let mut i = 0;
    while i < parts.len() {
        let code = parts[i].as_bytes().first().copied().unwrap_or(b'M');
        let is_rename = matches!(code, b'R' | b'C');
        let path_idx = if is_rename { i + 2 } else { i + 1 };
        let Some(path) = parts.get(path_idx) else {
            break;
        };
        entries.push((code, is_rename.then(|| parts[i + 1]), *path));
        i = path_idx + 1;
    }
    entries
}

fn parse_name_status_z(raw: &str, staged: bool) -> Vec<ChangedFile> {
    name_status_entries_z(raw)
        .into_iter()
        .map(|(code, old, path)| ChangedFile {
            path: path.to_string(),
            status: status_label(code).into(),
            staged,
            old_path: old.map(str::to_string),
        })
        .collect()
}

fn file_diff_from_blobs(orig: Vec<u8>, modi: Vec<u8>) -> FileDiff {
    if is_binary(&orig) || is_binary(&modi) {
        return FileDiff {
            original: String::new(),
            modified: String::new(),
            binary: true,
            too_large: false,
        };
    }
    if orig.len() > MAX_DIFF_SIDE_BYTES || modi.len() > MAX_DIFF_SIDE_BYTES {
        return FileDiff {
            original: String::new(),
            modified: String::new(),
            binary: false,
            too_large: true,
        };
    }
    FileDiff {
        original: String::from_utf8_lossy(&orig).into_owned(),
        modified: String::from_utf8_lossy(&modi).into_owned(),
        binary: false,
        too_large: false,
    }
}

/// Files changed on this branch versus `base` (the `base...HEAD` range), for a
/// read-only branch review.
/// [git_diffs] for committed work: each path's diff across `range` (`a...b`), from
/// one `git diff` split per file, falling back to a per-file diff where a header
/// couldn't be matched.
pub fn git_diffs_range(cwd: &str, range: &str, paths: &[String]) -> Vec<BatchDiff> {
    if paths.is_empty() {
        return Vec::new();
    }
    let args = [&["diff"], &PLAIN[..], &[range]].concat();
    let names: Vec<&str> = paths.iter().map(String::as_str).collect();
    let place = Place::of(cwd);
    let mut matched: HashMap<String, String> =
        split_diff_by_file(&git_out(cwd, &path_args(&args, &names)).unwrap_or_default())
            .into_iter()
            .filter(|(p, _)| !p.is_empty())
            .map(|(p, chunk)| (place.from_top(&p), chunk))
            .collect();
    paths
        .iter()
        .map(|p| {
            let (diff, error) = match matched.remove(p) {
                Some(d) => (d, None),
                None => match git_out(cwd, &path_args(&args, &[p])) {
                    Ok(d) => (d, None),
                    Err(e) => (String::new(), Some(e)),
                },
            };
            BatchDiff {
                path: p.clone(),
                diff,
                error,
            }
        })
        .collect()
}

#[tauri::command(async)]
pub fn git_changed_files_ref(cwd: String, base: String) -> Result<Vec<ChangedFile>, String> {
    let base = resolve_base(&cwd, &base)?;
    let raw = git_raw(
        &cwd,
        &[
            "diff",
            "--name-status",
            "-z",
            "-M",
            &format!("{base}...HEAD"),
        ],
    );
    Ok(Place::of(&cwd).listed(parse_name_status_z(&raw, false)))
}

pub(crate) fn changed_files_between(
    cwd: &str,
    from: &str,
    to: &str,
) -> Result<Vec<ChangedFile>, String> {
    let raw = git_out(cwd, &["diff", "--name-status", "-z", "-M", from, to])?;
    Ok(Place::of(cwd).listed(parse_name_status_z(&raw, false)))
}

/// Files staged in the index (`git diff --cached`), for a read-only staged review.
#[tauri::command(async)]
pub fn git_changed_files_staged(cwd: String) -> Vec<ChangedFile> {
    let raw = git_raw(&cwd, &["diff", "--cached", "--name-status", "-z", "-M"]);
    Place::of(&cwd).listed(parse_name_status_z(&raw, true))
}

/// `base:path` vs `HEAD:path` blobs, for a read-only branch review of one file.
#[tauri::command(async)]
pub fn git_file_diff_ref(cwd: String, path: String, base: String) -> Result<FileDiff, String> {
    let base = resolve_base(&cwd, &base)?;
    let orig = git_bytes(&cwd, &["show", &blob(&base, &path)]);
    let modi = git_bytes(&cwd, &["show", &blob("HEAD", &path)]);
    Ok(file_diff_from_blobs(orig, modi))
}

/// `HEAD:path` vs index (`:path`) blobs, for a read-only staged review of one file.
#[tauri::command(async)]
pub fn git_file_diff_staged(cwd: String, path: String) -> Result<FileDiff, String> {
    let orig = git_bytes(&cwd, &["show", &blob("HEAD", &path)]);
    let modi = git_bytes(&cwd, &["show", &blob("", &path)]);
    Ok(file_diff_from_blobs(orig, modi))
}

/// One file's blob specs for a batch diff, as its changed-file entry has them, so
/// a renamed file's original side can come from its old path.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileDiffRequest {
    pub path: String,
    pub status: Option<String>,
    pub old_path: Option<String>,
}

/// The `<size>` from a `cat-file --batch` header (`<oid> <type> <size>`); None on
/// a miss line (`<spec> missing`) or anything else that doesn't end in a count.
pub(crate) fn cat_file_size(header: &str) -> Option<usize> {
    header.trim_end().rsplit(' ').next()?.parse().ok()
}

/// `cat-file --batch` is newline-delimited, so a spec must be a single line. A
/// tracked path may legally contain `\n`/`\r`; such a spec is treated as a miss
/// rather than written, which would split into two lines and desync the stream.
pub(crate) fn cat_file_spec_ok(spec: &str) -> bool {
    !spec.contains('\n') && !spec.contains('\r')
}

/// Fetch one blob from a running `cat-file --batch`: write its spec, read the
/// header, then exactly `size` bytes plus the trailing newline. Missing/unreadable
/// specs yield empty bytes (matching `git_bytes`). Write-one-read-one keeps the
/// single pipe from deadlocking on a large blob. An error means git, or the SSH
/// connection it runs over, is gone: no answer must not read as an empty file.
fn cat_file_blob(
    stdin: &mut std::process::ChildStdin,
    stdout: &mut std::io::BufReader<std::process::ChildStdout>,
    spec: &str,
) -> std::io::Result<Vec<u8>> {
    use std::io::{BufRead, Read, Write};
    if !cat_file_spec_ok(spec) {
        return Ok(Vec::new());
    }
    writeln!(stdin, "{spec}").and_then(|_| stdin.flush())?;
    let mut header = Vec::new();
    if stdout.read_until(b'\n', &mut header)? == 0 {
        return Err(std::io::ErrorKind::UnexpectedEof.into());
    }
    let Some(size) = cat_file_size(&String::from_utf8_lossy(&header)) else {
        return Ok(Vec::new());
    };
    let mut buf = vec![0u8; size];
    stdout.read_exact(&mut buf)?;
    let _ = stdout.read_exact(&mut [0u8; 1]); // trailing newline
    Ok(buf)
}

/// What a `cat-file --batch` that stopped answering said on its way out.
fn cat_file_gone(mut child: std::process::Child) -> String {
    use std::io::Read;
    let mut said = Vec::new();
    if let Some(mut stderr) = child.stderr.take() {
        let _ = stderr.read_to_end(&mut said);
    }
    let _ = child.wait();
    match String::from_utf8_lossy(&said).trim() {
        "" => "git stopped before it read the file".into(),
        said => said.to_string(),
    }
}

/// What each side of a review is read from, unless one is the working tree. An
/// empty revision is the index.
pub(crate) fn review_revs(
    cwd: &str,
    source: &str,
    base: String,
    head: Option<String>,
) -> Result<Option<(String, String)>, String> {
    Ok(match (source, head) {
        ("staged", _) => Some(("HEAD".to_string(), String::new())),
        ("base", Some(head)) => Some((base, head)),
        ("base", None) => Some((resolve_base(cwd, &base)?, "HEAD".to_string())),
        _ => None,
    })
}

/// Batch of `git_file_diff` for the all-files review: one `cat-file --batch`
/// process fetches every original-side blob (and index-side for staged) instead
/// of spawning `git show` per file. `source` is the ReviewMode; `base` is the
/// branch to compare with for `"base"` (resolved once). With `head`, both are
/// commits, and neither has to be checked out.
#[tauri::command(async)]
pub fn git_file_diffs(
    cwd: String,
    files: Vec<FileDiffRequest>,
    source: String,
    base: String,
    head: Option<String>,
) -> Result<HashMap<String, FileDiff>, String> {
    let mut out = HashMap::new();
    if files.is_empty() {
        return Ok(out);
    }
    let sides = review_revs(&cwd, &source, base, head)?;

    let mut child = git_command(&cwd, &["cat-file", "--batch"], &[])
        .stdin(std::process::Stdio::piped())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| e.to_string())?;
    let mut stdin = child.stdin.take().ok_or("cat-file stdin unavailable")?;
    let mut stdout =
        std::io::BufReader::new(child.stdout.take().ok_or("cat-file stdout unavailable")?);

    let mut renames = None;
    let mut read = |f: &FileDiffRequest| -> std::io::Result<FileDiff> {
        let path = &f.path;
        let (orig, modi) = match &sides {
            Some((from, to)) => {
                let was = f.old_path.as_ref().unwrap_or(path);
                (
                    cat_file_blob(&mut stdin, &mut stdout, &blob(from, was))?,
                    cat_file_blob(&mut stdin, &mut stdout, &blob(to, path))?,
                )
            }
            None => {
                let work = std::path::Path::new(&cwd).join(path);
                let modi = std::fs::read(&work).unwrap_or_default();
                let mut orig = cat_file_blob(&mut stdin, &mut stdout, &blob("HEAD", path))?;
                // A rename's original lives under its old path; probe only when the
                // new path has no HEAD blob but a working file exists, once a batch.
                if f.status.as_deref() == Some("renamed") && orig.is_empty() && work.exists() {
                    let renames = renames
                        .get_or_insert_with(|| crate::gitdiscards::staged_renames(&cwd));
                    if let Some((src, _)) = renames.iter().find(|(_, new)| new == path) {
                        orig = cat_file_blob(&mut stdin, &mut stdout, &blob("HEAD", src))?;
                    }
                }
                (orig, modi)
            }
        };
        Ok(file_diff_from_blobs(orig, modi))
    };
    for f in &files {
        match read(f) {
            Ok(diff) => out.insert(f.path.clone(), diff),
            Err(_) => {
                drop(stdin);
                return Err(cat_file_gone(child));
            }
        };
    }

    drop(stdin); // EOF so cat-file exits before we reap it
    let _ = child.wait();
    Ok(out)
}

/// Discards changes to `files`, keeping a copy first. Returns the copy's id
/// for Undo, or None when there was nothing to keep.
#[tauri::command(async)]
pub fn git_discard_files(cwd: String, files: Vec<String>) -> Result<Option<String>, String> {
    if files.is_empty() {
        return Ok(None);
    }
    crate::gitdiscards::check_can_discard(&cwd)?;
    let paths: Vec<&str> = files.iter().map(String::as_str).collect();
    let indexed = tracked_files(&cwd, &paths).map_err(|e| format!("ls-files: {e}"))?;
    let at_head = crate::gitdiscards::in_head(&cwd, &paths).map_err(|e| format!("ls-tree: {e}"))?;
    let (mut restore, rest): (Vec<&str>, Vec<&str>) =
        paths.iter().copied().partition(|f| at_head.contains(*f));
    let (added, untracked): (Vec<&str>, Vec<&str>) =
        rest.into_iter().partition(|f| indexed.contains(*f));
    let sources = crate::gitdiscards::rename_sources(&cwd, &added);
    restore.extend(sources.iter().map(String::as_str));

    let tracked = [restore.as_slice(), added.as_slice()].concat();
    let saved = crate::gitdiscards::save_paths(&cwd, &tracked, &untracked)
        .map_err(|e| format!("Couldn't keep a copy, so nothing was discarded: {e}"))?;
    let reset = |verb: &[&str], paths: &[&str], name: &str| {
        if paths.is_empty() {
            return Ok(());
        }
        git_out(&cwd, &path_args(verb, paths))
            .map(|_| ())
            .map_err(|e| format!("{name}: {e}"))
    };
    // Before the restore: a case-only rename is one file on a case-insensitive disk.
    reset(&["rm", "-f", "-q"], &added, "rm")?;
    reset(&["checkout", "HEAD"], &restore, "checkout")?;
    reset(&["clean", "-fd"], &untracked, "clean")?;
    crate::gitdiscards::remove_emptied_folders(&cwd, &untracked);
    Ok(saved)
}

/// Resets the working tree to HEAD, keeping a copy first. Returns the copy's id
/// for Undo, or None when there was nothing to keep.
#[tauri::command(async)]
pub fn git_discard_all(cwd: String) -> Result<Option<String>, String> {
    crate::gitdiscards::check_can_discard(&cwd)?;
    let saved = crate::gitdiscards::save_all(&cwd)
        .map_err(|e| format!("Couldn't keep a copy, so nothing was discarded: {e}"))?;
    git_out(&cwd, &["reset", "--hard", "HEAD"]).map_err(|e| format!("reset: {e}"))?;
    git_out(&cwd, &["clean", "-fd"]).map_err(|e| format!("clean: {e}"))?;
    Ok(saved)
}

// ---- branches ---------------------------------------------------------------

fn for_each_ref_branches(cwd: &str, pattern: &str, count: i64) -> Vec<(String, i64)> {
    let cnt = if count > 0 {
        format!("--count={count}")
    } else {
        String::new()
    };
    let mut args: Vec<&str> = vec![
        "for-each-ref",
        "--sort=-committerdate",
        pattern,
        // Not `:short`, which writes `heads/v2` for a branch named like a tag.
        "--format=%(refname:lstrip=2)%00%(committerdate:unix)",
    ];
    if !cnt.is_empty() {
        args.push(&cnt);
    }
    let out = git_out(cwd, &args).unwrap_or_default();
    out.lines()
        .filter_map(|l| {
            let l = l.trim();
            if l.is_empty() {
                return None;
            }
            let mut parts = l.splitn(2, '\u{0}');
            let name = parts.next()?.to_string();
            let date = parts
                .next()
                .and_then(|d| d.trim().parse::<i64>().ok())
                .unwrap_or(0);
            Some((name, date))
        })
        .collect()
}

fn load_all_branches(cwd: &str, local_limit: i64, remote_limit: i64) -> Vec<Branch> {
    let locals = for_each_ref_branches(cwd, "refs/heads", local_limit);
    let local_names: HashSet<String> = locals.iter().map(|(n, _)| n.clone()).collect();
    let mut out: Vec<Branch> = locals
        .iter()
        .map(|(n, d)| Branch {
            name: n.clone(),
            committer_date: *d,
            remote: String::new(),
        })
        .collect();

    let remotes = for_each_ref_branches(cwd, "refs/remotes", remote_limit);
    let mut by_name: HashMap<String, (String, i64)> = HashMap::new();
    for (full, date) in remotes {
        let Some((remote, name)) = full.split_once('/') else {
            continue;
        };
        if name.is_empty() || name == "HEAD" || local_names.contains(name) {
            continue;
        }
        match by_name.get(name) {
            Some((existing_remote, _)) if existing_remote == "origin" || remote != "origin" => {}
            _ => {
                by_name.insert(name.to_string(), (remote.to_string(), date));
            }
        }
    }
    for (name, (remote, date)) in by_name {
        out.push(Branch {
            name,
            committer_date: date,
            remote,
        });
    }
    out.sort_by(|a, b| b.committer_date.cmp(&a.committer_date));
    out
}

#[tauri::command(async)]
pub fn list_branches(cwd: String) -> Result<Vec<Branch>, String> {
    let mut all = load_all_branches(&cwd, 100, 200);
    all.truncate(100);
    Ok(all)
}

#[tauri::command(async)]
pub fn search_branches(cwd: String, query: String) -> Result<Vec<Branch>, String> {
    let q = query.trim();
    if q.is_empty() {
        return list_branches(cwd);
    }
    let ql = q.to_lowercase();
    let mut matched: Vec<Branch> = load_all_branches(&cwd, 0, 0)
        .into_iter()
        .filter(|b| b.name.to_lowercase().contains(&ql))
        .collect();
    matched.truncate(200);
    Ok(matched)
}

#[tauri::command(async)]
pub fn checkout_branch(cwd: String, branch: String, remote: String) -> Result<(), String> {
    if branch.is_empty() {
        return Err("branch name required".into());
    }
    let switched = if !remote.is_empty() && !branch_exists(&cwd, &format!("refs/heads/{branch}")) {
        let tracking = format!("{remote}/{branch}");
        git_out(&cwd, &["checkout", "-b", &branch, "--track", &tracking])
    } else {
        git_out(&cwd, &["checkout", &branch])
    };
    switched.map(|_| crate::gitmoved::announce(&cwd))
}

#[tauri::command(async)]
pub fn create_branch(
    cwd: String,
    name: String,
    from: Option<String>,
    issue: Option<u64>,
) -> Result<(), String> {
    let name = name.trim().to_string();
    start_branch(&cwd, &name, from)?;
    let Some(number) = issue else {
        return Ok(());
    };
    // The branch is there and checked out, so a link that fails is no failure of it.
    if let Err(e) = crate::issue_branch::link(std::path::Path::new(&cwd), &name, number) {
        eprintln!("branch {name}: couldn't link issue #{number}: {e}");
    }
    Ok(())
}

fn start_branch(cwd: &str, name: &str, from: Option<String>) -> Result<(), String> {
    if name.is_empty() {
        return Err("branch name required".into());
    }
    if branch_exists(cwd, &format!("refs/heads/{name}")) {
        return Err(format!("branch {name:?} already exists"));
    }
    if let Some(from) = from.as_deref().map(str::trim).filter(|f| !f.is_empty()) {
        if from.starts_with('-') {
            return Err(format!("invalid start point {from:?}"));
        }
        // --no-track: a branch started from origin/x must not adopt x as its
        // upstream, or its first push would go to someone else's branch.
        let start = resolve_branch_ref(cwd, from);
        return git_out(cwd, &["checkout", "--no-track", "-b", name, &start])
            .map(|_| crate::gitmoved::announce(cwd));
    }
    match git_out(cwd, &["branch", name]) {
        Ok(_) => checkout_branch(cwd.to_string(), name.to_string(), String::new()),
        Err(first) => match git_out(cwd, &["switch", "-c", name]) {
            Ok(_) => {
                crate::gitmoved::announce(cwd);
                Ok(())
            }
            Err(_) => Err(first),
        },
    }
}

#[tauri::command(async)]
pub fn delete_branch(cwd: String, name: String) -> Result<(), String> {
    let name = name.trim();
    if name.is_empty() {
        return Err("branch name required".into());
    }
    git_out(&cwd, &["branch", "-D", name]).map(|_| ())
}

/// Drop a stale remote-tracking ref (`refs/remotes/<remote>/<name>`) without
/// touching the remote itself. For clearing branches deleted upstream that a
/// plain fetch left behind; a later `fetch --prune` would remove the same ref.
#[tauri::command(async)]
pub fn delete_remote_tracking_ref(cwd: String, remote: String, name: String) -> Result<(), String> {
    let (remote, name) = (remote.trim(), name.trim());
    if remote.is_empty() || name.is_empty() {
        return Err("remote and branch name required".into());
    }
    git_out(&cwd, &["branch", "-dr", &format!("{remote}/{name}")]).map(|_| ())
}

#[tauri::command(async)]
pub fn rename_branch(cwd: String, old_name: String, new_name: String) -> Result<(), String> {
    let (old_name, new_name) = (old_name.trim(), new_name.trim());
    if old_name.is_empty() || new_name.is_empty() {
        return Err("branch names required".into());
    }
    if old_name == new_name {
        return Ok(());
    }
    if branch_exists(&cwd, &format!("refs/heads/{new_name}")) {
        return Err(format!("branch {new_name:?} already exists"));
    }
    git_out(&cwd, &["branch", "-m", old_name, new_name]).map(|_| crate::gitmoved::announce(&cwd))
}

fn compute_default_branch(cwd: &str) -> String {
    if let Ok(out) = git_out(cwd, &["symbolic-ref", "refs/remotes/origin/HEAD"]) {
        // Everything after the remote: a branch name can hold slashes itself.
        if let Some(name) = out.strip_prefix("refs/remotes/origin/") {
            if !name.is_empty() {
                return name.to_string();
            }
        }
    }
    if branch_exists(cwd, "refs/heads/main") {
        return "main".to_string();
    }
    if branch_exists(cwd, "refs/heads/master") {
        return "master".to_string();
    }
    "main".to_string()
}

const DEFAULT_BRANCH_TTL: Duration = Duration::from_secs(60);
static DEFAULT_BRANCH_CACHE: OnceLock<Mutex<HashMap<String, (Instant, String)>>> = OnceLock::new();

/// The repo's default branch, cached per `cwd` with a short TTL so the review
/// snapshot (and every other caller) doesn't spawn 1–3 `git` processes on each
/// poll. The TTL self-corrects if the remote HEAD or local main/master changes.
#[tauri::command(async)]
pub fn git_default_branch(cwd: String) -> String {
    let cache = DEFAULT_BRANCH_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(map) = cache.lock() {
        if let Some((at, val)) = map.get(&cwd) {
            if at.elapsed() < DEFAULT_BRANCH_TTL {
                return val.clone();
            }
        }
    }
    let val = compute_default_branch(&cwd);
    if let Ok(mut map) = cache.lock() {
        map.insert(cwd, (Instant::now(), val.clone()));
    }
    val
}

#[tauri::command(async)]
pub fn git_log_branch(cwd: String, base: String) -> Result<Vec<BranchCommit>, String> {
    let base = crate::git_branch_base::pull_base(&cwd, &base)?;
    let out = git_out(&cwd, &["log", COMMIT_LOG_FORMAT, &format!("{base}..HEAD")])?;
    Ok(parse_commits(&out))
}

#[tauri::command(async)]
pub fn git_commit_count(cwd: String, from: String, to: String) -> i64 {
    if from.is_empty() || to.is_empty() {
        return 0;
    }
    let range = format!("{}..{}", branch_rev(&cwd, &from), branch_rev(&cwd, &to));
    git_out(&cwd, &["rev-list", "--count", &range])
        .ok()
        .and_then(|s| s.trim().parse::<i64>().ok())
        .unwrap_or(0)
}

// ---- commit / push / merge / pull -------------------------------------------

#[tauri::command(async)]
pub fn git_commit(cwd: String, message: String, files: Vec<String>) -> Result<(), String> {
    commit_files(&cwd, &message, &files, false).map_err(crate::githook::Stopped::into_message)
}

/// Stage exactly `files` and commit them with `message`; `skip_hooks` passes
/// `--no-verify`. A hook that stops the commit is told apart from other errors.
pub(crate) fn commit_files(
    cwd: &str,
    message: &str,
    files: &[String],
    skip_hooks: bool,
) -> Result<(), crate::githook::Stopped> {
    commit_picked(cwd, message, files, &[], skip_hooks)
}

/// `commit_files`, with only some changes of the files in `parts`.
pub(crate) fn commit_picked(
    cwd: &str,
    message: &str,
    files: &[String],
    parts: &[crate::gitparts::PickedParts],
    skip_hooks: bool,
) -> Result<(), crate::githook::Stopped> {
    let message = message.trim();
    if message.is_empty() {
        return Err("commit message required".to_string().into());
    }
    if files.is_empty() && parts.is_empty() {
        return Err("no files selected".to_string().into());
    }
    crate::gitconflict::check_commit(cwd, files)?;
    let args = ["commit", "-m", message];
    crate::gitstage::commit_only(cwd, files, parts, &args, skip_hooks, || {
        // A mixed reset drops MERGE_HEAD, and the commit would then lose the merged
        // branch as a parent. Git refuses a partial commit mid-merge anyway.
        if !crate::gitresolve::merging(cwd) {
            // Without naming HEAD, which a first commit doesn't have yet.
            let _ = git_out(cwd, &["reset"]);
        }
        Ok(())
    })
}

#[tauri::command(async)]
pub fn git_push(cwd: String, flags: Vec<String>) -> Result<(), String> {
    push_out(&cwd, &flags).map_err(|e| crate::gitpush::explain_push(&e))
}

/// `git push -u origin HEAD` with git's own words on failure.
pub(crate) fn push_out(cwd: &str, flags: &[String]) -> Result<(), String> {
    let mut args: Vec<&str> = vec!["push"];
    args.extend(flags.iter().map(String::as_str));
    args.extend(["-u", "origin", "HEAD"]);
    git_out(cwd, &args).map(|_| crate::gitmoved::announce(cwd))
}

#[tauri::command(async)]
pub fn git_fetch_all(cwd: String, flags: Vec<String>) -> Result<(), String> {
    let mut args: Vec<String> = vec!["fetch".into()];
    args.extend(flags);
    let refs: Vec<&str> = args.iter().map(String::as_str).collect();
    git_out(&cwd, &refs).map(|_| ())
}

/// Background remote-ref cleanup for the branch picker: `git fetch --all
/// --prune`, forced non-interactive so an auth-required, unknown-host, or
/// unreachable remote fails fast instead of blocking on a credential/host
/// prompt (which would otherwise wedge the caller's in-flight guard).
#[tauri::command(async)]
pub fn git_prune_remotes(cwd: String) -> Result<(), String> {
    let fetch = crate::gitorigin::quiet_git_command(&cwd, &["fetch", "--all", "--prune"]);
    command_out(fetch, "git").map(|_| ())
}

#[tauri::command(async)]
pub fn git_merge(cwd: String, branch: String) -> Result<(), String> {
    let branch = branch.trim();
    if branch.is_empty() {
        return Err("branch name required".into());
    }
    let source = branch_rev(&cwd, branch);
    git_out(&cwd, &["merge", "--no-edit", &source]).map(|_| crate::gitmoved::announce(&cwd))
}

#[tauri::command(async)]
pub fn git_merge_conflicts(cwd: String) -> Vec<String> {
    crate::gitconflict::unmerged_files(&cwd)
}

#[tauri::command(async)]
pub fn git_abort_merge(cwd: String) -> Result<(), String> {
    crate::gitresolve_run::check_idle(&cwd)?;
    let open = match crate::git_halfway::of(&cwd) {
        Some(crate::git_halfway::Halfway::Rebase) => "rebase",
        _ => "merge",
    };
    git_out(&cwd, &[open, "--abort"]).map(|_| crate::gitmoved::announce(&cwd))
}

#[tauri::command(async)]
pub fn pull_branch(cwd: String, strategy: String, flags: Vec<String>) -> Result<(), String> {
    let mut args: Vec<String> = pull_args(&strategy).into_iter().map(String::from).collect();
    args.extend(flags);
    let refs: Vec<&str> = args.iter().map(String::as_str).collect();
    let pulled = pull_out(&cwd, &refs);
    if pulled.is_ok() {
        crate::gitmoved::announce(&cwd);
    }
    crate::gitconflict::explain_pull(&cwd, &strategy, pulled)
}

// ---- gh / PR ----------------------------------------------------------------

static GHCLI_PRESENT: OnceLock<bool> = OnceLock::new();

/// Whether the `gh` CLI is on PATH, cached for the process lifetime — it gates
/// the "Open PR" affordance and is polled on every review snapshot, but a CLI
/// install/removal mid-session is not worth re-probing on the hot path.
#[tauri::command(async)]
pub fn check_ghcli() -> bool {
    *GHCLI_PRESENT.get_or_init(|| crate::sys::which("gh"))
}

#[tauri::command(async)]
pub fn create_pull_request(
    cwd: String,
    title: String,
    body: String,
    base: String,
    draft: Option<bool>,
    close_issue: Option<bool>,
) -> Result<String, String> {
    if title.trim().is_empty() {
        return Err("title required".into());
    }
    let branch = git_out(&cwd, &["rev-parse", "--abbrev-ref", "HEAD"])
        .map_err(|e| format!("failed to get current branch: {e}"))?;
    let body = match crate::issue_branch::of_branch(&cwd, &branch) {
        Some(issue) if close_issue.unwrap_or(true) => {
            crate::issue_branch::with_closing(&body, issue)
        }
        _ => body,
    };
    git_out(&cwd, &["push", "-u", "origin", &branch]).map_err(|e| format!("push failed: {e}"))?;

    if let Some(repo) = crate::githost::gitlab(&cwd) {
        let draft = draft.unwrap_or(false);
        return crate::gitlab_mr::create(&cwd, &repo, &branch, &title, &body, &base, draft);
    }
    let mut args: Vec<&str> = vec!["pr", "create", "--title", &title, "--body", &body];
    if !base.is_empty() {
        args.push("--base");
        args.push(&base);
    }
    if draft.unwrap_or(false) {
        args.push("--draft");
    }
    tool_out(&cwd, "gh", &args, &[])
}

// ---- file watcher (port of watcher.go) --------------------------------------

pub(crate) const DEBOUNCE: Duration = Duration::from_millis(400);

// Beyond this many distinct files in one quiet window, drop the per-path list and
// tell consumers to refetch everything — tracking each path stops paying off.
const CHANGE_CAP: usize = 100;

// A burst that never goes quiet (a build, a dependency install) would otherwise
// re-arm DEBOUNCE forever and never emit at all — recv_timeout takes a fresh
// deadline every call. Close the window regardless once this much has elapsed.
const MAX_COALESCE: Duration = Duration::from_secs(2);

// One coalesced filesystem change: a specific working-tree file, or a `.git`
// metadata change (commit/checkout/…) where any file's HEAD-side blob may differ.
enum Change {
    File(String),
    Unknown,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct GitChangedPayload {
    path: String,
    // Repo-relative paths that changed this window, or null for "unknown /
    // everything" so consumers do a full refresh.
    files: Option<Vec<String>>,
}

// .git entries worth a refresh (commit/checkout/merge/rebase markers).
const GIT_FILE_ALLOW: &[&str] = &[
    "HEAD",
    "index",
    "packed-refs",
    "ORIG_HEAD",
    "MERGE_HEAD",
    "CHERRY_PICK_HEAD",
    "REBASE_HEAD",
    "REVERT_HEAD",
    "BISECT_HEAD",
];

/// Whether a filesystem event path is irrelevant to a git working-tree refresh
/// (inside .git except the tracked refs/markers, or an ignored build dir). Shared
/// with remote.rs's per-connection working-tree watcher.
pub(crate) fn should_ignore(root: &str, full: &str) -> bool {
    let Some(rel) = relative_to(root, full) else {
        return true;
    };
    let rel = rel.as_ref();
    if rel.is_empty() || rel == "." {
        return true;
    }
    if let Some(entry) = rel.strip_prefix(".git/") {
        return !git_entry_matters(entry);
    }
    rel == ".git"
        || rel
            .split('/')
            .any(|s| crate::config::IGNORED_WATCH_DIRS.contains(&s))
}

/// Whether a change to `entry`, a path inside a Git folder, is worth a refresh:
/// a marker, a local branch's commits, or a remote-tracking ref (a prune).
pub(crate) fn git_entry_matters(entry: &str) -> bool {
    GIT_FILE_ALLOW.contains(&entry)
        || entry.starts_with("refs/heads/")
        || entry.starts_with("refs/remotes/")
        || matches!(entry, "refs/heads" | "refs/remotes")
}

/// `full` below `root` as a '/'-separated relative path, or None outside it.
#[cfg(not(windows))]
pub(crate) fn relative_to<'a>(root: &str, full: &'a str) -> Option<Cow<'a, str>> {
    full.strip_prefix(root)
        .map(|r| Cow::Borrowed(r.trim_start_matches('/')))
}

#[cfg(windows)]
pub(crate) fn relative_to<'a>(root: &str, full: &'a str) -> Option<Cow<'a, str>> {
    let rel = std::path::Path::new(full).strip_prefix(root).ok()?;
    let parts: Vec<_> = rel
        .components()
        .map(|c| c.as_os_str().to_string_lossy())
        .collect();
    Some(Cow::Owned(parts.join("/")))
}

/// FSEvents reports canonical paths, so the root is canonicalized for
/// `relative_to` to match. Windows reports changes under the very path it was
/// asked to watch, and a canonical one there is a `\\?\` path that the
/// frontend, matching events by the project's root, would never recognise.
#[cfg(not(windows))]
pub(crate) fn watch_root(path: String) -> String {
    std::fs::canonicalize(&path)
        .map(|p| p.to_string_lossy().into_owned())
        .unwrap_or(path)
}

#[cfg(windows)]
pub(crate) fn watch_root(path: String) -> String {
    path
}

/// Coalesce a burst into one window: quiet for DEBOUNCE, or MAX_COALESCE elapsed,
/// whichever comes first. `None` means the channel closed. The bool is "unknown" —
/// refetch everything.
fn coalesce(
    rx: &std::sync::mpsc::Receiver<Change>,
    first: Change,
) -> Option<(HashSet<String>, bool)> {
    let deadline = Instant::now() + MAX_COALESCE;
    let mut files: HashSet<String> = HashSet::new();
    let mut unknown = matches!(first, Change::Unknown);
    if let Change::File(p) = first {
        files.insert(p);
    }
    while let Some(left) = deadline.checked_duration_since(Instant::now()) {
        match rx.recv_timeout(DEBOUNCE.min(left)) {
            Ok(Change::Unknown) => unknown = true,
            // Past the cap the per-path list is thrown away anyway, so stop
            // allocating paths into a set nobody will read.
            Ok(Change::File(_)) if unknown => {}
            Ok(Change::File(p)) => {
                files.insert(p);
                if files.len() > CHANGE_CAP {
                    unknown = true;
                    files.clear();
                }
            }
            Err(RecvTimeoutError::Timeout) => break,
            Err(RecvTimeoutError::Disconnected) => return None,
        }
    }
    Some((files, unknown))
}

/// One running watch: a notify watcher, or for an SSH project a poll thread.
/// Dropping it ends the watch.
pub(crate) struct ActiveWatch {
    stop: Arc<AtomicBool>,
    // None for a remote project: a poll thread (gated by `stop`) stands in for the
    // notify watcher, which can't observe a filesystem on the SSH host.
    _watcher: Option<notify::RecommendedWatcher>,
}

#[cfg(test)]
impl ActiveWatch {
    pub(crate) fn idle() -> Self {
        ActiveWatch {
            stop: Arc::new(AtomicBool::new(false)),
            _watcher: None,
        }
    }
}

impl Drop for ActiveWatch {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
    }
}

/// Watch `path`, emitting `git-changed` for it under that very path: the page
/// knows the project by it, even when it is a link to a folder elsewhere.
pub(crate) fn spawn_watch(app: AppHandle, path: &str) -> Result<ActiveWatch, String> {
    use notify::{RecursiveMode, Watcher};

    let path = path.to_string();
    if let Some(ssh) = crate::sshexec::remote_project_for_path(&path) {
        let stop = Arc::new(AtomicBool::new(false));
        spawn_remote_poll(app, ssh, path, stop.clone());
        return Ok(ActiveWatch {
            stop,
            _watcher: None,
        });
    }

    let stop = Arc::new(AtomicBool::new(false));
    let (tx, rx) = std::sync::mpsc::channel::<Change>();
    let root = watch_root(path.clone());
    let watched = root.clone();
    let outside = crate::gitoutside::OutsideGit::of(&root);
    let git = outside.clone();

    let mut watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
        if let Ok(ev) = res {
            if crate::watchfilter::is_read_only(&ev) {
                return;
            }
            for p in &ev.paths {
                let full = p.to_string_lossy();
                if git.as_ref().is_some_and(|g| g.moved(&full)) {
                    let _ = tx.send(Change::Unknown);
                    continue;
                }
                if should_ignore(&root, &full) {
                    continue;
                }
                let rel = relative_to(&root, &full).unwrap_or_default();
                if rel.is_empty() {
                    continue;
                }
                // An allow-listed .git entry (HEAD/index/refs/…) means a commit or
                // checkout: any file's HEAD-side blob may have moved, so refetch all.
                let change = if rel.split('/').next() == Some(".git") {
                    Change::Unknown
                } else {
                    Change::File(rel.to_string())
                };
                let _ = tx.send(change);
            }
        }
    })
    .map_err(|e| e.to_string())?;
    watcher
        .watch(std::path::Path::new(&watched), RecursiveMode::Recursive)
        .map_err(|e| e.to_string())?;
    if let Some(git) = outside {
        git.watch(&mut watcher);
    }

    let emit_path = path.clone();
    let emit_stop = stop.clone();
    std::thread::spawn(move || loop {
        let first = match rx.recv() {
            Ok(c) => c,
            Err(_) => return, // watcher dropped
        };
        if emit_stop.load(Ordering::SeqCst) {
            return;
        }
        let Some((files, unknown)) = coalesce(&rx, first) else {
            return;
        };
        if emit_stop.load(Ordering::SeqCst) {
            return;
        }
        let payload = GitChangedPayload {
            path: emit_path.clone(),
            files: if unknown {
                None
            } else {
                Some(files.into_iter().collect())
            },
        };
        let _ = app.emit("git-changed", &payload);
    });

    Ok(ActiveWatch {
        stop,
        _watcher: Some(watcher),
    })
}

// Poll interval for the remote git watcher; total sleep is checked against the
// stop flag in short slices so stop/replace stays responsive.
const REMOTE_POLL: Duration = Duration::from_secs(5);

/// A remote repo's HEAD + working-tree state, as an opaque snapshot string. None
/// when the host is unreachable (skip the tick rather than emit a false change).
fn remote_git_snapshot(ssh: &crate::config::SshSettings, dir: &str) -> Option<String> {
    let status = crate::sshexec::remote_command(ssh, dir, "git", STATUS_PORCELAIN, &[])
        .output()
        .ok()
        .filter(|o| o.status.success())?;
    let head = crate::sshexec::remote_command(ssh, dir, "git", &["rev-parse", "HEAD"], &[])
        .output()
        .ok()
        .filter(|o| o.status.success())
        .map(|o| o.stdout)
        .unwrap_or_default();
    let mut snap = head;
    snap.push(0);
    snap.extend_from_slice(&status.stdout);
    Some(String::from_utf8_lossy(&snap).into_owned())
}

/// Stand-in for the notify watcher on a remote project: poll the SSH host every
/// REMOTE_POLL and emit the same `git-changed` (files: None => "refetch all")
/// whenever the snapshot moves. The first successful snapshot only seeds the
/// baseline, so watching doesn't fire a spurious change on start.
fn spawn_remote_poll(
    app: AppHandle,
    ssh: crate::config::SshSettings,
    path: String,
    stop: Arc<AtomicBool>,
) {
    std::thread::spawn(move || {
        let mut prev: Option<String> = None;
        loop {
            if stop.load(Ordering::SeqCst) {
                return;
            }
            if let Some(snap) = remote_git_snapshot(&ssh, &path) {
                match &prev {
                    Some(p) if *p == snap => {}
                    Some(_) => {
                        let _ = app.emit(
                            "git-changed",
                            &GitChangedPayload {
                                path: path.clone(),
                                files: None,
                            },
                        );
                        prev = Some(snap);
                    }
                    None => prev = Some(snap),
                }
            }
            let mut waited = Duration::ZERO;
            while waited < REMOTE_POLL {
                if stop.load(Ordering::SeqCst) {
                    return;
                }
                std::thread::sleep(Duration::from_millis(200));
                waited += Duration::from_millis(200);
            }
        }
    });
}

#[cfg(test)]
#[path = "git_branch_names_tests.rs"]
mod branch_names_tests;

#[cfg(test)]
mod tests {
    use super::{
        cat_file_size, cat_file_spec_ok, coalesce, create_branch, fill_has_remote, git_file_diff,
        git_file_diffs, git_out, git_show_prefix, parse_status_and_files, relative_to,
        should_ignore, split_diff_by_file, Change, FileDiffRequest, GitStatus, CHANGE_CAP,
        MAX_COALESCE,
    };
    use std::time::Instant;

    #[test]
    fn a_flood_that_never_goes_quiet_still_closes_its_window() {
        let (tx, rx) = std::sync::mpsc::channel::<Change>();
        std::thread::spawn(move || {
            for i in 0.. {
                if tx.send(Change::File(format!("src/f{i}.rs"))).is_err() {
                    return;
                }
                std::thread::sleep(std::time::Duration::from_millis(1));
            }
        });
        let start = Instant::now();
        let (files, unknown) = coalesce(&rx, Change::File("src/a.rs".into())).unwrap();
        // It must return at all — the old loop re-armed a fresh DEBOUNCE on every
        // message and never emitted.
        assert!(start.elapsed() < MAX_COALESCE * 2);
        assert!(unknown);
        assert!(files.is_empty());
    }

    #[test]
    fn past_the_cap_the_path_list_is_dropped_not_grown() {
        let (tx, rx) = std::sync::mpsc::channel::<Change>();
        for i in 0..(CHANGE_CAP * 10) {
            tx.send(Change::File(format!("src/f{i}.rs"))).unwrap();
        }
        // tx stays alive: a disconnect is a teardown, which coalesce reports as
        // None rather than as a window worth emitting.
        let (files, unknown) = coalesce(&rx, Change::File("src/a.rs".into())).unwrap();
        assert!(unknown);
        assert!(files.is_empty(), "capped windows must not retain paths");
    }

    #[test]
    fn a_small_burst_still_reports_exactly_what_moved() {
        let (tx, rx) = std::sync::mpsc::channel::<Change>();
        tx.send(Change::File("src/b.rs".into())).unwrap();
        let (files, unknown) = coalesce(&rx, Change::File("src/a.rs".into())).unwrap();
        assert!(!unknown);
        assert_eq!(files.len(), 2);
    }

    #[test]
    fn watcher_paths_are_judged_relative_to_the_root() {
        let roots: &[&str] = if cfg!(windows) {
            &[r"C:\w\repo", r"\\?\C:\w\repo"]
        } else {
            &["/w/repo"]
        };
        for &root in roots {
            let sep = if cfg!(windows) { r"\" } else { "/" };
            let at = |rel: &str| format!("{root}{sep}{}", rel.replace('/', sep));
            assert_eq!(
                relative_to(root, &at("src/notes.txt")).unwrap(),
                "src/notes.txt"
            );
            assert!(relative_to(root, "/elsewhere/x").is_none());
            assert!(!should_ignore(root, &at("src/notes.txt")));
            assert!(!should_ignore(root, &at(".git/HEAD")));
            assert!(!should_ignore(root, &at(".git/refs/heads/main")));
            assert!(should_ignore(root, &at(".git/objects/ab/cd")));
            assert!(should_ignore(root, &at("node_modules/dep/index.js")));
            assert!(should_ignore(root, root));
        }
    }

    #[test]
    fn split_diff_by_file_keys_by_current_path() {
        // A normal path, a git-quoted unicode path (café.txt octal-escaped), and
        // a rename whose b/ side is the new path the phone keys by.
        let diff = concat!(
            "diff --git a/normal.txt b/normal.txt\n",
            "index abc..def 100644\n",
            "--- a/normal.txt\n",
            "+++ b/normal.txt\n",
            "@@ -1 +1 @@\n",
            "-old\n",
            "+new\n",
            "diff --git \"a/caf\\303\\251.txt\" \"b/caf\\303\\251.txt\"\n",
            "index 111..222 100644\n",
            "--- \"a/caf\\303\\251.txt\"\n",
            "+++ \"b/caf\\303\\251.txt\"\n",
            "@@ -1 +1 @@\n",
            "-a\n",
            "+b\n",
            "diff --git a/old_name.txt b/new_name.txt\n",
            "similarity index 90%\n",
            "rename from old_name.txt\n",
            "rename to new_name.txt\n",
        );
        let parts = split_diff_by_file(diff);
        let paths: Vec<&str> = parts.iter().map(|(p, _)| p.as_str()).collect();
        assert_eq!(paths, vec!["normal.txt", "café.txt", "new_name.txt"]);
        // Each chunk starts at its own header and carries its body.
        assert!(parts[0].1.starts_with("diff --git a/normal.txt"));
        assert!(parts[0].1.contains("+new\n"));
        assert!(parts[2].1.contains("rename to new_name.txt\n"));
    }

    #[test]
    fn split_diff_by_file_unquoted_space_falls_back() {
        // git does not quote a plain space, so this header is ambiguous — it must
        // yield an empty key so the caller re-diffs the file individually.
        let diff = "diff --git a/with space.txt b/with space.txt\n@@ -1 +1 @@\n-x\n+y\n";
        let parts = split_diff_by_file(diff);
        assert_eq!(parts.len(), 1);
        assert_eq!(parts[0].0, "");
    }

    #[test]
    fn show_prefix_places_a_folder_inside_its_repo() {
        let dir = tempfile::tempdir().unwrap();
        let top = dir.path().to_str().unwrap().to_string();
        assert!(std::process::Command::new("git")
            .args(["init", "-q"])
            .current_dir(&top)
            .status()
            .unwrap()
            .success());
        let sub = dir.path().join("apps/web");
        std::fs::create_dir_all(&sub).unwrap();

        assert_eq!(git_show_prefix(top).unwrap(), "");
        assert_eq!(
            git_show_prefix(sub.to_str().unwrap().into()).unwrap(),
            "apps/web/"
        );
        let outside = tempfile::tempdir().unwrap();
        assert!(git_show_prefix(outside.path().to_str().unwrap().into()).is_err());
    }

    #[test]
    fn has_remote_follows_the_upstream_or_the_configured_remotes() {
        let dir = tempfile::tempdir().unwrap();
        let cwd = dir.path().to_str().unwrap();
        let git = |args: &[&str]| {
            assert!(std::process::Command::new("git")
                .args(args)
                .current_dir(cwd)
                .output()
                .unwrap()
                .status
                .success());
        };
        git(&["init", "-q"]);

        let mut st = GitStatus {
            is_git_repo: true,
            ..Default::default()
        };
        fill_has_remote(&mut st, cwd);
        assert!(!st.has_remote);

        git(&["remote", "add", "origin", "https://example.invalid/o/r.git"]);
        fill_has_remote(&mut st, cwd);
        assert!(st.has_remote);

        let mut tracking = GitStatus {
            is_git_repo: true,
            has_upstream: true,
            ..Default::default()
        };
        fill_has_remote(&mut tracking, "/nonexistent");
        assert!(tracking.has_remote);
    }

    #[test]
    fn create_branch_starts_from_the_branch_it_is_given() {
        let dir = tempfile::tempdir().unwrap();
        let cwd = dir.path().to_str().unwrap();
        let git = |args: &[&str]| {
            let out = std::process::Command::new("git")
                .args(["-c", "user.name=t", "-c", "user.email=t@t"])
                .args(args)
                .current_dir(cwd)
                .output()
                .unwrap();
            assert!(out.status.success(), "git {args:?}");
            String::from_utf8_lossy(&out.stdout).trim().to_string()
        };
        git(&["init", "-q", "-b", "main"]);
        git(&["commit", "-q", "--allow-empty", "-m", "first"]);
        git(&["checkout", "-q", "-b", "other"]);
        git(&["commit", "-q", "--allow-empty", "-m", "second"]);
        let other = git(&["rev-parse", "HEAD"]);
        git(&["checkout", "-q", "main"]);

        create_branch(cwd.into(), "feat".into(), Some("other".into()), None).unwrap();
        assert_eq!(git(&["rev-parse", "--abbrev-ref", "HEAD"]), "feat");
        assert_eq!(git(&["rev-parse", "HEAD"]), other);

        create_branch(cwd.into(), "fix".into(), None, Some(431)).unwrap();
        assert_eq!(crate::issue_branch::branch_issue(cwd.into()), Some(431));
        assert_eq!(git(&["rev-parse", "--abbrev-ref", "HEAD"]), "fix");
        assert!(create_branch(cwd.into(), "fix".into(), None, None).is_err());
        assert!(create_branch(cwd.into(), "x".into(), Some("--orphan".into()), None).is_err());
    }

    #[test]
    fn parse_status_and_files_reads_header_and_files() {
        let raw = "## main...origin/main [ahead 2, behind 1]\0 M mod.txt\0A  add.txt\0R  new name.txt\0old.txt\0?? untracked.txt\0UU both.txt\0";
        let (st, files) = parse_status_and_files(raw, ".");
        assert!(st.is_git_repo);
        assert_eq!(st.branch, "main");
        assert!(st.has_upstream);
        assert_eq!(st.ahead, 2);
        assert_eq!(st.behind, 1);
        // staged (add + rename + both) = 3 > unstaged (mod + both) = 2, plus 1 untracked.
        assert_eq!(st.uncommitted, 4);

        let rows: Vec<(&str, &str, bool)> = files
            .iter()
            .map(|f| (f.path.as_str(), f.status.as_str(), f.staged))
            .collect();
        assert_eq!(
            rows,
            vec![
                ("mod.txt", "modified", false),
                ("add.txt", "added", true),
                ("new name.txt", "renamed", true),
                ("untracked.txt", "untracked", false),
                ("both.txt", "conflicted", false),
            ]
        );
    }

    #[test]
    fn cat_file_size_parses_hit_and_miss() {
        assert_eq!(cat_file_size("3f1a9c blob 42\n"), Some(42));
        assert_eq!(cat_file_size("3f1a9c blob 0\n"), Some(0));
        assert_eq!(cat_file_size("HEAD:missing.txt missing\n"), None);
        assert_eq!(cat_file_size("HEAD:foo bar.txt missing"), None);
        assert_eq!(cat_file_size(""), None);
    }

    #[test]
    fn cat_file_spec_ok_rejects_embedded_newlines() {
        assert!(cat_file_spec_ok("HEAD:src/main.rs"));
        assert!(cat_file_spec_ok("HEAD:file with spaces.txt"));
        assert!(!cat_file_spec_ok("HEAD:weird\nname.txt"));
        assert!(!cat_file_spec_ok("HEAD:weird\rname.txt"));
    }

    #[test]
    fn a_staged_rename_diffs_against_its_old_path() {
        let dir = tempfile::tempdir().unwrap();
        let cwd = dir.path().to_str().unwrap();
        let git = |args: &[&str]| {
            git_out(cwd, &[&["-c", "user.name=t", "-c", "user.email=t@t"], args].concat()).unwrap()
        };
        git(&["init", "-q", "-b", "main"]);
        std::fs::write(dir.path().join("old.sh"), "echo hi\n").unwrap();
        std::fs::write(dir.path().join("other.txt"), "x\n").unwrap();
        git(&["add", "-A"]);
        git(&["commit", "-q", "-m", "first"]);
        git(&["mv", "old.sh", "new name.sh"]);
        std::fs::write(dir.path().join("other.txt"), "y\n").unwrap();

        let one =
            git_file_diff(cwd.into(), "new name.sh".into(), Some("renamed".into())).unwrap();
        assert_eq!(one.original, "echo hi\n");
        let req = FileDiffRequest {
            path: "new name.sh".into(),
            status: Some("renamed".into()),
            old_path: None,
        };
        let batch =
            git_file_diffs(cwd.into(), vec![req], "working".into(), String::new(), None);
        assert_eq!(batch.unwrap()["new name.sh"].original, "echo hi\n");
    }

    #[test]
    fn a_git_that_stops_answering_is_no_empty_diff() {
        let dir = tempfile::tempdir().unwrap();
        let cwd = dir.path().to_str().unwrap();
        let req = || FileDiffRequest {
            path: "a.txt".into(),
            status: Some("untracked".into()),
            old_path: None,
        };
        std::fs::write(dir.path().join("a.txt"), "hi\n").unwrap();
        let read = || git_file_diffs(cwd.into(), vec![req()], "working".into(), String::new(), None);
        assert!(read().err().unwrap().contains("not a git repository"));
        let phone = super::git_diffs(cwd, &["a.txt".into()]);
        assert!(phone[0].error.as_deref().unwrap().contains("not a git repository"));
        git_out(cwd, &["init", "-q"]).unwrap();
        let diffs = read().unwrap();
        assert_eq!(
            (diffs["a.txt"].original.as_str(), diffs["a.txt"].modified.as_str()),
            ("", "hi\n")
        );
    }
}
