// Config export/import — port of desktop/transfer.go.
//
// ExportConfig writes a tar.gz of the portable subset of ~/.lpm (projects/,
// zdotdir/, a few top-level files, sanitized settings.json), and what its tick boxes
// add (transfer/extras.rs). Notes (encrypted db + blobs) are deliberately EXCLUDED. PreviewImport (transfer/preview.rs) reads
// an archive and changes nothing; ImportConfig snapshots the current config to
// ~/.lpm.backup-<ts> first, then merges the archive in: projects, templates and
// folders that exist already are replaced only when named (kept ones reported as
// skipped); top-level files always clobber; settings.json always merges
// (preserving per-machine keys).
use crate::rt::AppHandle;
use crate::{config, fsperm};
use serde::Serialize;
use serde_json::{Map, Value};
use std::collections::HashSet;
use std::path::{Component, Path, PathBuf};
use std::time::{Duration, UNIX_EPOCH};
use tauri::Emitter;

pub mod extras;
mod extras_todos;
pub mod locate;
pub mod preview;

// The top-level files, per-machine settings keys, and exported dirs all come from
// syncsurface.rs, the single manifest shared with peersync.rs so the two surfaces
// can't drift.
use crate::syncsurface::{
    export_global_dirs, export_top_level_files, sync_global_dirs, sync_global_files,
    PER_MACHINE_KEYS,
};

// Hardening Go lacks: bound extraction so a crafted archive can't exhaust disk.
const MAX_ENTRY_BYTES: u64 = 256 * 1024 * 1024;
const MAX_TOTAL_BYTES: u64 = 512 * 1024 * 1024;
// Newest pre-mutation snapshots kept; older `~/.lpm.backup-*` dirs are pruned so
// they don't accumulate without bound.
const BACKUP_KEEP: usize = 10;
const PROJECTS: &str = "projects";
const TEMPLATES: &str = "templates";

#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct ImportReport {
    pub imported: Vec<String>,
    pub skipped: Vec<String>,
    pub missing_roots: Vec<MissingRoot>,
    pub missing_tools: Vec<String>,
    pub backup_path: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub unportable: Vec<String>,
    /// What couldn't be brought in, each with why.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub failed: Vec<String>,
}

impl ImportReport {
    fn note(&mut self, what: Option<String>, done: Result<(), String>) {
        let Some(what) = what else { return };
        match done {
            Ok(()) => self.imported.push(what),
            Err(why) => self.failed.push(format!("{what}: {why}")),
        }
    }
}

#[derive(Serialize, Default)]
pub struct MissingRoot {
    pub project: String,
    pub root: String,
}

// ---- export ----------------------------------------------------------------

#[tauri::command]
pub async fn export_config(app: AppHandle, extras: extras::Extras) -> Result<String, String> {
    use tauri_plugin_dialog::DialogExt;
    let Some(dir) = crate::files::pick_path(app, |app| {
        app.dialog()
            .file()
            .set_title("Choose export folder")
            .blocking_pick_folder()
    })
    .await?
    else {
        return Ok(String::new());
    };
    let filename = format!(
        "lpm-config-{}-{}.tar.gz",
        config::sanitize_host(&config::hostname_or_mac()),
        chrono::Local::now().format("%Y%m%d-%H%M%S")
    );
    let path = dir.join(filename);
    match build_archive(&path, extras) {
        Ok(()) => Ok(path.to_string_lossy().into_owned()),
        Err(e) => {
            let _ = std::fs::remove_file(&path);
            Err(e)
        }
    }
}

fn build_archive(path: &Path, extras: extras::Extras) -> Result<(), String> {
    let file = std::fs::File::create(path).map_err(|e| e.to_string())?;
    let gz = flate2::write::GzEncoder::new(file, flate2::Compression::default());
    let mut tw = tar::Builder::new(gz);
    tw.follow_symlinks(false); // archive symlinks as links (dropped on extract), never follow

    let root = config::lpm_dir();

    let projects = config::projects_dir();
    if projects.is_dir() {
        tw.append_dir_all(PROJECTS, &projects)
            .map_err(|e| e.to_string())?;
    }
    // A project can take its actions from a template, so they travel together.
    let templates = config::templates_dir();
    if templates.is_dir() {
        tw.append_dir_all(TEMPLATES, &templates)
            .map_err(|e| e.to_string())?;
    }
    for dir in export_global_dirs() {
        let p = root.join(dir);
        if p.is_dir() {
            tw.append_dir_all(dir, &p).map_err(|e| e.to_string())?;
        }
    }
    for name in export_top_level_files() {
        let p = root.join(name);
        if p.is_file() {
            tw.append_path_with_name(&p, name)
                .map_err(|e| e.to_string())?;
        }
    }
    // Not in TOP_LEVEL_FILES: import merges accounts by id instead of clobbering.
    let accounts = config::accounts_path();
    if accounts.is_file() {
        tw.append_path_with_name(&accounts, "accounts.json")
            .map_err(|e| e.to_string())?;
    }
    let codex_accounts = crate::codex_accounts::registry_path();
    if codex_accounts.is_file() {
        tw.append_path_with_name(&codex_accounts, crate::codex_accounts::REGISTRY)
            .map_err(|e| e.to_string())?;
    }
    if let Some(data) = sanitized_settings()? {
        extras::append_bytes(&mut tw, "settings.json", &data)?;
    }
    extras::append(&mut tw, &root, extras)?;

    let gz = tw.into_inner().map_err(|e| e.to_string())?; // finish tar
    let file = gz.finish().map_err(|e| e.to_string())?; // finish gzip
    file.sync_all().ok();
    Ok(())
}

/// settings.json with per-machine keys stripped, 2-space JSON. None if absent.
fn sanitized_settings() -> Result<Option<Vec<u8>>, String> {
    let data = match std::fs::read(config::settings_path()) {
        Ok(d) => d,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(e) => return Err(e.to_string()),
    };
    let mut raw: Map<String, Value> = serde_json::from_slice(&data).map_err(|e| e.to_string())?;
    for k in PER_MACHINE_KEYS {
        raw.remove(k);
    }
    let out = serde_json::to_string_pretty(&Value::Object(raw)).map_err(|e| e.to_string())?;
    Ok(Some(out.into_bytes()))
}

// ---- import ----------------------------------------------------------------

/// Brings in the archive at `path`. What exists already is replaced only when
/// its id (preview.rs) is in `replace`.
#[tauri::command]
pub async fn import_config(
    app: AppHandle,
    path: String,
    replace: Vec<String>,
) -> Result<ImportReport, String> {
    let (tmp, unportable) = open_archive(Path::new(&path))?;
    let backup = snapshot_backup().map_err(|e| format!("snapshot existing config: {e}"))?;

    let mut report = ImportReport {
        backup_path: backup,
        unportable,
        ..Default::default()
    };
    apply_import(tmp.path(), &replace.into_iter().collect(), &mut report)?;
    extras::import(&app, tmp.path(), &config::lpm_dir(), &mut report);
    let (roots, tools) = detect_import_issues();
    report.missing_roots = roots;
    report.missing_tools = tools;

    let _ = app.emit("projects-changed", ());
    let _ = app.emit("templates-changed", ());
    let _ = app.emit("config-imported", ());
    crate::commands_real::settings_saved(&config::load_settings());
    Ok(report)
}

/// The archive unpacked into a folder of its own, and what it holds that this
/// platform can't name.
fn open_archive(archive: &Path) -> Result<(tempfile::TempDir, Vec<String>), String> {
    let tmp = tempfile::Builder::new()
        .prefix("lpm-import-")
        .tempdir()
        .map_err(|e| e.to_string())?;
    let unportable =
        extract_tar_gz(archive, tmp.path()).map_err(|e| format!("extract archive: {e}"))?;
    let valid = std::iter::once("projects")
        .chain(std::iter::once("settings.json"))
        .chain(export_top_level_files())
        .any(|n| tmp.path().join(n).exists());
    if !valid {
        return Err("archive does not contain an lpm config".into());
    }
    Ok((tmp, unportable))
}

/// Unpack `src` into `dst`. Returns the entries left out because this platform
/// can't name them, each given once by its path up to the offending name.
fn extract_tar_gz(src: &Path, dst: &Path) -> Result<Vec<String>, String> {
    let f = std::fs::File::open(src).map_err(|e| e.to_string())?;
    let gz = flate2::read::GzDecoder::new(f);
    let mut ar = tar::Archive::new(gz);
    let mut total: u64 = 0;
    let mut unportable: Vec<String> = Vec::new();
    for entry in ar.entries().map_err(|e| e.to_string())? {
        let mut entry = entry.map_err(|e| e.to_string())?;
        let raw = entry.path().map_err(|e| e.to_string())?.into_owned();
        let rel = match safe_relative(&raw) {
            Some(r) if !r.as_os_str().is_empty() => r,
            Some(_) => continue, // "." / empty
            None => return Err(format!("unsafe archive entry {:?}", raw.to_string_lossy())),
        };
        if let Some(part) = unportable_part(&rel) {
            let shown = part.to_string_lossy().replace('\\', "/");
            if !unportable.contains(&shown) {
                unportable.push(shown);
            }
            continue;
        }
        let target = dst.join(&rel);
        let mode = entry.header().mode().unwrap_or(0o644) & 0o777;
        match entry.header().entry_type() {
            tar::EntryType::Directory => {
                fsperm::dir_mode(std::fs::DirBuilder::new().recursive(true), mode)
                    .create(&target)
                    .map_err(|e| e.to_string())?;
            }
            tar::EntryType::Regular => {
                let size = entry.header().size().unwrap_or(0);
                if size > MAX_ENTRY_BYTES {
                    return Err("archive entry too large".into());
                }
                total += size;
                if total > MAX_TOTAL_BYTES {
                    return Err("archive too large".into());
                }
                if let Some(p) = target.parent() {
                    std::fs::create_dir_all(p).map_err(|e| e.to_string())?;
                }
                let mut out = fsperm::open_mode(
                    std::fs::OpenOptions::new()
                        .create(true)
                        .write(true)
                        .truncate(true),
                    mode,
                )
                .open(&target)
                .map_err(|e| e.to_string())?;
                std::io::copy(&mut entry, &mut out).map_err(|e| e.to_string())?;
                if let Ok(secs) = entry.header().mtime() {
                    let _ = out.set_modified(UNIX_EPOCH + Duration::from_secs(secs));
                }
            }
            _ => {} // symlinks / hardlinks / special: silently ignored (matches Go)
        }
    }
    Ok(unportable)
}

/// Lexical safety: returns the normalized relative path, or None if the entry
/// is absolute or escapes via `..`. CurDir segments are dropped.
fn safe_relative(name: &Path) -> Option<PathBuf> {
    let mut rel = PathBuf::new();
    for comp in name.components() {
        match comp {
            Component::Normal(s) => rel.push(s),
            Component::CurDir => {}
            _ => return None, // ParentDir / RootDir / Prefix
        }
    }
    Some(rel)
}

/// `rel` up to its first name this platform can't hold, if it has one: a Mac
/// project may be called "Client: Site", and on Windows the ':' would write
/// into an alternate stream of another file.
fn unportable_part(rel: &Path) -> Option<PathBuf> {
    let mut part = PathBuf::new();
    for name in rel.iter() {
        part.push(name);
        if !crate::fsname::is_portable(&name.to_string_lossy()) {
            return Some(part);
        }
    }
    None
}

/// Snapshot the whole ~/.lpm tree to a timestamped `~/.lpm.backup-<ts>` sibling,
/// returning the backup path. Config import takes it before merging an archive in.
pub(crate) fn snapshot_backup() -> Result<String, String> {
    let backup = backup_path();
    snapshot_lpm(&config::lpm_dir(), Path::new(&backup))?;
    prune_backups(BACKUP_KEEP);
    Ok(backup)
}

/// Snapshot only what peer config sync can overwrite — projects, templates and the
/// synced global files and dirs — to a `~/.lpm.backup-<ts>` sibling before a sync
/// applies anything. A whole-tree snapshot would also copy the SSH-project mirrors
/// under ~/.lpm/sync on every run, which can be gigabytes.
pub(crate) fn snapshot_sync_backup() -> Result<String, String> {
    let backup = backup_path();
    snapshot_sync_surface(&config::lpm_dir(), Path::new(&backup))?;
    crate::skillsync::back_up(&Path::new(&backup).join("skills"))?;
    crate::skillsync_kept::back_up(&Path::new(&backup).join("kept-skills"))?;
    crate::skillsync_shared::back_up(&Path::new(&backup).join("shared-skills"))?;
    prune_backups(BACKUP_KEEP);
    Ok(backup)
}

fn backup_path() -> String {
    unused_path(format!(
        "{}.backup-{}",
        config::lpm_dir().to_string_lossy(),
        chrono::Local::now().format("%Y%m%d-%H%M%S")
    ))
}

/// `base`, or `base-1`, `base-2`, … when taken. A sync sent in batches backs up
/// once per batch, often within one second, and a later batch's snapshot must not
/// overwrite the copy an earlier one took before it changed anything. The suffix
/// still sorts after `base` and before the next second, so pruning stays in order.
fn unused_path(base: String) -> String {
    if !Path::new(&base).exists() {
        return base;
    }
    (1..)
        .map(|n| format!("{base}-{n}"))
        .find(|p| !Path::new(p).exists())
        .unwrap_or(base)
}

fn snapshot_sync_surface(src: &Path, dst: &Path) -> Result<(), String> {
    let mode = std::fs::metadata(src)
        .map(|m| fsperm::mode(&m))
        .unwrap_or(0o755);
    mkdir_mode(dst, mode)?;
    for name in ["projects", "templates"]
        .into_iter()
        .chain(sync_global_dirs())
    {
        let sp = src.join(name);
        match std::fs::symlink_metadata(&sp) {
            Ok(meta) if meta.is_dir() => copy_tree(&sp, &dst.join(name), fsperm::mode(&meta))?,
            _ => {}
        }
    }
    for name in sync_global_files() {
        let sp = src.join(name);
        match std::fs::symlink_metadata(&sp) {
            Ok(meta) if meta.is_file() => copy_file(&sp, &dst.join(name), fsperm::mode(&meta))?,
            _ => {}
        }
    }
    Ok(())
}

/// Keep only the newest `keep` `~/.lpm.backup-*` snapshots, deleting older ones.
/// The suffix is a zero-padded timestamp, so lexical name order is chronological.
/// Best-effort: a prune failure must never fail the sync/import that just took
/// the backup, and only exact `.lpm.backup-*` siblings are ever touched.
fn prune_backups(keep: usize) {
    let lpm = config::lpm_dir();
    let (Some(parent), Some(base)) = (lpm.parent(), lpm.file_name().and_then(|s| s.to_str()))
    else {
        return;
    };
    let prefix = format!("{base}.backup-");
    let Ok(entries) = std::fs::read_dir(parent) else {
        return;
    };
    let mut backups: Vec<PathBuf> = entries
        .flatten()
        .map(|e| e.path())
        .filter(|p| {
            p.is_dir()
                && p.file_name()
                    .and_then(|s| s.to_str())
                    .is_some_and(|n| n.starts_with(&prefix))
        })
        .collect();
    if backups.len() <= keep {
        return;
    }
    backups.sort();
    let remove = backups.len() - keep;
    for p in backups.into_iter().take(remove) {
        let _ = std::fs::remove_dir_all(&p);
    }
}

/// A lock file the running app holds. Windows locks are mandatory, so reading
/// one fails, and the empty file has nothing worth restoring anyway.
fn is_held_lock(name: &str) -> bool {
    cfg!(windows) && name.ends_with(".lock")
}

pub(crate) fn snapshot_lpm(src: &Path, dst: &Path) -> Result<(), String> {
    let info = match std::fs::metadata(src) {
        Ok(i) => i,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(()),
        Err(e) => return Err(e.to_string()),
    };
    mkdir_mode(dst, fsperm::mode(&info))?;
    for entry in std::fs::read_dir(src).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let name = entry.file_name();
        let name_str = name.to_string_lossy();
        // Skip live sockets and pairing credentials: peer.json holds raw device
        // tokens, and no snapshot_backup caller (peer sync, config import) ever
        // mutates or restores pairing state, so it must not land in a timestamped
        // backup dir where a stale copy would leak indefinite peer access. The
        // built-in Tailscale keys are skipped for the same reason, and because a
        // restored copy would put two devices on one tailnet identity. The synced
        // keys folder stays out too: only a sync changes it, and that takes its own
        // backup, so a copy here would just be a credential left lying around.
        if name_str == "lpm.sock"
            || name_str.ends_with(".sock")
            || name_str == "peer.json"
            // Account logins: on Linux and Windows Claude Code keeps them as
            // plain files inside these dirs.
            || name_str == "claude-accounts"
            || name_str == crate::synckeys::DIR
            || crate::tailnet::STATE_DIRS.contains(&name_str.as_ref())
            || is_held_lock(&name_str)
        {
            continue;
        }
        let sp = entry.path();
        let dp = dst.join(&name);
        let meta = std::fs::symlink_metadata(&sp).map_err(|e| e.to_string())?;
        if meta.file_type().is_symlink() {
            continue; // top-level symlinks skipped (Go: !IsDir && !IsRegular)
        } else if meta.is_dir() {
            copy_tree(&sp, &dp, fsperm::mode(&meta))?;
        } else if meta.is_file() {
            copy_file(&sp, &dp, fsperm::mode(&meta))?;
        }
    }
    Ok(())
}

fn apply_import(
    tmp: &Path,
    replace: &HashSet<String>,
    report: &mut ImportReport,
) -> Result<(), String> {
    let dst = config::lpm_dir();
    std::fs::create_dir_all(&dst).map_err(|e| e.to_string())?;

    import_ymls(
        &tmp.join(PROJECTS),
        &config::projects_dir(),
        PROJECTS,
        replace,
        report,
    )?;
    import_ymls(
        &tmp.join(TEMPLATES),
        &config::templates_dir(),
        TEMPLATES,
        replace,
        report,
    )?;

    // Top-level files: always clobber (`replace` ignored).
    for n in export_top_level_files() {
        let src = tmp.join(n);
        if src.is_file() {
            copy_file(&src, &dst.join(n), 0o644)?;
        }
    }

    // settings.json: always merge (preserving per-machine keys).
    let settings_src = tmp.join("settings.json");
    if settings_src.is_file() {
        merge_settings_file(&settings_src, &config::settings_path())?;
    }

    // accounts.json: merge by id (incoming wins) so imported pinned projects
    // resolve without dropping this machine's existing accounts.
    let accounts_src = tmp.join("accounts.json");
    if accounts_src.is_file() {
        merge_accounts_file(&accounts_src)?;
    }
    crate::codex_accounts::import(&tmp.join(crate::codex_accounts::REGISTRY))?;

    import_dirs(tmp, &dst, replace, report)
}

/// The exported folders (zdotdir, scripts): copied when absent, or when named in
/// `replace`, which replaces the whole tree.
fn import_dirs(
    tmp: &Path,
    dst: &Path,
    replace: &HashSet<String>,
    report: &mut ImportReport,
) -> Result<(), String> {
    for dir in export_global_dirs() {
        let src = tmp.join(dir);
        if !src.is_dir() {
            continue;
        }
        let dst_dir = dst.join(dir);
        if dst_dir.exists() {
            if !replace.contains(dir) {
                if !preview::same_tree(&src, &dst_dir) {
                    report.skipped.push(shown_name(dir, dir));
                }
                continue;
            }
            std::fs::remove_dir_all(&dst_dir).map_err(|e| e.to_string())?;
        }
        let mode = fsperm::mode(&std::fs::metadata(&src).map_err(|e| e.to_string())?);
        copy_tree(&src, &dst_dir, mode)?;
        report.imported.push(shown_name(dir, dir));
    }
    Ok(())
}

/// The `.yml` files directly in `dir`, by name.
fn yml_files(dir: &Path) -> Vec<String> {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut names: Vec<String> = entries
        .flatten()
        .filter(|e| {
            e.path().extension().and_then(|x| x.to_str()) == Some("yml") && e.path().is_file()
        })
        .filter_map(|e| e.file_name().to_str().map(String::from))
        .collect();
    names.sort();
    names
}

/// What the report calls `name`, which came from the archive's `section`.
fn shown_name(section: &str, name: &str) -> String {
    match section {
        PROJECTS => name.to_string(),
        TEMPLATES => format!("{name} (template)"),
        _ => format!("{name} (folder)"),
    }
}

/// Copy every `.yml` in `src` to `dst`. One that is there already is skipped, and
/// reported so, unless its id, `section/name`, is in `replace`.
fn import_ymls(
    src: &Path,
    dst: &Path,
    section: &str,
    replace: &HashSet<String>,
    report: &mut ImportReport,
) -> Result<(), String> {
    if !src.is_dir() {
        return Ok(());
    }
    std::fs::create_dir_all(dst).map_err(|e| e.to_string())?;
    for file in yml_files(src) {
        let name = file.trim_end_matches(".yml");
        let shown = shown_name(section, name);
        let dst_file = dst.join(&file);
        if dst_file.exists() && !replace.contains(&preview::item_id(section, name)) {
            report.skipped.push(shown);
            continue;
        }
        copy_file(&src.join(&file), &dst_file, 0o644)?;
        report.imported.push(shown);
    }
    Ok(())
}

fn merge_accounts_file(src: &Path) -> Result<(), String> {
    let incoming: Value = serde_json::from_slice(&std::fs::read(src).map_err(|e| e.to_string())?)
        .map_err(|e| e.to_string())?;
    let current = config::load_claude_accounts();
    let mut merged: Vec<Value> = current
        .get("accounts")
        .and_then(Value::as_array)
        .cloned()
        .unwrap_or_default();
    if let Some(list) = incoming.get("accounts").and_then(Value::as_array) {
        for acc in list {
            let Some(id) = acc.get("id").and_then(Value::as_str) else {
                continue;
            };
            match merged
                .iter_mut()
                .find(|a| a.get("id").and_then(Value::as_str) == Some(id))
            {
                Some(existing) => *existing = acc.clone(),
                None => merged.push(acc.clone()),
            }
        }
    }
    config::save_claude_accounts(&serde_json::json!({ "accounts": merged }))
}

fn merge_settings_file(src: &Path, dst: &Path) -> Result<(), String> {
    let incoming = std::fs::read(src).map_err(|e| e.to_string())?;
    let current = std::fs::read(dst).unwrap_or_default();
    let merged = merge_settings_bytes(&incoming, &current)?;
    write_mode(dst, &merged, 0o644)
}

/// Merge settings.json bytes: every incoming key wins, except the per-machine keys
/// which keep their existing local values. Shared by config import and peer sync.
pub(crate) fn merge_settings_bytes(incoming: &[u8], current: &[u8]) -> Result<Vec<u8>, String> {
    let incoming: Map<String, Value> =
        serde_json::from_slice(incoming).map_err(|e| e.to_string())?;
    let mut current: Map<String, Value> = if current.is_empty() {
        Map::new()
    } else {
        serde_json::from_slice(current).unwrap_or_default()
    };
    let keep: Vec<(String, Value)> = PER_MACHINE_KEYS
        .iter()
        .filter_map(|k| current.get(*k).map(|v| (k.to_string(), v.clone())))
        .collect();
    for (k, v) in incoming {
        current.insert(k, v); // incoming wins
    }
    for (k, v) in keep {
        current.insert(k, v); // per-machine values re-applied last
    }
    serde_json::to_string_pretty(&Value::Object(current))
        .map(String::into_bytes)
        .map_err(|e| e.to_string())
}

/// Advisory lists for the import report: local projects whose root is gone, and
/// referenced command tools missing from PATH. Never blocks import.
fn detect_import_issues() -> (Vec<MissingRoot>, Vec<String>) {
    let missing_roots = locate::missing()
        .into_iter()
        .map(|(project, root)| MissingRoot {
            project,
            root: config::collapse_home(&root),
        })
        .collect();
    let mut missing_tools = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();

    for name in config::project_names() {
        for cmd in config::project_cmd_strings(&name) {
            if let Some(tool) = program_token(&cmd) {
                if tool.contains(std::path::is_separator) || !seen.insert(tool.clone()) {
                    continue;
                }
                if !crate::sys::which(&tool) {
                    missing_tools.push(tool);
                }
            }
        }
    }
    missing_tools.sort();
    (missing_roots, missing_tools)
}

/// Words the shell answers itself, so there is no program to look for.
const SHELL_WORDS: &[&str] = &[
    ".", ":", "[", "[[", "!", "alias", "autoload", "builtin", "case", "cd", "command", "declare",
    "echo", "emulate", "eval", "exec", "exit", "export", "false", "for", "function", "if", "local",
    "popd", "printf", "pushd", "pwd", "read", "return", "set", "setopt", "shift", "shopt",
    "source", "test", "time", "trap", "true", "type", "typeset", "ulimit", "umask", "unalias",
    "unset", "until", "wait", "while",
];

/// The program a command starts with, past any `VAR=val`, or None when it starts with the shell's own
/// syntax: a word of its own, a group, a comment, a quote or a variable.
fn program_token(cmd: &str) -> Option<String> {
    let first = cmd.split_whitespace().find(|f| !f.contains('='))?;
    let syntax = first.starts_with(['#', '(', '{', '"', '\'', '`', '$', '<', '>']);
    (!syntax && !SHELL_WORDS.contains(&first)).then(|| first.to_string())
}

// ---- fs helpers (port of duplicate.go copyFile/copyTree) --------------------

fn copy_file(src: &Path, dst: &Path, mode: u32) -> Result<(), String> {
    let data = std::fs::read(src).map_err(|e| e.to_string())?;
    write_mode(dst, &data, mode & 0o777)
}

/// Atomic write preserving an existing file's mode, else creating at `mode` — the
/// same semantics the old `OpenOptions::mode()` had (mode applies on create only).
fn write_mode(dst: &Path, data: &[u8], mode: u32) -> Result<(), String> {
    crate::fsatomic::write(dst, data, crate::fsatomic::Mode::Preserve(mode))
        .map_err(|e| e.to_string())
}

fn copy_tree(src: &Path, dst: &Path, mode: u32) -> Result<(), String> {
    mkdir_mode(dst, mode)?;
    for entry in std::fs::read_dir(src).map_err(|e| e.to_string())? {
        let entry = entry.map_err(|e| e.to_string())?;
        let sp = entry.path();
        let dp = dst.join(entry.file_name());
        let meta = std::fs::symlink_metadata(&sp).map_err(|e| e.to_string())?;
        if meta.file_type().is_symlink() {
            crate::fslink::copy_link(&sp, &dp, None).map_err(|e| e.to_string())?;
        } else if meta.is_dir() {
            copy_tree(&sp, &dp, fsperm::mode(&meta))?;
        } else {
            copy_file(&sp, &dp, fsperm::mode(&meta))?;
        }
    }
    Ok(())
}

fn mkdir_mode(dir: &Path, mode: u32) -> Result<(), String> {
    fsperm::dir_mode(std::fs::DirBuilder::new().recursive(true), mode & 0o777)
        .create(dir)
        .map_err(|e| e.to_string())
}

fn now_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(windows)]
    #[test]
    fn a_snapshot_skips_the_lock_files_the_app_holds() {
        let tmp = tempfile::tempdir().unwrap();
        let (src, dst) = (tmp.path().join("lpm"), tmp.path().join("backup"));
        std::fs::create_dir_all(src.join("projects")).unwrap();
        std::fs::write(src.join("settings.json"), "{}").unwrap();
        std::fs::write(src.join("projects/app.yml"), "name: app\n").unwrap();
        let lock = std::fs::OpenOptions::new()
            .create(true)
            .truncate(false)
            .write(true)
            .open(src.join("send-later.lock"))
            .unwrap();
        assert!(fsperm::try_lock_exclusive(&lock).unwrap());
        snapshot_lpm(&src, &dst).unwrap();
        assert_eq!(
            std::fs::read_to_string(dst.join("settings.json")).unwrap(),
            "{}"
        );
        assert!(dst.join("projects/app.yml").is_file());
        assert!(!dst.join("send-later.lock").exists());
    }

    #[test]
    fn a_snapshot_leaves_the_tailnet_keys_behind() {
        let tmp = tempfile::tempdir().unwrap();
        let (src, dst) = (tmp.path().join("lpm"), tmp.path().join("backup"));
        for dir in crate::tailnet::STATE_DIRS {
            std::fs::create_dir_all(src.join(dir)).unwrap();
            std::fs::write(src.join(dir).join("tailscaled.state"), "{}").unwrap();
        }
        std::fs::write(src.join("tailnet.json"), "{}").unwrap();
        snapshot_lpm(&src, &dst).unwrap();
        for dir in crate::tailnet::STATE_DIRS {
            assert!(!dst.join(dir).exists(), "{dir} was copied");
        }
        assert!(dst.join("tailnet.json").is_file());
    }

    #[test]
    fn keys_are_backed_up_only_before_a_sync_that_can_overwrite_them() {
        let tmp = tempfile::tempdir().unwrap();
        let src = tmp.path().join("lpm");
        crate::synckeys::make_private(&src).unwrap();
        std::fs::write(src.join("keys/play.json"), "{}").unwrap();

        let whole = tmp.path().join("whole");
        snapshot_lpm(&src, &whole).unwrap();
        assert!(!whole.join("keys").exists());

        let sync = tmp.path().join("sync");
        snapshot_sync_surface(&src, &sync).unwrap();
        assert!(sync.join("keys/play.json").is_file());
        #[cfg(unix)]
        assert_eq!(
            fsperm::mode(&std::fs::metadata(sync.join("keys")).unwrap()) & 0o777,
            0o700
        );
    }

    #[test]
    fn a_sync_backup_holds_only_what_sync_can_overwrite() {
        let tmp = tempfile::tempdir().unwrap();
        let (src, dst) = (tmp.path().join("lpm"), tmp.path().join("backup"));
        for (rel, body) in [
            ("projects/app.yml", "name: app\n"),
            ("templates/base.yml", "services: {}\n"),
            ("memory/app/notes.md", "# Notes\n"),
            ("zdotdir/.zshrc", "export A=1\n"),
            ("settings.json", "{}"),
            ("global.yml", "x: 1\n"),
            ("sync/app/node_modules/pkg/index.js", "x"),
            ("message-history.db", "x"),
            ("groups.json", "{}"),
        ] {
            let p = src.join(rel);
            std::fs::create_dir_all(p.parent().unwrap()).unwrap();
            std::fs::write(p, body).unwrap();
        }
        snapshot_sync_surface(&src, &dst).unwrap();
        for rel in [
            "projects/app.yml",
            "templates/base.yml",
            "memory/app/notes.md",
            "zdotdir/.zshrc",
            "settings.json",
            "global.yml",
        ] {
            assert!(dst.join(rel).is_file(), "{rel} missing");
        }
        for rel in ["sync", "message-history.db", "groups.json"] {
            assert!(!dst.join(rel).exists(), "{rel} copied");
        }
    }

    #[test]
    fn a_second_backup_in_the_same_second_gets_its_own_dir() {
        let tmp = tempfile::tempdir().unwrap();
        let base = tmp.path().join(".lpm.backup-20261010-101500");
        let base_str = base.to_string_lossy().into_owned();
        assert_eq!(unused_path(base_str.clone()), base_str);
        std::fs::create_dir_all(&base).unwrap();
        assert_eq!(unused_path(base_str.clone()), format!("{base_str}-1"));
        std::fs::create_dir_all(format!("{base_str}-1")).unwrap();
        assert_eq!(unused_path(base_str.clone()), format!("{base_str}-2"));
        let mut names = vec![
            ".lpm.backup-20261010-101501".to_string(),
            ".lpm.backup-20261010-101500-1".to_string(),
            ".lpm.backup-20261010-101500".to_string(),
        ];
        names.sort();
        assert_eq!(
            names,
            [
                ".lpm.backup-20261010-101500",
                ".lpm.backup-20261010-101500-1",
                ".lpm.backup-20261010-101501",
            ]
        );
    }

    #[test]
    fn safe_relative_blocks_traversal() {
        assert_eq!(
            safe_relative(Path::new("projects/a.yml")),
            Some(PathBuf::from("projects/a.yml"))
        );
        assert_eq!(safe_relative(Path::new("./x")), Some(PathBuf::from("x")));
        assert_eq!(safe_relative(Path::new(".")), Some(PathBuf::new())); // empty -> skipped by caller
        assert_eq!(safe_relative(Path::new("../etc/passwd")), None);
        assert_eq!(safe_relative(Path::new("/abs/path")), None);
        assert_eq!(safe_relative(Path::new("a/../../b")), None);
    }

    #[test]
    fn a_name_is_unportable_only_where_the_platform_refuses_it() {
        assert_eq!(unportable_part(Path::new("projects/a.yml")), None);
        let colon = Path::new("projects/Client: Site.yml");
        let nested = Path::new("zdotdir/a?b/c");
        if cfg!(windows) {
            assert_eq!(unportable_part(colon), Some(colon.to_path_buf()));
            assert_eq!(unportable_part(nested), Some(PathBuf::from("zdotdir/a?b")));
        } else {
            assert_eq!(unportable_part(colon), None);
            assert_eq!(unportable_part(nested), None);
        }
    }

    fn write_archive(path: &Path, entries: &[(&str, &[u8])]) {
        let f = std::fs::File::create(path).unwrap();
        let gz = flate2::write::GzEncoder::new(f, flate2::Compression::default());
        let mut tw = tar::Builder::new(gz);
        for (name, body) in entries {
            let mut h = tar::Header::new_gnu();
            h.set_mode(0o644);
            h.set_size(body.len() as u64);
            h.set_mtime(0);
            tw.append_data(&mut h, name, *body).unwrap();
        }
        tw.into_inner().unwrap().finish().unwrap();
    }

    #[test]
    fn extract_roundtrip() {
        let dir = tempfile::tempdir().unwrap();
        let archive = dir.path().join("c.tar.gz");
        write_archive(
            &archive,
            &[("global.yml", b"root: ~/x"), ("projects/a.yml", b"hi")],
        );
        let out = dir.path().join("extracted");
        std::fs::create_dir_all(&out).unwrap();
        assert!(extract_tar_gz(&archive, &out).unwrap().is_empty());
        assert_eq!(
            std::fs::read_to_string(out.join("global.yml")).unwrap(),
            "root: ~/x"
        );
        assert_eq!(
            std::fs::read_to_string(out.join("projects/a.yml")).unwrap(),
            "hi"
        ); // nested dir created
    }

    #[test]
    fn an_unportable_name_is_left_out_without_failing_the_rest() {
        let dir = tempfile::tempdir().unwrap();
        let archive = dir.path().join("c.tar.gz");
        write_archive(
            &archive,
            &[
                ("projects/Client: Site.yml", b"colon"),
                ("projects/a.yml", b"hi"),
                ("zdotdir/bad:dir/x", b"x"),
                ("zdotdir/bad:dir/y", b"y"),
            ],
        );
        let out = dir.path().join("extracted");
        std::fs::create_dir_all(&out).unwrap();
        let left_out = extract_tar_gz(&archive, &out).unwrap();
        assert_eq!(
            std::fs::read_to_string(out.join("projects/a.yml")).unwrap(),
            "hi"
        );
        if cfg!(windows) {
            assert_eq!(left_out, ["projects/Client: Site.yml", "zdotdir/bad:dir"]);
            assert_eq!(std::fs::read_dir(out.join("projects")).unwrap().count(), 1);
        } else {
            assert!(left_out.is_empty());
            assert_eq!(
                std::fs::read_to_string(out.join("projects/Client: Site.yml")).unwrap(),
                "colon"
            );
        }
    }

    #[test]
    fn only_what_is_named_replaces_what_exists() {
        let tmp = tempfile::tempdir().unwrap();
        let (src, dst) = (tmp.path().join("archive"), tmp.path().join("templates"));
        std::fs::create_dir_all(&src).unwrap();
        std::fs::create_dir_all(&dst).unwrap();
        std::fs::write(src.join("database.yml"), "actions: {}\n").unwrap();
        for name in ["web.yml", "api.yml"] {
            std::fs::write(src.join(name), "theirs\n").unwrap();
            std::fs::write(dst.join(name), "ours\n").unwrap();
        }
        std::fs::write(src.join("notes.txt"), "x").unwrap();
        let named = |ids: &[&str]| ids.iter().map(|id| id.to_string()).collect::<HashSet<_>>();

        let mut report = ImportReport::default();
        import_ymls(
            &src,
            &dst,
            TEMPLATES,
            &named(&["projects/web"]),
            &mut report,
        )
        .unwrap();
        assert_eq!(report.imported, ["database (template)"]);
        assert_eq!(report.skipped, ["api (template)", "web (template)"]);
        assert!(!dst.join("notes.txt").exists());
        assert_eq!(std::fs::read(dst.join("web.yml")).unwrap(), b"ours\n");

        let mut report = ImportReport::default();
        import_ymls(
            &src,
            &dst,
            TEMPLATES,
            &named(&["templates/web"]),
            &mut report,
        )
        .unwrap();
        assert_eq!(report.skipped, ["api (template)", "database (template)"]);
        assert_eq!(report.imported, ["web (template)"]);
        assert_eq!(std::fs::read(dst.join("web.yml")).unwrap(), b"theirs\n");
        assert_eq!(std::fs::read(dst.join("api.yml")).unwrap(), b"ours\n");

        let none = tmp.path().join("none");
        import_ymls(&none, &dst, PROJECTS, &named(&[]), &mut report).unwrap();
        assert_eq!(report.imported.len(), 1);
    }

    #[test]
    fn a_folder_that_exists_is_kept_until_it_is_named() {
        let tmp = tempfile::tempdir().unwrap();
        let (src, dst) = (tmp.path().join("archive"), tmp.path().join("lpm"));
        std::fs::create_dir_all(src.join("scripts")).unwrap();
        std::fs::create_dir_all(src.join("zdotdir")).unwrap();
        std::fs::create_dir_all(dst.join("scripts")).unwrap();
        std::fs::write(src.join("scripts/clean.sh"), "theirs").unwrap();
        std::fs::write(src.join("zdotdir/.zshrc"), "x").unwrap();
        std::fs::write(dst.join("scripts/clean.sh"), "ours").unwrap();
        std::fs::write(dst.join("scripts/mine.sh"), "ours").unwrap();

        let mut report = ImportReport::default();
        import_dirs(&src, &dst, &HashSet::new(), &mut report).unwrap();
        assert_eq!(report.imported, ["zdotdir (folder)"]);
        assert_eq!(report.skipped, ["scripts (folder)"]);
        assert!(dst.join("zdotdir/.zshrc").is_file());
        assert_eq!(
            std::fs::read(dst.join("scripts/clean.sh")).unwrap(),
            b"ours"
        );

        let named = HashSet::from(["scripts".to_string()]);
        import_dirs(&src, &dst, &named, &mut ImportReport::default()).unwrap();
        assert_eq!(
            std::fs::read(dst.join("scripts/clean.sh")).unwrap(),
            b"theirs"
        );
        assert!(!dst.join("scripts/mine.sh").exists());
    }

    #[test]
    fn only_programs_can_be_missing_not_words_of_the_shell() {
        let token = |cmd: &str| program_token(cmd);
        assert_eq!(token("node src/api.js").as_deref(), Some("node"));
        assert_eq!(token("PORT=3000 npm start").as_deref(), Some("npm"));
        for cmd in [
            "source .env && node src/api.js",
            ". .env && node src/api.js",
            "export QUEUE=mail && node src/worker.js",
            "cd web && npm start",
            "if [ -f .env ]; then npm start; fi",
            "[ -d node_modules ] || npm install",
            "(cd web && npm start)",
            "{ npm run a & npm run b; }",
            "# starts the api\nnode src/api.js",
            "$NODE src/api.js",
            "\"my tool\" --serve",
            "",
        ] {
            assert_eq!(token(cmd), None, "{cmd}");
        }
    }

    #[test]
    fn merge_settings_preserves_per_machine_and_incoming_wins() {
        let dir = tempfile::tempdir().unwrap();
        let dst = dir.path().join("settings.json");
        std::fs::write(
            &dst,
            r#"{"windowWidth":1,"theme":"dark","sidebarWidth":250}"#,
        )
        .unwrap();
        let src = dir.path().join("incoming.json");
        std::fs::write(
            &src,
            r#"{"theme":"light","model":"opus","windowWidth":9999}"#,
        )
        .unwrap();
        merge_settings_file(&src, &dst).unwrap();
        let v: Value = serde_json::from_slice(&std::fs::read(&dst).unwrap()).unwrap();
        assert_eq!(v["theme"], "light"); // incoming wins
        assert_eq!(v["model"], "opus"); // incoming added
        assert_eq!(v["windowWidth"], 1); // per-machine preserved despite incoming 9999
        assert_eq!(v["sidebarWidth"], 250);
    }

    #[test]
    fn merge_settings_keeps_local_detached_windows() {
        // detachedWindows is per-machine (delta 2): the local value is preserved and
        // the incoming Mac's detachedWindows is dropped, like the window-bounds keys.
        let current = br#"{"detachedWindows":{"web":{"detached":true}},"theme":"dark"}"#;
        let incoming = br#"{"detachedWindows":{"api":{"detached":false}},"theme":"light"}"#;
        let merged = merge_settings_bytes(incoming, current).unwrap();
        let v: Value = serde_json::from_slice(&merged).unwrap();
        assert_eq!(v["theme"], "light"); // shared key: incoming wins
        assert!(v["detachedWindows"].get("web").is_some()); // local kept
        assert!(v["detachedWindows"].get("api").is_none()); // incoming dropped
    }
}
