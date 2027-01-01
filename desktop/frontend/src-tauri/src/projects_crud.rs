// Project CRUD — port of desktop/projects.go create/remove, clone.go, and
// duplicate.go. git and (on macOS/Linux) cp run as subprocesses; Windows has no
// cp, so its copies are native (treecopy.rs). uuid (existing) provides entropy,
// serde_norway writes configs.
use crate::adopt::{self, AdoptedProject};
use crate::config;
use crate::copy_git;
use crate::copy_prune::{copied_whole, Prune};
use crate::copy_pull::{self, Pull};
use crate::copy_scripts::{self, Cleanup};
use crate::copy_setup::Setup;
use crate::copy_steps;
use crate::copy_worktrees;
use crate::copyports_app::with_free_slot;
use crate::issue_branch::{self, IssueStart};
use crate::rt::AppHandle;
use crate::sys::TRASH;
use crate::worktree_start;
use serde::Deserialize;
use serde_norway::{Mapping, Value as Yaml};
use std::path::{Path, PathBuf};
use tauri::{Emitter, Manager, State};

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SshConfig {
    #[serde(default)]
    pub host: String,
    #[serde(default)]
    pub user: String,
    #[serde(default)]
    pub port: i64,
    #[serde(default)]
    pub key: String,
    #[serde(default)]
    pub dir: String,
}

fn yset(m: &mut Mapping, k: &str, v: impl Into<Yaml>) {
    m.insert(Yaml::from(k), v.into());
}

fn write_project_yaml(name: &str, build: impl FnOnce(&mut Mapping)) -> Result<(), String> {
    config::ensure_dirs()?;
    let mut m = Mapping::new();
    build(&mut m);
    let out = serde_norway::to_string(&Yaml::Mapping(m)).map_err(|e| e.to_string())?;
    config::write_config_file(&config::project_path(name), &out)
}

fn dev_services() -> Yaml {
    let mut svcs = Mapping::new();
    let mut dev = Mapping::new();
    yset(&mut dev, "cmd", "echo 'configure me'");
    svcs.insert(Yaml::from("dev"), Yaml::Mapping(dev));
    Yaml::Mapping(svcs)
}

/// The services to write for an adopted folder, and the names to report. None
/// when its repo `.lpm.yml` declares services: the project runs those, and a
/// placeholder in the project file would run beside them. Otherwise the
/// folder's manifests, else the placeholder.
fn services_for(root: &Path) -> (Option<Yaml>, Vec<String>) {
    let repo = config::repo_service_names(&root.to_string_lossy());
    if !repo.is_empty() {
        return (None, repo);
    }
    let found = crate::detect::detect_services(root);
    if found.is_empty() {
        return (Some(dev_services()), vec![]);
    }
    let svcs = detected_services_yaml(&found);
    let names = found.into_iter().map(|s| s.name).collect();
    (Some(svcs), names)
}

/// What adding a folder writes: its name, its root, and the services found
/// in it.
pub(crate) fn adopted_project(m: &mut Mapping, name: &str, root: &str, services: Option<Yaml>) {
    yset(m, "name", name);
    yset(m, "root", config::collapse_home(root).as_str());
    if let Some(services) = services {
        m.insert(Yaml::from("services"), services);
    }
}

pub(crate) fn detected_services_yaml(found: &[crate::detect::DetectedService]) -> Yaml {
    let mut svcs = Mapping::new();
    for service in found {
        let mut m = Mapping::new();
        yset(&mut m, "cmd", service.cmd.as_str());
        if !service.cwd.is_empty() {
            yset(&mut m, "cwd", service.cwd.as_str());
        }
        if let Some(port) = service.port {
            yset(&mut m, "port", i64::from(port));
        }
        svcs.insert(Yaml::from(service.name.as_str()), Yaml::Mapping(m));
    }
    Yaml::Mapping(svcs)
}

// ---- create -----------------------------------------------------------------

/// Adopt `root` as a project. `name` is the folder's name and only a wish: a
/// project of that name may already exist under a label that hides it, so the
/// folder takes the next free name instead of failing; a folder that is already
/// a project simply answers with that project. The services come from the
/// folder's own manifests, with the placeholder for a folder that has none.
#[tauri::command(async)]
pub fn create_project(
    app: AppHandle,
    name: String,
    root: String,
) -> Result<AdoptedProject, String> {
    crate::dailyping::step(crate::dailyping::Step::Adding);
    config::validate_name(&name)?;
    let abs_root = config::expand_home(&root);
    if let Some(existing) = adopt::project_at_root(&abs_root) {
        return Ok(AdoptedProject {
            name: existing,
            existing: true,
            services: vec![],
        });
    }
    let name = adopt::available_name(&name, config::project_exists);
    std::fs::create_dir_all(&abs_root).map_err(|e| e.to_string())?;
    let (services, detected) = services_for(Path::new(&abs_root));
    write_project_yaml(&name, |m| adopted_project(m, &name, &root, services))?;
    crate::dailyping::step(crate::dailyping::Step::Project);
    let _ = app.emit("projects-changed", ());
    Ok(AdoptedProject {
        name,
        existing: false,
        services: detected,
    })
}

/// Register a folder synced from another Mac. No placeholder service: whatever it
/// should run belongs to the project on the Mac it came from, and inventing a
/// `dev` stub here would only look like configuration the user wrote.
///
/// A `twin` is a local project of the same name. Naming it as the parent is how
/// lpm already expresses "a copy of that project", so the synced folder inherits
/// its services, profiles and actions instead of arriving unrunnable.
pub(crate) fn register_synced_project(
    name: &str,
    root: &str,
    twin: Option<&str>,
) -> Result<(), String> {
    config::validate_name(name)?;
    if config::project_exists(name) {
        return Err(format!("project {name:?} already exists"));
    }
    let Some(parent) = twin else {
        return write_project_yaml(name, |m| {
            yset(m, "name", name);
            yset(m, "root", config::collapse_home(root).as_str());
        });
    };
    with_free_slot(parent, |slot| {
        write_project_yaml(name, |m| {
            yset(m, "name", name);
            yset(m, "root", config::collapse_home(root).as_str());
            yset(m, "parent_name", parent);
            yset(m, "copySlot", slot);
        })
    })
}

/// APFS copy-on-write clone of one file or directory (a full copy off APFS).
/// `roots` are the whole source and destination projects, so on Windows a
/// junction anywhere in the entry that points into the source project leads to
/// the same place in the destination.
pub(crate) fn clone_entry(from: &Path, to: &Path, roots: (&Path, &Path)) -> Result<(), String> {
    copy_entry(from, to, roots)
}

/// Drop a synced project's config again after a failed setup.
pub(crate) fn forget_project_config(name: &str) -> Result<(), String> {
    match std::fs::remove_file(config::project_path(name)) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(e.to_string()),
    }
}

#[tauri::command(async)]
pub fn create_ssh_project(app: AppHandle, name: String, ssh: SshConfig) -> Result<(), String> {
    crate::dailyping::step(crate::dailyping::Step::Adding);
    config::validate_name(&name)?;
    if config::project_exists(&name) {
        return Err(format!("project {name:?} already exists"));
    }
    if ssh.host.trim().is_empty() {
        return Err("ssh host is required".into());
    }
    if ssh.user.trim().is_empty() {
        return Err("ssh user is required".into());
    }
    if ssh.port < 0 || ssh.port > 65535 {
        return Err(format!("invalid ssh port: {}", ssh.port));
    }
    write_project_yaml(&name, |m| {
        yset(m, "name", name.as_str());
        let mut s = Mapping::new();
        yset(&mut s, "host", ssh.host.as_str());
        yset(&mut s, "user", ssh.user.as_str());
        if ssh.port != 0 {
            yset(&mut s, "port", ssh.port);
        }
        if !ssh.key.trim().is_empty() {
            yset(&mut s, "key", config::collapse_home(&ssh.key).as_str());
        }
        if !ssh.dir.trim().is_empty() {
            yset(&mut s, "dir", ssh.dir.as_str()); // remote path: verbatim
        }
        m.insert(Yaml::from("ssh"), Yaml::Mapping(s));
        let mut svcs = Mapping::new();
        let mut shell = Mapping::new();
        yset(&mut shell, "cmd", "exec \"$SHELL\" -l");
        svcs.insert(Yaml::from("shell"), Yaml::Mapping(shell));
        m.insert(Yaml::from("services"), Yaml::Mapping(svcs));
    })?;
    crate::dailyping::step(crate::dailyping::Step::Project);
    let _ = app.emit("projects-changed", ());
    Ok(())
}

// ---- clone ------------------------------------------------------------------

/// Fast, synchronous validation shared by the local and remote clone flows.
/// Returns the normalized branch (empty = default) and the resolved destination
/// folder. Never touches the network, so it's safe to run inline before handing
/// a slow clone off to a background thread.
fn validate_clone_request(
    name: &str,
    url: &str,
    branch: &str,
    dest_parent: &str,
) -> Result<(String, PathBuf), String> {
    config::validate_name(name)?;
    if config::project_exists(name) {
        return Err(format!("project {name:?} already exists"));
    }
    validate_clone_url(url)?;
    let branch = branch.trim().to_string();
    if !branch.is_empty() {
        validate_branch_name(&branch)?;
    }

    let parent = Path::new(dest_parent);
    let meta = std::fs::metadata(parent)
        .map_err(|_| format!("destination parent does not exist: {dest_parent}"))?;
    if !meta.is_dir() {
        return Err(format!(
            "destination parent is not a directory: {dest_parent}"
        ));
    }
    check_writable(parent)?;

    let dest = parent.join(name);
    if dest.exists() {
        return Err(format!(
            "destination folder: {} already exists",
            dest.display()
        ));
    }
    Ok((branch, dest))
}

/// Run the (network-blocking) clone into `dest`; on success write the project
/// config and emit `projects-changed`, otherwise delete the partial clone.
/// `branch` empty means the repository's default branch. `clone_id` names the
/// clone for its progress events and for `cancel_clone`. Answers with the
/// services detected in the fresh checkout.
fn run_clone(
    app: &AppHandle,
    name: &str,
    url: &str,
    branch: &str,
    dest: &Path,
    clone_id: Option<&str>,
) -> Result<Vec<String>, String> {
    let mut argv: Vec<String> = vec!["clone".into(), "--progress".into()];
    if !branch.is_empty() {
        argv.push("--branch".into());
        argv.push(branch.to_string());
        argv.push("--single-branch".into());
    }
    argv.push("--".into());
    argv.push(url.to_string());
    argv.push(dest.to_string_lossy().into_owned());

    // Creating the folder here proves this clone made it, so a failed or
    // cancelled clone may delete it whole.
    std::fs::create_dir(dest).map_err(|e| match e.kind() {
        std::io::ErrorKind::AlreadyExists => {
            format!("destination folder: {} already exists", dest.display())
        }
        _ => format!("could not create {}: {e}", dest.display()),
    })?;
    if let Err(failure) = crate::clonerun::clone_for_app(app, clone_id, &argv) {
        crate::clonerun::remove_partial(dest);
        return Err(failure.message());
    }

    let (services, detected) = services_for(dest);
    let write = write_project_yaml(name, |m| {
        yset(m, "name", name);
        yset(
            m,
            "root",
            config::collapse_home(&dest.to_string_lossy()).as_str(),
        );
        if let Some(services) = services {
            m.insert(Yaml::from("services"), services);
        }
    });
    if let Err(e) = write {
        crate::clonerun::remove_partial(dest);
        return Err(e);
    }
    crate::dailyping::step(crate::dailyping::Step::Project);
    let _ = app.emit("projects-changed", ());
    Ok(detected)
}

#[tauri::command(async)]
pub fn create_project_from_clone(
    app: AppHandle,
    name: String,
    url: String,
    branch: String,
    dest_parent: String,
    clone_id: Option<String>,
) -> Result<Vec<String>, String> {
    crate::dailyping::step(crate::dailyping::Step::Adding);
    let (branch, dest) = validate_clone_request(&name, &url, &branch, &dest_parent)?;
    run_clone(&app, &name, &url, &branch, &dest, clone_id.as_deref())
}

/// Outcome of a `start_clone_project` clone, delivered via the `clone-done`
/// event once the background thread finishes.
#[derive(serde::Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct CloneDone {
    name: String,
    ok: bool,
    error: Option<String>,
}

/// Async-shaped clone for the peer proxy: validate synchronously (so a bad
/// request fails the caller immediately, well within the dispatch timeout), then
/// run the network-blocking clone on a background thread and report the outcome
/// via a `clone-done` event. Used when adding a project on a remote Mac, where a
/// large clone can outlast the peer dispatch deadline.
#[tauri::command(async)]
pub fn start_clone_project(
    app: AppHandle,
    name: String,
    url: String,
    branch: String,
    dest_parent: String,
    clone_id: Option<String>,
) -> Result<(), String> {
    crate::dailyping::step(crate::dailyping::Step::Adding);
    let (branch, dest) = validate_clone_request(&name, &url, &branch, &dest_parent)?;
    std::thread::spawn(move || {
        let result = run_clone(&app, &name, &url, &branch, &dest, clone_id.as_deref());
        let _ = app.emit(
            "clone-done",
            CloneDone {
                name,
                ok: result.is_ok(),
                error: result.err(),
            },
        );
    });
    Ok(())
}

// ---- duplicate --------------------------------------------------------------

struct SrcInfo {
    root: String,
    parent: Option<String>,
    worktree: bool,
}

fn load_root_and_parent(name: &str) -> Result<SrcInfo, String> {
    let (root, is_remote) = config::project_root(name)?;
    if is_remote {
        return Err("cannot duplicate an SSH project (no local root)".into());
    }
    Ok(SrcInfo {
        root,
        parent: config::peek_parent(name),
        worktree: config::peek_worktree(name),
    })
}

const ALPHABET: &[u8] = b"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

fn random_id6() -> String {
    let bytes = uuid::Uuid::new_v4().into_bytes();
    (0..6)
        .map(|i| ALPHABET[bytes[i] as usize % ALPHABET.len()] as char)
        .collect()
}

fn is_duplicate_id(id: &str) -> bool {
    id.len() == 6 && id.bytes().all(|b| ALPHABET.contains(&b))
}

/// Reserve `<original>-<id>`, preferring the id the UI already showed the user
/// so the folder matches the default label; a malformed or taken id falls back
/// to a random one.
fn next_available_duplicate(
    original: &str,
    parent_dir: &Path,
    preferred_id: Option<&str>,
) -> Result<(String, PathBuf), String> {
    let preferred = preferred_id
        .filter(|id| is_duplicate_id(id))
        .map(str::to_string);
    for id in preferred.into_iter().chain((0..10).map(|_| random_id6())) {
        let candidate = format!("{original}-{id}");
        let root = parent_dir.join(&candidate);
        if !config::project_exists(&candidate) && !root.exists() {
            return Ok((candidate, root));
        }
    }
    Err("could not generate a unique duplicate name".into())
}

fn subtree_has_prunable(dir: &Path, prune: &Prune) -> bool {
    let Ok(rd) = std::fs::read_dir(dir) else {
        return false;
    };
    let mut subdirs = Vec::new();
    for entry in rd.flatten() {
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if prune.skips(&entry.path(), kind) {
            return true;
        }
        if kind.is_dir() && !copied_whole(&entry.file_name()) {
            subdirs.push(entry.path());
        }
    }
    subdirs.iter().any(|d| subtree_has_prunable(d, prune))
}

/// Recursive copy args, preferring a copy-on-write clone where the platform and
/// filesystem offer one. macOS BSD cp spells that `-c` (APFS clonefile); GNU
/// coreutils spells it `--reflink=auto` (btrfs/XFS, silently a full copy on
/// ext4). BusyBox cp — common on container images — has neither and rejects
/// unknown long options outright, so probe once and fall back to a plain copy.
#[cfg(target_os = "macos")]
fn clone_args() -> &'static [&'static str] {
    &["-c", "-R"]
}

#[cfg(all(unix, not(target_os = "macos")))]
fn clone_args() -> &'static [&'static str] {
    static REFLINK: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
    let supported = *REFLINK.get_or_init(|| {
        crate::osproc::command("/bin/cp")
            .arg("--help")
            .output()
            .map(|o| {
                String::from_utf8_lossy(&o.stdout).contains("reflink")
                    || String::from_utf8_lossy(&o.stderr).contains("reflink")
            })
            .unwrap_or(false)
    });
    if supported {
        &["--reflink=auto", "-R"]
    } else {
        &["-R"]
    }
}

#[cfg(unix)]
pub(crate) fn cp_c_r(from: &Path, to: &Path) -> Result<(), String> {
    let out = crate::osproc::command("/bin/cp")
        .args(clone_args())
        .arg(from)
        .arg(to)
        .output()
        .map_err(|e| format!("clone copy failed: {e}"))?;
    if !out.status.success() {
        return Err(format!(
            "clone copy failed for {}: {}",
            from.display(),
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    Ok(())
}

#[cfg(windows)]
pub(crate) fn cp_c_r(from: &Path, to: &Path) -> Result<(), String> {
    copy_entry(from, to, (from, to))
}

/// One entry of a duplicate. `roots` are the whole source and copy: on Windows a
/// junction anywhere in the entry that points into the source project (pnpm's
/// node_modules, workspace links) is pointed at the same place in the copy.
#[cfg(target_os = "macos")]
fn copy_entry(from: &Path, to: &Path, _roots: (&Path, &Path)) -> Result<(), String> {
    crate::dirclone::copy(from, to)
}

#[cfg(all(unix, not(target_os = "macos")))]
fn copy_entry(from: &Path, to: &Path, _roots: (&Path, &Path)) -> Result<(), String> {
    cp_c_r(from, to)
}

#[cfg(windows)]
fn copy_entry(from: &Path, to: &Path, roots: (&Path, &Path)) -> Result<(), String> {
    crate::treecopy::copy(from, to, roots).map_err(|e| format!("clone copy failed: {e}"))
}

/// macOS APFS copy-on-write clone (a full copy off APFS). Recurses only into dirs
/// holding something prunable, so the rest is cloned whole and keeps COW. Caches
/// are pruned at every depth outside installed packages, and node_modules when
/// `prune` says so. The project's own `.git` goes first, and `with_git` runs once
/// it's there; one that is a link to elsewhere is copied with the rest.
fn cp_clone(src: &Path, dst: &Path, prune: &Prune, with_git: impl FnOnce()) -> Result<(), String> {
    let git = src.join(".git");
    create_copy_dir(dst)?;
    let first = copy_git::owns_git(src);
    if first {
        copy_entry(&git, &dst.join(".git"), (src, dst))?;
        with_git();
    }
    clone_entries(src, dst, prune, (src, dst), first.then_some(&git))
}

fn create_copy_dir(dst: &Path) -> Result<(), String> {
    std::fs::create_dir(dst).map_err(|e| format!("create duplicate dir failed: {e}"))
}

fn clone_pruned(
    src: &Path,
    dst: &Path,
    prune: &Prune,
    roots: (&Path, &Path),
) -> Result<(), String> {
    create_copy_dir(dst)?;
    clone_entries(src, dst, prune, roots, None)
}

fn clone_entries(
    src: &Path,
    dst: &Path,
    prune: &Prune,
    roots: (&Path, &Path),
    copied: Option<&PathBuf>,
) -> Result<(), String> {
    for entry in std::fs::read_dir(src).map_err(|e| format!("read source failed: {e}"))? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name();
        let from = entry.path();
        let kind = entry.file_type().map_err(|e| e.to_string())?;
        if copied == Some(&from) || prune.skips(&from, kind) {
            continue;
        }
        let to = dst.join(&name);
        if kind.is_dir() && !copied_whole(&name) && subtree_has_prunable(&from, prune) {
            clone_pruned(&from, &to, prune, roots)?;
        } else {
            copy_entry(&from, &to, roots)?;
        }
    }
    Ok(())
}

fn git_output_message(output: &std::process::Output) -> String {
    let mut combined = output.stdout.clone();
    combined.extend_from_slice(&output.stderr);
    clean_git_output(&String::from_utf8_lossy(&combined))
}

fn ensure_repository_root(root: &Path) -> Result<(), String> {
    let inside = crate::osproc::command("git")
        .arg("-C")
        .arg(root)
        .args(["rev-parse", "--is-inside-work-tree"])
        .output()
        .map_err(|e| format!("could not run git: {e}"))?;
    if !inside.status.success() || String::from_utf8_lossy(&inside.stdout).trim() != "true" {
        return Err("Git worktrees require a local Git repository.".into());
    }
    let top_level = crate::osproc::command("git")
        .arg("-C")
        .arg(root)
        .args(["rev-parse", "--show-toplevel"])
        .output()
        .map_err(|e| format!("could not inspect Git repository: {e}"))?;
    let top_level_path = PathBuf::from(String::from_utf8_lossy(&top_level.stdout).trim());
    let is_top_level = std::fs::canonicalize(root)
        .ok()
        .zip(std::fs::canonicalize(top_level_path).ok())
        .is_some_and(|(root, top_level)| root == top_level);
    if !top_level.status.success() || !is_top_level {
        return Err("Git worktrees require the project root to be the repository root.".into());
    }
    Ok(())
}

fn ensure_worktree_source(root: &Path) -> Result<(), String> {
    ensure_repository_root(root)?;
    let head = crate::osproc::command("git")
        .arg("-C")
        .arg(root)
        .args(["rev-parse", "--verify", "HEAD"])
        .output()
        .map_err(|e| format!("could not run git: {e}"))?;
    if !head.status.success() {
        return Err("Git worktrees require a repository with at least one commit.".into());
    }
    Ok(())
}

fn worktree_branch_name(name: &str) -> String {
    let mut component = String::with_capacity(name.len());
    for ch in name.chars() {
        let normalized = if ch.is_ascii_alphanumeric() || ch == '-' || ch == '_' {
            ch
        } else {
            '-'
        };
        if normalized != '-' || !component.ends_with('-') {
            component.push(normalized);
        }
    }
    let component = component.trim_matches('-');
    format!(
        "lpm/{}",
        if component.is_empty() {
            "worktree"
        } else {
            component
        }
    )
}

fn create_linked_worktree(
    source_root: &Path,
    worktree_root: &Path,
    branch: &str,
    start: &str,
) -> Result<(), String> {
    add_worktree(source_root, worktree_root, &["-b", branch], start)
}

/// A worktree at the source's last commit, on no branch yet.
pub(crate) fn add_detached_worktree(
    source_root: &Path,
    worktree_root: &Path,
) -> Result<(), String> {
    add_worktree(source_root, worktree_root, &["--detach"], "HEAD")
}

fn add_worktree(
    source_root: &Path,
    worktree_root: &Path,
    on: &[&str],
    start: &str,
) -> Result<(), String> {
    let output = crate::osproc::command("git")
        .arg("-C")
        .arg(source_root)
        .args(["worktree", "add"])
        .args(on)
        .arg(worktree_root)
        .arg(start)
        .output()
        .map_err(|e| format!("could not create Git worktree: {e}"))?;
    if output.status.success() {
        return Ok(());
    }
    let message = git_output_message(&output);
    Err(if message.is_empty() {
        "could not create Git worktree".into()
    } else {
        format!("could not create Git worktree: {message}")
    })
}

pub(crate) fn remove_linked_worktree(
    repository_root: &Path,
    worktree_root: &Path,
    branch: Option<&str>,
) -> Result<(), String> {
    let common_output = crate::osproc::command("git")
        .arg("-C")
        .arg(repository_root)
        .args(["rev-parse", "--git-common-dir"])
        .output()
        .map_err(|e| format!("could not inspect Git worktree: {e}"))?;
    if !common_output.status.success() {
        let message = git_output_message(&common_output);
        return Err(if message.is_empty() {
            "could not inspect Git worktree".into()
        } else {
            format!("could not inspect Git worktree: {message}")
        });
    }
    let common_value = String::from_utf8_lossy(&common_output.stdout)
        .trim()
        .to_string();
    let common_dir = {
        let path = PathBuf::from(common_value);
        if path.is_absolute() {
            path
        } else {
            repository_root.join(path)
        }
    };
    // git empties the folder before it finds out that something holds it open,
    // so Windows checks first. A folder without its `.git` link is what such a
    // stopped removal left behind: no longer a worktree, so just delete it.
    #[cfg(windows)]
    if worktree_root.exists() {
        if worktree_root.join(".git").exists() {
            crate::dirdelete::ensure_unused(worktree_root)?;
        } else {
            crate::dirdelete::remove(worktree_root)?;
        }
    }
    let output = if worktree_root.exists() {
        crate::osproc::command("git")
            .arg("-C")
            .arg(repository_root)
            .args(["worktree", "remove", "--force"])
            .arg(worktree_root)
            .output()
    } else {
        crate::osproc::command("git")
            .arg("-C")
            .arg(repository_root)
            .args(["worktree", "prune"])
            .output()
    }
    .map_err(|e| format!("could not remove Git worktree: {e}"))?;
    if !output.status.success() {
        // git forgets the worktree even when a folder closed to it stays behind.
        if copy_worktrees::is_orphan(worktree_root) {
            config::remove_folder(worktree_root)?;
        } else {
            let message = git_output_message(&output);
            return Err(if message.is_empty() {
                "could not remove Git worktree".into()
            } else {
                format!("could not remove Git worktree: {message}")
            });
        }
    }
    if let Some(branch) = branch {
        let _ = crate::osproc::command("git")
            .arg("--git-dir")
            .arg(common_dir)
            .args(["branch", "-D", branch])
            .output();
    }
    Ok(())
}

/// Login shell (`-ilc`) so PATH and version managers (nvm/fnm/volta, corepack)
/// resolve the binary, matching how actions run.
pub(crate) fn run_install_command(root: &Path, command: &str) -> Result<(), String> {
    let shell = crate::sys::login_shell();
    let script = format!(
        "cd {} && {command} 2>&1",
        config::shell_quote(&root.to_string_lossy()),
    );
    let out = crate::osproc::command(shell)
        .arg("-ilc")
        .arg(script)
        .current_dir(root)
        .output()
        .map_err(|e| format!("failed to launch {command}: {e}"))?;
    if out.status.success() {
        return Ok(());
    }
    let text = String::from_utf8_lossy(&out.stdout);
    let mut tail: Vec<&str> = text.lines().rev().take(20).collect();
    tail.reverse();
    Err(format!("{command} failed:\n{}", tail.join("\n").trim()))
}

/// The reserved name and resolved paths for one duplicate, produced by the fast
/// synchronous phase so a caller learns the copy's name before the slow clone
/// runs.
pub(crate) struct DuplicatePlan {
    src_root: String,
    original: String,
    pub(crate) new_name: String,
    pub(crate) new_root: PathBuf,
    /// False for a copy of one its original's scripts stay out of.
    runs_scripts: bool,
}

impl DuplicatePlan {
    pub(crate) fn source_root(&self) -> &Path {
        Path::new(&self.src_root)
    }

    /// What may still have to happen once the copy's files are there.
    fn steps_after(&self, pull: bool, install: bool) -> Vec<copy_steps::Step> {
        use copy_steps::Step;
        let setup = self.runs_scripts && copy_scripts::setup_command(&self.original).is_some();
        [
            (pull, Step::Pull),
            (install, Step::Install),
            (setup, Step::Setup),
        ]
        .into_iter()
        .filter_map(|(needed, step)| needed.then_some(step))
        .collect()
    }
}

/// Cheap, filesystem-light validation shared by the local and remote duplicate
/// flows: resolve the source root and reserve a unique copy name. Never runs the
/// clone, so it's safe inline before handing the slow work to a background thread.
pub(crate) fn prepare_duplicate(
    name: &str,
    folder_id: Option<&str>,
) -> Result<DuplicatePlan, String> {
    // The folder always gets an auto-generated name; any user-typed value is a
    // display label, not the directory name.
    plan_duplicate(name, |original, parent_dir| {
        next_available_duplicate(original, parent_dir, folder_id)
    })
}

/// A plan whose name `reserve` picks for a copy of the original, in its folder.
fn plan_duplicate(
    name: &str,
    reserve: impl FnOnce(&str, &Path) -> Result<(String, PathBuf), String>,
) -> Result<DuplicatePlan, String> {
    let src = load_root_and_parent(name)?;
    if src.root.trim().is_empty() {
        return Err("cannot duplicate an SSH project (no local root)".into());
    }
    crate::project_folder::ensure(&src.root, false)?;
    let original = src.parent.clone().unwrap_or_else(|| name.to_string());
    let parent_dir = Path::new(&src.root)
        .parent()
        .ok_or("source root has no parent directory")?
        .to_path_buf();
    let (new_name, new_root) = reserve(&original, &parent_dir)?;
    Ok(DuplicatePlan {
        src_root: src.root,
        original,
        new_name,
        new_root,
        runs_scripts: !copy_scripts::opted_out(name),
    })
}

/// What a copy is called and what it's for, as typed for it.
#[derive(Clone, Copy, Default)]
pub(crate) struct CopyMarks<'a> {
    pub label: Option<&'a str>,
    pub about: Option<&'a str>,
}

/// A label identical to the copy's name adds nothing, so only a distinct one is
/// stored; a blank About is left out.
fn write_marks(m: &mut Mapping, plan: &DuplicatePlan, marks: CopyMarks) {
    if let Some(l) = marks
        .label
        .map(str::trim)
        .filter(|l| !l.is_empty() && *l != plan.new_name)
    {
        yset(m, "label", l);
    }
    if let Some(a) = marks
        .about
        .map(crate::project_about::normalize)
        .filter(|a| !a.is_empty())
    {
        yset(m, "about", a.as_str());
    }
}

/// Run the slow duplicate work for a prepared plan: clone the source tree,
/// optionally strip uncommitted changes / pull latest / reinstall deps, and write
/// the copy's config. On any failure before the config is written the partial
/// folder is removed; a failed reinstall leaves the (already written) copy in
/// place, matching the previous synchronous behavior, and so does a failed setup
/// script. A pull that didn't work leaves the copy on the source's commit, and
/// the answer is why.
pub(crate) fn run_duplicate(
    app: &AppHandle,
    plan: &DuplicatePlan,
    marks: CopyMarks,
    exclude_uncommitted: bool,
    reinstall_deps: bool,
    pull_latest: bool,
) -> Result<Option<String>, String> {
    let _awake = crate::appnap::hold();
    copy_steps::begin(
        &plan.new_name,
        copy_steps::Step::Copy,
        plan.steps_after(pull_latest, reinstall_deps),
    );
    let pull = copy_and_fetch(plan, exclude_uncommitted, reinstall_deps, pull_latest)?;
    if pull.is_some() {
        copy_steps::at(copy_steps::Step::Pull);
    }
    let behind = pull.and_then(Pull::finish);
    if let Some(why) = &behind {
        copy_steps::missed();
        copy_pull::report(app, &plan.original, why);
    }
    settle_copy(app, plan, marks, true, reinstall_deps)?;
    Ok(behind)
}

fn is_linked_checkout(root: &Path) -> bool {
    root.join(".git").is_file()
}

/// Copies the source's folder to the plan's, leaving nothing behind when it
/// can't. `skip_node_modules` is for a copy that installs its own.
pub(crate) fn copy_folder(
    plan: &DuplicatePlan,
    exclude_uncommitted: bool,
    skip_node_modules: bool,
) -> Result<(), String> {
    copy_and_fetch(plan, exclude_uncommitted, skip_node_modules, false).map(drop)
}

/// `copy_folder`, with the newest commits already on their way when `fetch`.
fn copy_and_fetch(
    plan: &DuplicatePlan,
    exclude_uncommitted: bool,
    skip_node_modules: bool,
    fetch: bool,
) -> Result<Option<Pull>, String> {
    let (source, new_root) = (plan.source_root(), &plan.new_root);
    if is_linked_checkout(source) {
        return Err(
            "This project is a linked Git checkout. Choose Git worktree mode to duplicate it."
                .into(),
        );
    }

    let prune = Prune::of(source, skip_node_modules);
    let mut pull = None;
    let with_git = || {
        // Before the fetch, whose own locks have to stay.
        copy_git::settle(source, new_root, &[source.to_path_buf()]);
        pull = fetch.then(|| copy_pull::begin(new_root)).flatten();
    };
    let copied = cp_clone(source, new_root, &prune, with_git).and_then(|()| {
        let nested: Vec<_> = prune.repos().iter().filter(|r| *r != source).collect();
        copy_git::settle(source, new_root, &nested);
        copy_git::take_in(new_root);
        if exclude_uncommitted {
            let copied = |repo: &PathBuf| Some(new_root.join(repo.strip_prefix(source).ok()?));
            let repos: Vec<_> = prune.repos().iter().filter_map(copied).collect();
            crate::copy_committed::reset(new_root, &repos)?;
        }
        Ok(())
    });
    if let Err(e) = copied {
        drop(pull);
        let _ = config::remove_folder(new_root);
        return Err(e);
    }
    if fetch && pull.is_none() {
        pull = copy_pull::begin(new_root);
    }
    Ok(pull)
}

/// Gets a copy whose config is written ready to work in. Claude Code's trust in
/// the source carries over, and the original's scripts run, only when `trusted`.
fn open_copy(
    app: &AppHandle,
    plan: &DuplicatePlan,
    trusted: bool,
    reinstall_deps: bool,
) -> Result<(), String> {
    let new_root = &plan.new_root;
    let runs_scripts = trusted && plan.runs_scripts;
    if !runs_scripts {
        copy_scripts::opt_out(&plan.new_name)?;
    }
    if trusted {
        crate::claude_trust::carry_trust(plan.source_root(), new_root);
    }
    crate::lpm_commands_shared::refresh(&plan.new_name);
    let mut steps = Vec::new();
    if reinstall_deps {
        steps = crate::copy_reinstall::steps_as_in(plan.source_root(), new_root);
    }
    if runs_scripts {
        steps.extend(copy_scripts::setup_step(
            &plan.original,
            &plan.new_name,
            new_root,
        )?);
    }
    let setup = Setup::of(&plan.new_name, steps)?;
    let _ = app.emit("projects-changed", ());
    match setup {
        Some(setup) => crate::copy_setup::run(app, setup),
        None => Ok(()),
    }
}

/// Lists a copied folder as a project and opens it as `open_copy` does.
pub(crate) fn settle_copy(
    app: &AppHandle,
    plan: &DuplicatePlan,
    marks: CopyMarks,
    trusted: bool,
    reinstall_deps: bool,
) -> Result<(), String> {
    let new_root = &plan.new_root;
    let write = with_free_slot(&plan.original, |slot| {
        write_project_yaml(&plan.new_name, |m| {
            yset(m, "name", plan.new_name.as_str());
            yset(
                m,
                "root",
                config::collapse_home(&new_root.to_string_lossy()).as_str(),
            );
            yset(m, "parent_name", plan.original.as_str());
            yset(m, "copySlot", slot);
            write_marks(m, plan, marks);
        })
    });
    if let Err(e) = write {
        let _ = config::remove_folder(new_root);
        return Err(e);
    }
    open_copy(app, plan, trusted, reinstall_deps)
}

/// The plan, and the commit the worktree starts at: the source's own, or the tip
/// of the branch `from`, which a project with nothing committed yet can have.
fn prepare_worktree_duplicate(
    name: &str,
    folder_id: Option<&str>,
    from: Option<&str>,
) -> Result<(DuplicatePlan, String), String> {
    let plan = prepare_duplicate(name, folder_id)?;
    let root = plan.source_root();
    match worktree_start::picked(from) {
        Some(_) => ensure_repository_root(root)?,
        None => ensure_worktree_source(root)?,
    }
    let start = worktree_start::commit(root, from)?;
    Ok((plan, start))
}

/// A copy's plan under `<project>-<suffix>`, numbered while that is taken.
fn plan_named(name: &str, suffix: &str) -> Result<DuplicatePlan, String> {
    plan_duplicate(name, |original, parent_dir| {
        let taken = |name: &str| config::project_exists(name) || parent_dir.join(name).exists();
        let name = adopt::available_name(&format!("{original}-{suffix}"), taken);
        let root = parent_dir.join(&name);
        Ok((name, root))
    })
}

pub(crate) fn prepare_named_worktree(name: &str, suffix: &str) -> Result<DuplicatePlan, String> {
    let plan = plan_named(name, suffix)?;
    ensure_worktree_source(plan.source_root())?;
    Ok(plan)
}

/// A plan for a full copy that starts on a branch of its own, so a worktree,
/// whose folder can't be copied whole, gives way to the project it came from.
pub(crate) fn prepare_named_copy(name: &str, suffix: &str) -> Result<DuplicatePlan, String> {
    let plan = plan_named(name, suffix)?;
    if is_linked_checkout(plan.source_root()) && plan.original != name {
        return plan_named(&plan.original, suffix);
    }
    Ok(plan)
}

/// `branch` is written down when the worktree's name doesn't give it away.
pub(crate) fn write_worktree_config(
    plan: &DuplicatePlan,
    marks: CopyMarks,
    branch: Option<&str>,
) -> Result<(), String> {
    with_free_slot(&plan.original, |slot| {
        write_project_yaml(&plan.new_name, |m| {
            yset(m, "name", plan.new_name.as_str());
            yset(
                m,
                "root",
                config::collapse_home(&plan.new_root.to_string_lossy()).as_str(),
            );
            yset(m, "parent_name", plan.original.as_str());
            yset(m, "worktree", true);
            if let Some(branch) = branch {
                yset(m, "worktree_branch", branch);
            }
            yset(m, "copySlot", slot);
            write_marks(m, plan, marks);
        })
    })
}

/// Lists the worktree of `original` that is in `root` already, under a free name, and
/// leaves its files as they are: nothing is brought over, installed or run. Returns
/// the name.
pub(crate) fn list_worktree(original: &str, title: &str, root: PathBuf) -> Result<String, String> {
    let title_part = worktree_branch_name(title);
    let title_part = title_part.trim_start_matches("lpm/");
    let name = adopt::free_project_name(format!("{original}-{title_part}"));
    if name.is_empty() {
        return Err(format!("No name is free for {title}."));
    }
    let branch = crate::gitbringhost::branch_of(&root.to_string_lossy());
    let plan = DuplicatePlan {
        src_root: config::project_root(original)?.0,
        original: original.into(),
        new_name: name,
        new_root: root,
        runs_scripts: false,
    };
    let marks = CopyMarks {
        label: Some(title),
        about: None,
    };
    write_worktree_config(&plan, marks, branch.as_deref())?;
    // What the setup script makes isn't there for the cleanup script to take away.
    copy_scripts::opt_out(&plan.new_name)?;
    Ok(plan.new_name)
}

/// Brings over the files Git leaves out of a worktree whose config is written,
/// then opens it as `open_copy` does.
pub(crate) fn settle_worktree(
    app: &AppHandle,
    plan: &DuplicatePlan,
    trusted: bool,
    reinstall_deps: bool,
) -> Result<(), String> {
    let source_root = plan.source_root();
    for failure in crate::worktree_files::bring(&plan.original, source_root, &plan.new_root) {
        eprintln!("worktree {}: couldn't bring {failure}", plan.new_name);
    }
    open_copy(app, plan, trusted, reinstall_deps)
}

fn run_worktree_duplicate(
    app: &AppHandle,
    plan: &DuplicatePlan,
    marks: CopyMarks,
    reinstall_deps: bool,
    issue: Option<&IssueStart>,
    start: &str,
) -> Result<(), String> {
    let source_root = Path::new(&plan.src_root);
    let branch = match issue {
        Some(i) => issue_branch::free(source_root, &i.branch),
        None => worktree_branch_name(&plan.new_name),
    };
    copy_steps::begin(
        &plan.new_name,
        copy_steps::Step::Worktree,
        plan.steps_after(false, reinstall_deps),
    );
    create_linked_worktree(source_root, &plan.new_root, &branch, start)?;

    let write = write_worktree_config(plan, marks, issue.map(|_| branch.as_str()));
    if let Err(error) = write {
        if let Err(cleanup_error) =
            remove_linked_worktree(source_root, &plan.new_root, Some(&branch))
        {
            return Err(format!("{error}; cleanup failed: {cleanup_error}"));
        }
        return Err(error);
    }
    if let Some(number) = issue.and_then(|i| i.closes) {
        if let Err(e) = issue_branch::link(source_root, &branch, number) {
            eprintln!(
                "worktree {}: couldn't link issue #{number}: {e}",
                plan.new_name
            );
        }
    }
    settle_worktree(app, plan, true, reinstall_deps)
}

/// Why making a copy stopped. `made` is the copy when it's there all the same: what
/// failed came after, its dependencies' install or its setup script.
#[derive(Debug)]
pub(crate) struct CopyFailure {
    pub made: Option<String>,
    pub message: String,
}

impl CopyFailure {
    /// The message for whoever sees nothing but it: the CLI and the phone.
    pub(crate) fn said(self) -> String {
        match self.made {
            Some(_) => format!(
                "{}\nThe copy is there, but nothing was started in it.",
                self.message.trim_end()
            ),
            None => self.message,
        }
    }

    fn of(plan: &DuplicatePlan, message: String) -> Self {
        Self {
            made: config::project_exists(&plan.new_name).then(|| plan.new_name.clone()),
            message,
        }
    }
}

impl From<String> for CopyFailure {
    fn from(message: String) -> Self {
        Self {
            made: None,
            message,
        }
    }
}

impl From<CopyFailure> for String {
    fn from(failure: CopyFailure) -> Self {
        failure.message
    }
}

pub(crate) struct Copied {
    pub name: String,
    /// Why Pull latest left it on the original's commit, when it did.
    pub behind: Option<String>,
}

pub(crate) fn duplicate_one(
    app: &AppHandle,
    name: &str,
    marks: CopyMarks,
    exclude_uncommitted: bool,
    reinstall_deps: bool,
    pull_latest: bool,
    folder_id: Option<&str>,
) -> Result<Copied, CopyFailure> {
    let plan = prepare_duplicate(name, folder_id)?;
    let behind = run_duplicate(
        app,
        &plan,
        marks,
        exclude_uncommitted,
        reinstall_deps,
        pull_latest,
    )
    .map_err(|e| CopyFailure::of(&plan, e))?;
    Ok(Copied {
        name: plan.new_name,
        behind,
    })
}

pub(crate) fn duplicate_worktree_one(
    app: &AppHandle,
    name: &str,
    marks: CopyMarks,
    reinstall_deps: bool,
    folder_id: Option<&str>,
    issue: Option<&IssueStart>,
    from: Option<&str>,
) -> Result<String, CopyFailure> {
    let (plan, start) = prepare_worktree_duplicate(name, folder_id, from)?;
    run_worktree_duplicate(app, &plan, marks, reinstall_deps, issue, &start)
        .map_err(|e| CopyFailure::of(&plan, e))?;
    Ok(plan.new_name)
}

#[tauri::command(async)]
pub fn duplicate_project(
    app: AppHandle,
    name: String,
    label: Option<String>,
    about: Option<String>,
    exclude_uncommitted: bool,
    reinstall_deps: bool,
    pull_latest: bool,
    folder_id: Option<String>,
) -> Result<String, String> {
    duplicate_one(
        &app,
        &name,
        CopyMarks {
            label: label.as_deref(),
            about: about.as_deref(),
        },
        exclude_uncommitted,
        reinstall_deps,
        pull_latest,
        folder_id.as_deref(),
    )
    .map(|copy| copy.name)
    .map_err(String::from)
}

#[tauri::command(async)]
pub fn duplicate_worktree_project(
    app: AppHandle,
    name: String,
    label: Option<String>,
    about: Option<String>,
    reinstall_deps: bool,
    folder_id: Option<String>,
    issue: Option<IssueStart>,
    from: Option<String>,
) -> Result<String, String> {
    duplicate_worktree_one(
        &app,
        &name,
        CopyMarks {
            label: label.as_deref(),
            about: about.as_deref(),
        },
        reinstall_deps,
        folder_id.as_deref(),
        issue.as_ref(),
        from.as_deref(),
    )
    .map_err(String::from)
}

/// Outcome of a `start_duplicate_project` copy, delivered via the
/// `duplicate-done` event once the background thread finishes.
#[derive(serde::Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct DuplicateDone {
    name: String,
    ok: bool,
    error: Option<String>,
}

enum DupStatus {
    Running,
    Done { ok: bool, error: Option<String> },
}

/// Authoritative outcome registry for async duplicates, keyed by the reserved
/// copy name. The `duplicate-done` event is the fast path, but its peer-forwarded
/// delivery is lossy (bounded per-client out-queue), so clients poll
/// `duplicate_status` as the backstop. Completed entries are evicted
/// oldest-first past a small cap; running entries are never evicted.
struct DupStatusMap {
    statuses: std::collections::HashMap<String, DupStatus>,
    completed: std::collections::VecDeque<String>,
}

const DUP_STATUS_COMPLETED_CAP: usize = 64;

static DUPLICATE_STATUS: std::sync::LazyLock<std::sync::Mutex<DupStatusMap>> =
    std::sync::LazyLock::new(|| {
        std::sync::Mutex::new(DupStatusMap {
            statuses: std::collections::HashMap::new(),
            completed: std::collections::VecDeque::new(),
        })
    });

fn dup_status_start(name: &str) {
    let mut map = DUPLICATE_STATUS.lock().unwrap();
    map.statuses.insert(name.to_string(), DupStatus::Running);
}

fn dup_status_finish(name: &str, ok: bool, error: Option<String>) {
    let mut map = DUPLICATE_STATUS.lock().unwrap();
    map.statuses
        .insert(name.to_string(), DupStatus::Done { ok, error });
    map.completed.push_back(name.to_string());
    while map.completed.len() > DUP_STATUS_COMPLETED_CAP {
        if let Some(old) = map.completed.pop_front() {
            map.statuses.remove(&old);
        }
    }
}

#[tauri::command(async)]
pub fn duplicate_status(name: String) -> serde_json::Value {
    match DUPLICATE_STATUS.lock().unwrap().statuses.get(&name) {
        Some(DupStatus::Running) => serde_json::json!("running"),
        Some(DupStatus::Done { ok, error }) => {
            serde_json::json!({ "done": { "ok": ok, "error": error } })
        }
        None => serde_json::json!("unknown"),
    }
}

/// Async-shaped duplicate for the peer proxy: the copy's name is reserved
/// already (and returned immediately, well within the dispatch timeout), and the
/// slow work runs on a background thread that reports the outcome via a
/// `duplicate-done` event keyed by that name. Used when duplicating a project on
/// a remote Mac, where a large clone can outlast the peer dispatch deadline.
pub(crate) fn duplicate_in_background(
    app: AppHandle,
    plan: DuplicatePlan,
    work: impl FnOnce(&AppHandle, &DuplicatePlan) -> Result<(), String> + Send + 'static,
) -> String {
    let new_name = plan.new_name.clone();
    dup_status_start(&new_name);
    std::thread::spawn(move || {
        let result = work(&app, &plan);
        let ok = result.is_ok();
        let error = result.err();
        dup_status_finish(&plan.new_name, ok, error.clone());
        let _ = app.emit(
            "duplicate-done",
            DuplicateDone {
                name: plan.new_name,
                ok,
                error,
            },
        );
    });
    new_name
}

#[tauri::command(async)]
pub fn start_duplicate_project(
    app: AppHandle,
    name: String,
    label: Option<String>,
    about: Option<String>,
    exclude_uncommitted: bool,
    reinstall_deps: bool,
    pull_latest: bool,
    folder_id: Option<String>,
) -> Result<String, String> {
    let plan = prepare_duplicate(&name, folder_id.as_deref())?;
    Ok(duplicate_in_background(app, plan, move |app, plan| {
        run_duplicate(
            app,
            plan,
            CopyMarks {
                label: label.as_deref(),
                about: about.as_deref(),
            },
            exclude_uncommitted,
            reinstall_deps,
            pull_latest,
        )
        .map(drop)
    }))
}

#[tauri::command(async)]
pub fn start_duplicate_worktree_project(
    app: AppHandle,
    name: String,
    label: Option<String>,
    about: Option<String>,
    reinstall_deps: bool,
    folder_id: Option<String>,
    issue: Option<IssueStart>,
    from: Option<String>,
) -> Result<String, String> {
    let (plan, start) = prepare_worktree_duplicate(&name, folder_id.as_deref(), from.as_deref())?;
    Ok(duplicate_in_background(app, plan, move |app, plan| {
        let marks = CopyMarks {
            label: label.as_deref(),
            about: about.as_deref(),
        };
        run_worktree_duplicate(app, plan, marks, reinstall_deps, issue.as_ref(), &start)
    }))
}

/// Create `count` copies of a project in one pass (used to spawn a batch of
/// throwaway duplicates to run agents/commands on). Each copy is created via
/// `duplicate_one`, which emits `projects-changed` per copy so the sidebar
/// streams them in. If the very first copy fails the error is surfaced;
/// otherwise the batch stops at the first failure and returns the names
/// created so far so the caller can report a partial result.
#[tauri::command(async)]
pub fn duplicate_projects(
    app: AppHandle,
    name: String,
    count: u32,
    exclude_uncommitted: bool,
    reinstall_deps: bool,
    pull_latest: bool,
) -> Result<Vec<String>, String> {
    let mut created = Vec::new();
    for _ in 0..count {
        match duplicate_one(
            &app,
            &name,
            CopyMarks::default(),
            exclude_uncommitted,
            reinstall_deps,
            pull_latest,
            None,
        ) {
            Ok(copy) => created.push(copy.name),
            Err(e) => {
                if created.is_empty() {
                    return Err(e.message);
                }
                break;
            }
        }
    }
    Ok(created)
}

// ---- move folder (rename the on-disk root) ----------------------------------

/// Move a directory, falling back to a faithful copy+delete only when `rename`
/// can't span volumes (EXDEV; ERROR_NOT_SAME_DEVICE on Windows). Unlike
/// `cp_clone`, this prunes nothing — a move must be byte-faithful. Leaves the
/// source untouched when the copy fails.
pub(crate) fn move_dir(from: &Path, to: &Path) -> Result<(), String> {
    match std::fs::rename(from, to) {
        Ok(()) => Ok(()),
        Err(e) if crosses_volumes(&e) => {
            if let Err(copy_err) = cp_c_r(from, to) {
                let _ = std::fs::remove_dir_all(to);
                return Err(copy_err);
            }
            config::remove_dir_all_retry(from)
        }
        Err(e) => Err(format!("could not move folder: {e}")),
    }
}

pub(crate) fn crosses_volumes(err: &std::io::Error) -> bool {
    const ERROR_NOT_SAME_DEVICE: i32 = 17;
    err.kind() == std::io::ErrorKind::CrossesDevices
        || (cfg!(windows) && err.raw_os_error() == Some(ERROR_NOT_SAME_DEVICE))
}

/// The same path as written, ignoring trailing separators (on Windows, either
/// separator). A case-only difference is left to the canonical-path check.
fn same_path_text(a: &str, b: &str) -> bool {
    if cfg!(windows) {
        let norm = |s: &str| s.trim_end_matches(['/', '\\']).replace('/', "\\");
        norm(a) == norm(b)
    } else {
        a.trim_end_matches('/') == b.trim_end_matches('/')
    }
}

/// Validate a user-supplied move destination and return the $HOME-expanded
/// absolute path. `old_expanded` is the project's current root.
fn resolve_destination(old_expanded: &str, new_root: &str) -> Result<String, String> {
    let trimmed = new_root.trim();
    if trimmed.is_empty() {
        return Err("Enter a new folder location.".into());
    }
    let dest_expanded = config::expand_home(trimmed);
    let dest_path = Path::new(&dest_expanded);
    if !dest_path.is_absolute() {
        return Err(if cfg!(windows) {
            "Enter a full path starting with a drive letter or ~.".into()
        } else {
            "Enter a full path starting with / or ~.".into()
        });
    }
    if dest_path
        .components()
        .any(|c| matches!(c, std::path::Component::ParentDir))
    {
        return Err("The path can't contain \"..\".".into());
    }
    if same_path_text(&dest_expanded, old_expanded) {
        return Err("The folder is already at that location.".into());
    }

    let old_canon = std::fs::canonicalize(old_expanded)
        .map_err(|_| "This project's folder no longer exists on disk.".to_string())?;

    if dest_path.exists() {
        // On case-insensitive volumes a case-only change resolves to the source.
        if std::fs::canonicalize(dest_path).ok().as_deref() == Some(old_canon.as_path()) {
            return Err(
                "Renaming only the capitalization isn't supported — choose a different name."
                    .into(),
            );
        }
        return Err("A folder already exists at that location.".into());
    }

    let parent = dest_path
        .parent()
        .ok_or("That path has no parent folder.")?;
    let parent_canon = std::fs::canonicalize(parent)
        .map_err(|_| "The destination folder's parent doesn't exist.".to_string())?;
    if !parent_canon.is_dir() {
        return Err("The destination's parent isn't a folder.".into());
    }
    if parent_canon == old_canon || parent_canon.starts_with(&old_canon) {
        return Err("You can't move a folder inside itself.".into());
    }
    check_writable(parent)?;
    Ok(dest_expanded)
}

/// Rewrite only the `root` field of a project's config, preserving everything
/// else (mirrors set_project_label's read-mutate-write at commands_real.rs).
pub(crate) fn rewrite_project_root(name: &str, dest_expanded: &str) -> Result<(), String> {
    let path = config::project_path(name);
    let text = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let mut doc: Yaml = serde_norway::from_str(&text).map_err(|e| e.to_string())?;
    if let Some(map) = doc.as_mapping_mut() {
        map.insert(
            Yaml::from("root"),
            Yaml::from(config::collapse_home(dest_expanded).as_str()),
        );
    }
    config::write_config_file(&path, &crate::yamlsplice::render(&text, &doc)?)
}

/// Move/rename a local project's on-disk folder and repoint its config at the
/// new location. Refuses remote projects and anything currently in use.
#[tauri::command(async)]
pub fn move_project_root(
    app: AppHandle,
    pty: State<'_, crate::pty::PtyState>,
    name: String,
    new_root: String,
) -> Result<(), String> {
    let (old_expanded, is_remote) = config::project_root(&name)?;
    if is_remote || old_expanded.trim().is_empty() {
        return Err("This project has no local folder to move.".into());
    }
    if config::peek_worktree(&name) {
        return Err("Git worktree folders cannot be moved from lpm.".into());
    }
    if config::duplicates_of(&name)?
        .into_iter()
        .any(|duplicate| config::peek_worktree(&duplicate))
        || !copy_worktrees::made_from(&name).is_empty()
    {
        return Err("Remove this project's Git worktrees before moving its folder.".into());
    }
    let old_path = Path::new(&old_expanded);

    let meta = std::fs::symlink_metadata(old_path)
        .map_err(|_| "This project's folder no longer exists on disk.".to_string())?;
    if meta.file_type().is_symlink() {
        return Err(
            "This project's folder is a symbolic link and can't be moved automatically.".into(),
        );
    }

    if crate::sessions::session_exists(&name)
        || crate::pty::project_has_live_sessions(pty.inner(), &name)
    {
        return Err("Stop this project and close its terminals before moving its folder.".into());
    }

    let dest_expanded = resolve_destination(&old_expanded, &new_root)?;
    let dest_path = PathBuf::from(&dest_expanded);

    move_dir(old_path, &dest_path)?;
    if let Err(e) = rewrite_project_root(&name, &dest_expanded) {
        // Keep disk and config in agreement: undo the move, or tell the user
        // exactly where the folder ended up when even that fails.
        if let Err(back) = move_dir(&dest_path, old_path) {
            return Err(format!(
                "{e} — the folder is now at {dest_expanded} but couldn't be moved back ({back}); update its location manually."
            ));
        }
        return Err(e);
    }
    let _ = app.emit("projects-changed", ());
    Ok(())
}

// ---- remove -----------------------------------------------------------------

fn worktree_repository_root(info: &SrcInfo) -> Option<PathBuf> {
    if let Some(repository) = copy_worktrees::repository(Path::new(&info.root)) {
        return Some(repository);
    }
    let parent_root = info.parent.as_deref().and_then(|parent| {
        let (root, is_remote) = config::project_root(parent).ok()?;
        (!is_remote && !root.trim().is_empty() && Path::new(&root).exists())
            .then(|| PathBuf::from(root))
    });
    parent_root.or_else(|| {
        (!info.root.trim().is_empty() && Path::new(&info.root).exists())
            .then(|| PathBuf::from(&info.root))
    })
}

/// The branch that goes with a worktree's folder.
pub(crate) fn branch_dropped_with(name: &str, root: &str) -> Option<String> {
    match config::peek_worktree_branch(name) {
        // Named like the forge names its own, so another branch may have the
        // name now; git's link to the issue or pull request tells them apart.
        Some(branch) => (issue_branch::of_branch(root, &branch).is_some()
            || crate::pr_worktree::can_drop_branch(root, &branch))
        .then_some(branch),
        None => Some(worktree_branch_name(name)),
    }
}

/// Runs a copy's cleanup script, its services stopped first: one that drops a
/// database needs them off it.
fn clean_up(app: &AppHandle, name: &str, root: &str, script: &Cleanup) -> Option<String> {
    let _ = crate::sessions::kill_session_wait(name);
    script.run(app, name, Path::new(root))
}

/// Git won't delete a worktree while it's locked, so say so before anything in it
/// is stopped.
fn ensure_unlocked(root: &str) -> Result<(), String> {
    let locked = crate::gitscratch::git_dir(root)
        .is_ok_and(|dir| Path::new(dir.trim()).join("locked").exists());
    if locked {
        return Err(format!(
            "Git keeps this worktree locked. Run `git worktree unlock {root}`, then try again."
        ));
    }
    Ok(())
}

/// Tear down a single project: stop its session/forwards/sync, delete its
/// folder if it's a duplicate (originals keep their source folder), and drop
/// its config + settings references. Emits `project-removed` alone; callers emit
/// `projects-changed` once. `together` are the projects going in the same call.
/// `keeps_branch` leaves a worktree's branch in its repository.
/// Answers with what went wrong in a copy's `cleanup` script, which doesn't stop it.
fn remove_one(
    app: &AppHandle,
    name: &str,
    cleanup: Option<Cleanup>,
    together: &[String],
    keeps_branch: bool,
) -> Result<Option<String>, String> {
    let info = load_root_and_parent(name).ok();
    let is_duplicate = info.as_ref().and_then(|i| i.parent.as_ref()).is_some();
    let root = info.as_ref().map(|i| i.root.clone()).unwrap_or_default();
    let counted = crate::agent_usage_removed::RemovedProject::of(name, &root);
    if info.as_ref().is_some_and(|i| i.worktree) && !is_duplicate {
        return Err("Git worktree project is missing its parent project.".into());
    }
    let worktree_root = info
        .as_ref()
        .filter(|i| i.worktree)
        .and_then(|i| worktree_repository_root(i));
    if info.as_ref().is_some_and(|i| i.worktree) && worktree_root.is_none() {
        return Err("Could not find the Git repository for this worktree.".into());
    }
    if is_duplicate {
        crate::deletable::ensure_only_copy(name, &root)?;
    }
    if is_duplicate && worktree_root.is_none() {
        copy_worktrees::ensure_none_made_from(name)?;
    }
    if worktree_root.is_some() {
        ensure_unlocked(&root)?;
    }
    crate::copy_setup::end(name);

    // Stop the running session before deleting files (session name == file name
    // for created projects), then tear down port forwards/poller + sync mirror.
    // Windows waits out the services' graceful stop and closes the terminals: a
    // process still running in the folder keeps it from being deleted.
    #[cfg(windows)]
    {
        let _ = crate::sessions::kill_session_wait(name);
        if is_duplicate && !root.trim().is_empty() {
            crate::pty::stop_project_terminals(app, name);
        }
    }
    #[cfg(not(windows))]
    if cleanup.is_none() {
        let _ = crate::sessions::kill_session(name);
    }
    // Found before its cleanup script takes down what the copy needs.
    #[cfg(windows)]
    if cleanup.is_some() && Path::new(&root).exists() {
        crate::dirdelete::ensure_unused(Path::new(&root))?;
    }
    let cleanup_failed = cleanup
        .as_ref()
        .and_then(|script| clean_up(app, name, &root, script));
    let still_there = |error: String| match cleanup {
        Some(_) => format!("{error}\nIts cleanup script has already run."),
        None => error,
    };
    crate::portforward::stop_project_forwards(app, name); // tunnels + poller + suggestions
    crate::sshsync::remove_project_sync(app, name); // watcher + local cache dir
    crate::workchoice::forget(name);
    crate::lastprofile::forget(name);
    crate::laststart::forget(name);

    if is_duplicate {
        let is_worktree = info.as_ref().is_some_and(|i| i.worktree);
        if is_worktree && !copy_worktrees::is_orphan(Path::new(&root)) {
            let dropped = match keeps_branch {
                true => None,
                false => branch_dropped_with(name, &root),
            };
            remove_linked_worktree(
                worktree_root.as_ref().unwrap(),
                Path::new(&root),
                dropped.as_deref(),
            )
            .map_err(still_there)?;
        } else if !root.trim().is_empty() {
            config::remove_folder(Path::new(&root)).map_err(still_there)?;
        }
        // Numbered duplicate names get reused; purge per-name state so the
        // next project under this name doesn't inherit the removed one's
        // notes, instructions, session memory, or terminal layout.
        app.state::<crate::notes_cmds::NotesState>()
            .purge_copy(name);
        let _ = config::remove_dir_all_retry(&crate::templates::project_instructions_dir(name));
        crate::session_memory_files::purge_project(name);
        clean_terminals_entry(name);
    }
    // Sign-ins never carry over to a later project under the same name.
    crate::agentbrowser::forget(name);
    crate::logins::forget(name);
    std::fs::remove_file(config::project_path(name)).map_err(|e| e.to_string())?;
    if let Some(counted) = counted {
        counted.remember();
    }
    // Before a listing without it can reach a window, which then has nothing open.
    let parent = info.as_ref().and_then(|i| i.parent.as_deref());
    let _ = app.emit(REMOVED_EVENT, removed_payload(name, parent, together));
    clean_settings_references(name);
    clean_group_references(name);
    if is_duplicate {
        crate::jobs::holds::copy_gone(app, name);
    }
    Ok(cleanup_failed)
}

/// A project is gone, whoever deleted it: each window showing it leaves for its
/// original.
pub(crate) const REMOVED_EVENT: &str = "project-removed";

/// `original` is there for a copy whose original stays.
fn removed_payload(name: &str, parent: Option<&str>, together: &[String]) -> serde_json::Value {
    let mut payload = serde_json::json!({ "name": name });
    if let Some(original) = parent.filter(|p| !together.iter().any(|n| n == p)) {
        payload["original"] = serde_json::json!(original);
    }
    payload
}

/// `keep_branch` leaves the branch of a worktree, and the commits on it, in the
/// original. A computer that doesn't know it says so by leaving the branch out of
/// what's only in the copy (copy_only_here.rs).
#[tauri::command(async)]
pub fn remove_project(
    app: AppHandle,
    name: String,
    keep_branch: Option<bool>,
) -> Result<(), String> {
    remove_project_noted(app, name, keep_branch.unwrap_or(false)).map(|_| ())
}

/// `remove_project`, answering with what went wrong in a copy's cleanup script.
pub(crate) fn remove_project_noted(
    app: AppHandle,
    name: String,
    keeps_branch: bool,
) -> Result<Option<String>, String> {
    let dups = config::duplicates_of(&name)?;
    if !dups.is_empty() {
        return Err(format!(
            "cannot remove {name:?}: {} duplicate(s) still reference it ({})",
            dups.len(),
            dups.join(", ")
        ));
    }
    let cleanup_failed = remove_one(
        &app,
        &name,
        copy_scripts::cleanup_of(&name),
        &[],
        keeps_branch,
    )?;
    let _ = app.emit("projects-changed", ());
    Ok(cleanup_failed)
}

/// Like `remove_project`, but also sends the project's source folder to the
/// macOS Trash (restorable) instead of leaving it on disk. Any duplicates that
/// reference it are torn down too — their folders are deleted from disk, the
/// same as `remove_project_cascade`. The Trash move runs before any of that, so
/// if it fails the lpm entry and every duplicate stay. Only the duplicates'
/// cleanup scripts run ahead of it, as they may use the original's folder.
#[tauri::command(async)]
pub fn trash_project(app: AppHandle, name: String) -> Result<(), String> {
    if config::peek_worktree(&name) {
        return Err(format!(
            "Remove Git worktrees from lpm instead of moving them to {TRASH}."
        ));
    }
    let worktrees: Vec<String> = config::duplicates_of(&name)?
        .into_iter()
        .filter(|duplicate| config::peek_worktree(duplicate))
        .collect();
    if !worktrees.is_empty() {
        return Err(format!(
            "Remove the Git worktree{} before moving this project to {TRASH}: {}",
            if worktrees.len() == 1 { "" } else { "s" },
            worktrees.join(", ")
        ));
    }
    let (root, is_remote) = config::project_root(&name)?;
    if is_remote {
        return Err(format!(
            "cannot remove {name:?} from disk: it has no local folder"
        ));
    }
    if root.trim().is_empty() {
        return Err(format!(
            "cannot remove {name:?} from disk: no source folder"
        ));
    }
    crate::deletable::ensure_movable(&name, &root)?;
    #[cfg(windows)]
    {
        let _ = crate::sessions::kill_session_wait(&name);
        crate::pty::stop_project_terminals(&app, &name);
    }
    crate::trash::ensure_available(Path::new(&root))?;
    let mut cleaned = false;
    for copy in config::duplicates_of(&name)? {
        if let Some(script) = copy_scripts::cleanup_of(&copy) {
            let (copy_root, _) = config::project_root(&copy)?;
            clean_up(&app, &copy, &copy_root, &script);
            cleaned = true;
        }
    }
    crate::trash::move_to_trash(Path::new(&root)).map_err(|e| match cleaned {
        true => format!("{e}\nIts copies' cleanup scripts have already run."),
        false => e,
    })?;
    cascade_remove(&app, &name, |_| None)
}

/// Tear down `name` and every duplicate that references it, emitting once.
/// Duplicates are flattened to one level, so a single pass over
/// `config::duplicates_of` covers them all.
fn cascade_remove(
    app: &AppHandle,
    name: &str,
    cleanup_of: impl Fn(&str) -> Option<Cleanup>,
) -> Result<(), String> {
    let together = [name.to_string()];
    for copy in copy_worktrees::worktrees_first(config::duplicates_of(name)?) {
        remove_one(app, &copy, cleanup_of(&copy), &together, false)?;
    }
    remove_one(app, name, None, &[], false)?;
    let _ = app.emit("projects-changed", ());
    Ok(())
}

/// Remove a project together with every duplicate that references it. Each
/// duplicate's folder is deleted from disk (irreversible); the original keeps
/// its source folder.
#[tauri::command(async)]
pub fn remove_project_cascade(app: AppHandle, name: String) -> Result<(), String> {
    cascade_remove(&app, &name, copy_scripts::cleanup_of)
}

/// Remove several projects in one pass (used for bulk-pruning duplicates). Each
/// name is torn down via `remove_one`, so running sessions, port forwards, and
/// sync mirrors are stopped and duplicate folders are deleted from disk. A
/// single failure doesn't abort the batch: failed names are collected and
/// returned so the caller can report a partial result. Emits `projects-changed`
/// once at the end to avoid a refresh storm.
#[tauri::command(async)]
pub fn remove_projects(app: AppHandle, names: Vec<String>) -> Result<Vec<String>, String> {
    let failed = remove_several(&app, names);
    for (name, message) in &failed {
        let failure = serde_json::json!({ "name": name, "message": message });
        let _ = app.emit(REMOVAL_FAILED_EVENT, failure);
    }
    Ok(failed.into_iter().map(|(name, _)| name).collect())
}

/// Says why one of several projects stayed.
pub(crate) const REMOVAL_FAILED_EVENT: &str = "project-removal-failed";

/// `remove_projects`, answering with the ones that stayed and why.
pub(crate) fn remove_several(app: &AppHandle, names: Vec<String>) -> Vec<(String, String)> {
    let mut failed = Vec::new();
    let names = copy_worktrees::worktrees_first(names);
    for name in &names {
        if let Err(why) = remove_one(app, name, copy_scripts::cleanup_of(name), &names, false) {
            failed.push((name.clone(), why));
        }
    }
    let _ = app.emit("projects-changed", ());
    failed
}

/// Drop the project's entry from the persisted terminals config so a future
/// project reusing the name doesn't restore this one's pane tree.
fn clean_terminals_entry(name: &str) {
    let path = config::lpm_dir().join("terminals.json");
    let Ok(bytes) = std::fs::read(&path) else {
        return;
    };
    let Ok(mut v) = serde_json::from_slice::<serde_json::Value>(&bytes) else {
        return;
    };
    let Some(projects) = v.get_mut("projects").and_then(|p| p.as_object_mut()) else {
        return;
    };
    if projects.remove(name).is_none() {
        return;
    }
    if let Ok(data) = serde_json::to_vec_pretty(&v) {
        let _ = crate::fsatomic::write(&path, &data, crate::fsatomic::Mode::Preserve(0o644));
    }
}

fn clean_settings_references(name: &str) {
    let mut s = config::load_settings();
    let mut changed = false;
    for key in ["projectOrder", "sidebarOrder"] {
        if let Some(arr) = s.get_mut(key).and_then(|v| v.as_array_mut()) {
            let before = arr.len();
            arr.retain(|x| x.as_str() != Some(name));
            changed |= arr.len() != before;
        }
    }
    if s.get("lastSelectedProject").and_then(|v| v.as_str()) == Some(name) {
        if let Some(obj) = s.as_object_mut() {
            obj.remove("lastSelectedProject");
            changed = true;
        }
    }
    if let Some(dw) = s.get_mut("detachedWindows").and_then(|v| v.as_object_mut()) {
        changed |= dw.remove(name).is_some();
    }
    if let Some(archived) = s
        .get_mut(crate::project_archive::KEY)
        .and_then(|v| v.as_object_mut())
    {
        changed |= archived.remove(name).is_some();
    }
    if changed {
        let _ = config::save_settings(&s);
    }
}

/// Drop the removed project's name from every sidebar folder's `members` in
/// groups.json. Empty folders are kept (the user can refill them).
fn clean_group_references(name: &str) {
    let path = config::groups_path();
    let Ok(bytes) = std::fs::read(&path) else {
        return;
    };
    let Ok(mut v) = serde_json::from_slice::<serde_json::Value>(&bytes) else {
        return;
    };
    let Some(groups) = v.get_mut("groups").and_then(|g| g.as_array_mut()) else {
        return;
    };
    let mut changed = false;
    for group in groups {
        if let Some(members) = group.get_mut("members").and_then(|m| m.as_array_mut()) {
            let before = members.len();
            members.retain(|x| x.as_str() != Some(name));
            changed |= members.len() != before;
        }
    }
    if changed {
        if let Ok(data) = serde_json::to_vec_pretty(&v) {
            let _ = crate::fsatomic::write(&path, &data, crate::fsatomic::Mode::Preserve(0o644));
        }
    }
}

// ---- clone validation / sanitization ---------------------------------------

fn validate_clone_url(url: &str) -> Result<(), String> {
    let u = url.trim();
    if u.is_empty() {
        return Err("repository URL is required".into());
    }
    if u.contains('\r') || u.contains('\n') {
        return Err("invalid repository URL".into());
    }
    const BAD: &[char] = &['`', '$', ';', '&', '|', '<', '>', '(', ')', '\\', '"', '\''];
    if u.chars().any(|c| BAD.contains(&c)) {
        return Err("repository URL contains invalid characters".into());
    }
    let ok = u.starts_with("https://")
        || u.starts_with("http://")
        || u.starts_with("ssh://")
        || u.starts_with("git://")
        || is_scp_like(u);
    if !ok {
        return Err("unsupported repository URL".into());
    }
    Ok(())
}

fn is_scp_like(u: &str) -> bool {
    // user@host:path
    if let Some(at) = u.find('@') {
        let rest = &u[at + 1..];
        if let Some(colon) = rest.find(':') {
            return colon > 0 && colon < rest.len() - 1;
        }
    }
    false
}

fn validate_branch_name(b: &str) -> Result<(), String> {
    let bad = || Err("invalid branch name".to_string());
    if b.is_empty()
        || b.starts_with('-')
        || b.starts_with('/')
        || b.ends_with('/')
        || b.ends_with('.')
        || b.ends_with(".lock")
        || b.contains("..")
        || b.contains("@{")
        || b.contains("//")
    {
        return bad();
    }
    for c in b.chars() {
        if c.is_control()
            || c.is_whitespace()
            || matches!(c, '~' | '^' | ':' | '?' | '*' | '[' | '\\' | ']')
        {
            return bad();
        }
    }
    Ok(())
}

fn check_writable(dir: &Path) -> Result<(), String> {
    let probe = dir.join(format!(".lpm-write-test-{}", uuid::Uuid::new_v4()));
    std::fs::write(&probe, b"").map_err(|_| "destination parent is not writable".to_string())?;
    let _ = std::fs::remove_file(&probe);
    Ok(())
}

fn clean_git_output(s: &str) -> String {
    let mut out = String::new();
    let mut chars = s.chars().peekable();
    while let Some(c) = chars.next() {
        if c == '\u{1b}' {
            if chars.peek() == Some(&'[') {
                chars.next();
                while let Some(&nc) = chars.peek() {
                    chars.next();
                    if ('\u{40}'..='\u{7e}').contains(&nc) {
                        break;
                    }
                }
            }
            continue;
        }
        let mapped = if c == '\r' { '\n' } else { c };
        if mapped == '\n' || mapped == '\t' || !mapped.is_control() {
            out.push(mapped);
        }
    }
    out.trim().chars().take(2048).collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::process::Command;

    #[test]
    fn adopting_a_folder_with_repo_services_writes_no_placeholder() {
        let tmp = tempfile::tempdir().unwrap();
        write_file(
            &tmp.path().join(".lpm.yml"),
            "services:\n  serve: python3 -m http.server 4330\n  api: node api.js\n",
        );
        let (services, names) = services_for(tmp.path());
        assert!(services.is_none());
        assert_eq!(names, vec!["api".to_string(), "serve".to_string()]);
    }

    #[test]
    fn a_removed_copy_names_its_original_unless_that_goes_too() {
        let gone = |parent, together: &[String]| removed_payload("web-2", parent, together);
        assert_eq!(
            gone(Some("web"), &["web-3".into()]),
            serde_json::json!({ "name": "web-2", "original": "web" })
        );
        let alone = serde_json::json!({ "name": "web-2" });
        assert_eq!(gone(Some("web"), &["web-2".into(), "web".into()]), alone);
        assert_eq!(gone(None, &[]), alone);
    }

    #[test]
    fn adopting_a_bare_folder_writes_the_placeholder() {
        let tmp = tempfile::tempdir().unwrap();
        let (services, names) = services_for(tmp.path());
        assert!(services.is_some());
        assert!(names.is_empty());
    }

    fn git_in(dir: &Path, args: &[&str]) -> Result<(), String> {
        let out = crate::osproc::command("git")
            .args(args)
            .current_dir(dir)
            .output()
            .map_err(|e| e.to_string())?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
        }
        Ok(())
    }

    fn write_file(path: &Path, contents: &str) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, contents).unwrap();
    }

    fn make_src(root: &Path) {
        write_file(&root.join("package.json"), "{}");
        write_file(&root.join(".next/cache.txt"), "cache");
        write_file(&root.join("website/app/page.tsx"), "export default null");
        write_file(&root.join("website/.next/foo.txt"), "stale");
        write_file(
            &root.join("website/node_modules/somepkg/dist/x.js"),
            "bundled",
        );
    }

    fn run_clone(skip_node_modules: bool) -> tempfile::TempDir {
        let tmp = tempfile::tempdir().unwrap();
        let src = tmp.path().join("src");
        make_src(&src);
        let prune = Prune::of(&src, skip_node_modules);
        cp_clone(&src, &tmp.path().join("dst"), &prune, || ()).unwrap();
        tmp
    }

    fn dst(out: &tempfile::TempDir) -> PathBuf {
        out.path().join("dst")
    }

    #[test]
    fn cp_clone_default_prunes_nested_cache_keeps_sources() {
        let out = run_clone(false);
        let d = dst(&out);
        assert!(d.join("package.json").exists());
        assert!(d.join("website/app/page.tsx").exists());
        assert!(!d.join("website/.next").exists());
        assert!(!d.join("website/.next/foo.txt").exists());
    }

    #[test]
    fn cp_clone_default_keeps_node_modules_opaque() {
        let out = run_clone(false);
        let d = dst(&out);
        assert!(d.join("website/node_modules/somepkg/dist/x.js").exists());
    }

    #[test]
    fn cp_clone_default_prunes_top_level_cache() {
        let out = run_clone(false);
        let d = dst(&out);
        assert!(!d.join(".next").exists());
    }

    #[test]
    fn cp_clone_reinstall_prunes_node_modules_and_nested_cache() {
        let out = run_clone(true);
        let d = dst(&out);
        assert!(d.join("website/app/page.tsx").exists());
        assert!(!d.join("website/node_modules").exists());
        assert!(!d.join("website/.next").exists());
        assert!(!d.join(".next").exists());
    }

    #[cfg(windows)]
    #[test]
    fn a_cloned_entry_keeps_its_junctions_inside_the_destination_project() {
        let tmp = tempfile::tempdir().unwrap();
        let (twin, mirror) = (tmp.path().join("twin"), tmp.path().join("mirror"));
        write_file(&twin.join("packages/pkg/index.js"), "pkg");
        write_file(&twin.join("node_modules/.pnpm/next/index.js"), "next");
        std::fs::create_dir_all(twin.join("apps/web/node_modules")).unwrap();
        crate::fslink::junction(&twin.join("packages/pkg"), &twin.join("node_modules/pkg"))
            .unwrap();
        crate::fslink::junction(
            &twin.join("node_modules/.pnpm/next"),
            &twin.join("apps/web/node_modules/next"),
        )
        .unwrap();
        std::fs::create_dir_all(mirror.join("apps/web")).unwrap();
        let roots = (twin.as_path(), mirror.as_path());
        for entry in ["node_modules", "apps/web/node_modules"] {
            clone_entry(&twin.join(entry), &mirror.join(entry), roots).unwrap();
        }
        let link = |rel: &str| std::fs::read_link(mirror.join(rel)).unwrap();
        assert_eq!(link("node_modules/pkg"), mirror.join("packages/pkg"));
        assert_eq!(
            link("apps/web/node_modules/next"),
            mirror.join("node_modules/.pnpm/next")
        );
    }

    #[test]
    fn duplicate_takes_the_preferred_id_when_free() {
        let tmp = tempfile::tempdir().unwrap();
        let (name, root) =
            next_available_duplicate("lpm-dup-test", tmp.path(), Some("iCTt8J")).unwrap();
        assert_eq!(name, "lpm-dup-test-iCTt8J");
        assert_eq!(root, tmp.path().join("lpm-dup-test-iCTt8J"));
    }

    #[test]
    fn duplicate_falls_back_when_preferred_id_is_taken_or_malformed() {
        let tmp = tempfile::tempdir().unwrap();
        std::fs::create_dir(tmp.path().join("lpm-dup-test-iCTt8J")).unwrap();
        let (taken, _) =
            next_available_duplicate("lpm-dup-test", tmp.path(), Some("iCTt8J")).unwrap();
        assert_ne!(taken, "lpm-dup-test-iCTt8J");
        for bad in ["../etc", "abc", "abc/de", "abcdefg", ""] {
            let (name, _) =
                next_available_duplicate("lpm-dup-test", tmp.path(), Some(bad)).unwrap();
            assert!(is_duplicate_id(name.strip_prefix("lpm-dup-test-").unwrap()));
            assert_ne!(name, format!("lpm-dup-test-{bad}"));
        }
    }

    #[test]
    fn worktree_branch_name_is_a_valid_namespaced_ref() {
        assert_eq!(
            worktree_branch_name("Project name/@{draft}.lock"),
            "lpm/Project-name-draft-lock"
        );
        assert_eq!(worktree_branch_name("---"), "lpm/worktree");
    }

    #[test]
    fn a_move_to_where_the_folder_already_is_is_spotted() {
        assert!(same_path_text("/a/proj/", "/a/proj"));
        assert!(!same_path_text("/a/proj", "/a/proj2"));
        #[cfg(windows)]
        assert!(same_path_text(r"C:\a\proj\", "C:/a/proj"));
    }

    #[test]
    fn only_a_cross_volume_rename_falls_back_to_copying() {
        assert!(crosses_volumes(&std::io::Error::from(
            std::io::ErrorKind::CrossesDevices
        )));
        assert!(!crosses_volumes(&std::io::Error::from(
            std::io::ErrorKind::PermissionDenied
        )));
        #[cfg(unix)]
        assert!(crosses_volumes(&std::io::Error::from_raw_os_error(
            libc::EXDEV
        )));
    }

    fn repository(root: &Path, files: &[&str]) {
        for file in files {
            write_file(&root.join(file), "one");
        }
        for args in [
            &["init", "--quiet", "-b", "main"][..],
            &["config", "user.email", "test@example.com"],
            &["config", "user.name", "Test"],
            &["add", "."],
            &["commit", "--quiet", "-m", "initial"],
        ] {
            git_in(root, args).unwrap();
        }
    }

    #[test]
    fn a_copy_drops_uncommitted_work_and_leaves_the_rest_alone() {
        let tmp = tempfile::tempdir().unwrap();
        let (src, dst) = (tmp.path().join("src"), tmp.path().join("dst"));
        repository(&src, &["edited", "lib/same"]);
        write_file(&src.join("edited"), "two");
        write_file(&src.join("new"), "new");
        cp_clone(&src, &dst, &Prune::of(&src, false), || ()).unwrap();
        #[cfg(target_os = "macos")]
        let id = |path: PathBuf| std::os::unix::fs::MetadataExt::ino(&path.metadata().unwrap());
        #[cfg(target_os = "macos")]
        let before = id(dst.join("lib/same"));

        copy_git::take_in(&dst);
        crate::copy_committed::reset(&dst, std::slice::from_ref(&dst)).unwrap();

        let read = |path: PathBuf| std::fs::read_to_string(path).unwrap();
        assert_eq!(read(dst.join("edited")), "one", "same size, other text");
        assert!(!dst.join("new").exists());
        assert_eq!(
            read(src.join("edited")),
            "two",
            "the original keeps its work"
        );
        #[cfg(target_os = "macos")]
        assert_eq!(id(dst.join("lib/same")), before, "written again");
    }

    #[cfg(unix)]
    #[test]
    fn a_copy_that_cant_be_made_ends_its_fetch_and_leaves_nothing() {
        use std::os::unix::fs::PermissionsExt;
        if unsafe { libc::geteuid() } == 0 {
            return;
        }
        let tmp = tempfile::tempdir().unwrap();
        let src = tmp.path().join("src");
        repository(&src, &["a", "locked/b"]);
        let silent = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}/a.git", silent.local_addr().unwrap());
        for args in [
            &["remote", "add", "origin", &url][..],
            &["update-ref", "refs/remotes/origin/main", "HEAD"],
            &["branch", "--quiet", "--set-upstream-to=origin/main"],
        ] {
            git_in(&src, args).unwrap();
        }
        let lock = |mode| {
            let mode = std::fs::Permissions::from_mode(mode);
            std::fs::set_permissions(src.join("locked"), mode).unwrap();
        };
        let plan = DuplicatePlan {
            src_root: src.to_string_lossy().into_owned(),
            original: "src".into(),
            new_name: "dst".into(),
            new_root: tmp.path().join("dst"),
            runs_scripts: false,
        };
        assert!(copy_pull::begin(&src).is_some(), "there is a fetch to end");

        lock(0o000);
        let started = std::time::Instant::now();
        let made = copy_and_fetch(&plan, true, false, true);
        lock(0o755);
        assert!(made.is_err());
        assert!(!plan.new_root.exists());
        assert!(started.elapsed() < std::time::Duration::from_secs(10));
    }

    #[test]
    fn linked_worktree_create_and_remove_manages_branch() {
        let temp = tempfile::tempdir().unwrap();
        let repository = temp.path().join("repository");
        let worktree = temp.path().join("worktree");
        std::fs::create_dir_all(&repository).unwrap();
        git_in(&repository, &["init", "--quiet"]).unwrap();
        git_in(&repository, &["config", "user.email", "test@example.com"]).unwrap();
        git_in(&repository, &["config", "user.name", "Test"]).unwrap();
        write_file(&repository.join("README.md"), "test");
        git_in(&repository, &["add", "README.md"]).unwrap();
        git_in(&repository, &["commit", "--quiet", "-m", "initial"]).unwrap();

        let branch = worktree_branch_name("repository-test123");
        ensure_worktree_source(&repository).unwrap();
        let nested = repository.join("nested");
        std::fs::create_dir(&nested).unwrap();
        assert!(ensure_worktree_source(&nested)
            .unwrap_err()
            .contains("repository root"));
        create_linked_worktree(&repository, &worktree, &branch, "HEAD").unwrap();

        assert!(worktree.join(".git").is_file());
        let current = Command::new("git")
            .arg("-C")
            .arg(&worktree)
            .args(["branch", "--show-current"])
            .output()
            .unwrap();
        assert_eq!(String::from_utf8_lossy(&current.stdout).trim(), branch);

        remove_linked_worktree(&repository, &worktree, Some(&branch)).unwrap();
        assert!(!worktree.exists());
        let branch_exists = Command::new("git")
            .arg("-C")
            .arg(&repository)
            .args(["show-ref", "--verify", "--quiet"])
            .arg(format!("refs/heads/{branch}"))
            .status()
            .unwrap();
        assert!(!branch_exists.success());
    }

    #[test]
    fn a_worktree_starts_at_the_picked_branch_without_tracking_it() {
        let temp = tempfile::tempdir().unwrap();
        let repository = temp.path().join("repository");
        std::fs::create_dir_all(&repository).unwrap();
        git_in(&repository, &["init", "--quiet", "-b", "main"]).unwrap();
        git_in(&repository, &["config", "user.email", "test@example.com"]).unwrap();
        git_in(&repository, &["config", "user.name", "Test"]).unwrap();
        write_file(&repository.join("a.txt"), "a");
        git_in(&repository, &["add", "."]).unwrap();
        git_in(&repository, &["commit", "--quiet", "-m", "one"]).unwrap();
        let url = repository.to_string_lossy().into_owned();
        git_in(&repository, &["remote", "add", "origin", &url]).unwrap();
        git_in(
            &repository,
            &["update-ref", "refs/remotes/origin/main", "main"],
        )
        .unwrap();
        git_in(&repository, &["checkout", "--quiet", "--orphan", "fresh"]).unwrap();
        assert!(ensure_worktree_source(&repository).is_err());

        for (from, name) in [("main", "wt-a"), ("origin/main", "wt-b")] {
            let start = worktree_start::commit(&repository, Some(from)).unwrap();
            let worktree = temp.path().join(name);
            create_linked_worktree(&repository, &worktree, name, &start).unwrap();
            assert!(worktree.join("a.txt").is_file());
            assert!(git_in(&worktree, &["rev-parse", "--verify", "@{upstream}"]).is_err());
        }
    }
}
