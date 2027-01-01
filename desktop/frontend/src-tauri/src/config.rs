// Partial port of internal/config + desktop/projects.go toProjectInfo.
// Phase 2 covers services, profiles, running state, and settings persistence.
// Deferred to later phases: actions (with children/inputs), `extends`
// inheritance, and the global-config terminal merge — actions stay [] for now,
// which the UI renders safely.
use crate::services::RunState;
use serde::Deserialize;

pub(crate) mod check;
pub(crate) mod identity;
mod lenient;
#[cfg(test)]
mod lenient_tests;
pub(crate) mod os_cmd;
pub(crate) mod popup;
mod repo_load;
pub(crate) mod repo_reach;
pub(crate) mod repo_trust;
pub(crate) mod template_use;
use serde_json::{json, Value};
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::path::PathBuf;

/// Overrides the data directory. A second instance pointed at its own directory
/// (a lesson recording, a test) runs beside the real app without touching its
/// projects, settings, sockets or history.
pub const DIR_ENV: &str = "LPM_DIR";

pub fn lpm_dir() -> PathBuf {
    resolve_lpm_dir(
        std::env::var_os(DIR_ENV),
        dirs::home_dir().unwrap_or_default(),
    )
}

/// Running on a data directory other than the user's own — a second copy of lpm
/// (a lesson recording, a test) that must not share the real app's credentials
/// either.
pub fn own_data_dir() -> bool {
    is_own_data_dir(
        std::env::var_os(DIR_ENV),
        dirs::home_dir().unwrap_or_default(),
    )
}

fn is_own_data_dir(env: Option<std::ffi::OsString>, home: PathBuf) -> bool {
    let set = env.as_ref().is_some_and(|v| !v.is_empty());
    set && resolve_lpm_dir(env, home.clone()) != home.join(".lpm")
}

fn resolve_lpm_dir(env: Option<std::ffi::OsString>, home: PathBuf) -> PathBuf {
    match env.filter(|v| !v.is_empty()) {
        Some(v) => {
            let raw = v.to_string_lossy();
            match strip_tilde(&raw, cfg!(windows)) {
                Some(rest) => home.join(&*native_seps(rest)),
                None => PathBuf::from(v),
            }
        }
        None => home.join(".lpm"),
    }
}

/// What follows a leading `~/` — or, on Windows, `~\` too.
fn strip_tilde(p: &str, windows: bool) -> Option<&str> {
    if let Some(rest) = p.strip_prefix("~/") {
        return Some(rest);
    }
    if windows {
        p.strip_prefix("~\\")
    } else {
        None
    }
}

/// A home-relative remainder with Windows' own separator, so a `~/a/b` written
/// on a Mac expands to `C:\Users\me\a\b`. Unchanged elsewhere.
fn native_seps(rest: &str) -> std::borrow::Cow<'_, str> {
    if cfg!(windows) {
        std::borrow::Cow::Owned(rest.replace('/', "\\"))
    } else {
        std::borrow::Cow::Borrowed(rest)
    }
}

pub fn projects_dir() -> PathBuf {
    lpm_dir().join("projects")
}

pub fn templates_dir() -> PathBuf {
    lpm_dir().join("templates")
}

pub fn notes_dir(project: &str) -> PathBuf {
    lpm_dir().join("notes").join(project)
}

pub fn global_path() -> PathBuf {
    lpm_dir().join("global.yml")
}

pub fn project_path(name: &str) -> PathBuf {
    projects_dir().join(format!("{name}.yml"))
}

pub fn settings_path() -> PathBuf {
    lpm_dir().join("settings.json")
}

pub fn groups_path() -> PathBuf {
    lpm_dir().join("groups.json")
}

pub fn composer_actions_path() -> PathBuf {
    lpm_dir().join("composer-actions.json")
}

pub fn message_history_path() -> PathBuf {
    lpm_dir().join("message-history.db")
}

pub(crate) const RESERVED_PROJECT_NAME: &str = "__global__";
/// What the app calls the reserved project: the global Terminals view.
const RESERVED_PROJECT_LABEL: &str = "Terminals";

/// Mirrors config.EnsureDirs: create the projects + templates dirs.
pub fn ensure_dirs() -> Result<(), String> {
    std::fs::create_dir_all(projects_dir()).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(templates_dir()).map_err(|e| e.to_string())?;
    Ok(())
}

/// Delete a folder without leaving it half emptied: on Windows a folder in use
/// is left as it was (dirdelete.rs). Missing path is success.
pub fn remove_folder(p: &std::path::Path) -> Result<(), String> {
    #[cfg(windows)]
    return crate::dirdelete::remove(p);
    #[cfg(not(windows))]
    {
        let refused = |e: std::io::Error| e.kind() == std::io::ErrorKind::PermissionDenied;
        if std::fs::remove_dir_all(p).is_err_and(refused) {
            crate::copy_discard::open_up(p);
        }
        remove_dir_all_retry(p)
    }
}

/// Recursive delete with backoff for transiently-held files (e.g. a process
/// still flushing inside the tree). Missing path is success.
pub fn remove_dir_all_retry(p: &std::path::Path) -> Result<(), String> {
    use std::io::ErrorKind;
    let base = std::time::Duration::from_millis(100);
    let mut last = String::new();
    for attempt in 0..5u32 {
        match std::fs::remove_dir_all(p) {
            Ok(()) => return Ok(()),
            Err(e) if e.kind() == ErrorKind::NotFound => return Ok(()),
            Err(e) => {
                last = e.to_string();
                std::thread::sleep(base * (attempt + 1));
            }
        }
    }
    Err(format!("failed to remove {}: {last}", p.display()))
}

/// Write a config file atomically, preserving the existing mode on overwrite
/// (else 0644). Symlink-aware (writes through to the resolved target).
pub fn write_config_file(path: &std::path::Path, content: &str) -> Result<(), String> {
    crate::fsatomic::write(
        path,
        content.as_bytes(),
        crate::fsatomic::Mode::Preserve(0o644),
    )
    .map_err(|e| e.to_string())
}

/// Read-modify-write a project's own YAML file. `edit` reports whether it changed
/// anything; only then are the keys it changed written back, with the rest of the
/// file as it was. Returns whether it wrote, so callers can skip the reload they
/// would otherwise announce.
pub fn edit_project_yaml(
    name: &str,
    edit: impl FnOnce(&mut serde_norway::Value) -> Result<bool, String>,
) -> Result<bool, String> {
    let path = project_path(name);
    let text = std::fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let mut doc: serde_norway::Value =
        serde_norway::from_str(&text).map_err(|e| e.to_string())?;
    if !edit(&mut doc)? {
        return Ok(false);
    }
    write_config_file(&path, &crate::yamlsplice::render(&text, &doc)?)?;
    Ok(true)
}

/// Sets a text key on a project's YAML, or removes it when `wanted` is blank.
/// False when nothing changed.
pub(crate) fn set_text_key(doc: &mut serde_norway::Value, key: &str, wanted: &str) -> bool {
    let Some(map) = doc.as_mapping_mut() else {
        return false;
    };
    if map.get(key).and_then(|v| v.as_str()).unwrap_or("") == wanted {
        return false;
    }
    if wanted.is_empty() {
        map.shift_remove(key);
    } else {
        map.insert(key.into(), wanted.into());
    }
    true
}

/// Sets a key on a project's YAML, or removes it with None. False when nothing
/// changed.
pub(crate) fn set_key(
    doc: &mut serde_norway::Value,
    key: &str,
    value: Option<serde_norway::Value>,
) -> Result<bool, String> {
    let map = doc
        .as_mapping_mut()
        .ok_or_else(|| "The config file isn't valid.".to_string())?;
    if map.get(key) == value.as_ref() {
        return Ok(false);
    }
    match value {
        Some(v) => {
            map.insert(key.into(), v);
        }
        None => {
            map.shift_remove(key);
        }
    }
    Ok(true)
}

/// A config file parsed as a YAML mapping, or an empty mapping when it is
/// missing / unreadable / not a mapping (a fresh registry, say).
pub(crate) fn read_yaml_doc(path: &std::path::Path) -> serde_norway::Value {
    std::fs::read(path)
        .ok()
        .and_then(|b| serde_norway::from_slice::<serde_norway::Value>(&b).ok())
        .filter(serde_norway::Value::is_mapping)
        .unwrap_or_else(|| serde_norway::Value::Mapping(serde_norway::Mapping::new()))
}

/// The project `name` is a copy of, or itself when it's no copy.
pub(crate) fn original_of(name: &str) -> String {
    peek_parent(name).unwrap_or_else(|| name.to_string())
}

/// config.PeekParent: a project's `parent_name`, or None when absent/empty/unreadable.
pub fn peek_parent(name: &str) -> Option<String> {
    let y = parse_project_yaml(name).ok()?;
    if y.parent_name.is_empty() {
        None
    } else {
        Some(y.parent_name)
    }
}

/// A copy's `copySlot` (copyports.rs), or None when it has none yet.
pub fn peek_copy_slot(name: &str) -> Option<i64> {
    crate::copyports::slot_of(parse_project_yaml(name).ok()?.copy_slot.as_ref())
}

/// An original's `copyPorts` step (copyports.rs), or None when copies share its ports.
pub fn peek_copy_ports(name: &str) -> Option<i64> {
    crate::copyports::step_of(parse_project_yaml(name).ok()?.copy_ports.as_ref())
}

pub fn peek_worktree(name: &str) -> bool {
    parse_project_yaml(name)
        .map(|y| y.worktree)
        .unwrap_or(false)
}

/// The branch lpm made for a worktree, when it isn't the one its name gives it
/// (projects_crud.rs worktree_branch_name): a worktree started from an issue.
pub fn peek_worktree_branch(name: &str) -> Option<String> {
    own_worktree_branch(parse_project_yaml(name).ok()?.worktree_branch.as_ref())
}

/// The name the sidebar shows for a project, mirroring `projectDisplayName` in
/// ProjectNameDisplay.tsx: its label, else a duplicate's parent label with the
/// copy suffix kept, else the file name. Unknown names come back as given, so a
/// notice about a project that no longer exists still says something.
pub fn project_display_name(name: &str) -> String {
    if is_global_project(name) {
        return RESERVED_PROJECT_LABEL.to_string();
    }
    let Ok(yaml) = parse_project_yaml(name) else {
        return name.to_string();
    };
    let parent_display = if yaml.parent_name.is_empty() {
        None
    } else {
        parse_project_yaml(&yaml.parent_name)
            .ok()
            .map(|p| display_name_of(&yaml.parent_name, &p.label, None))
    };
    display_name_of(
        name,
        &yaml.label,
        parent_display
            .as_deref()
            .map(|display| (yaml.parent_name.as_str(), display)),
    )
}

pub(crate) fn display_name_of(name: &str, label: &str, parent: Option<(&str, &str)>) -> String {
    if !label.is_empty() {
        return label.to_string();
    }
    if let Some((parent_name, parent_display)) = parent {
        if let Some(suffix) = name.strip_prefix(parent_name) {
            if suffix.starts_with('-') {
                return format!("{parent_display}{suffix}");
            }
        }
    }
    name.to_string()
}

#[cfg(test)]
mod display_name_tests {
    use super::{display_name_of, project_display_name, RESERVED_PROJECT_NAME};

    #[test]
    fn the_global_terminals_are_called_terminals() {
        assert_eq!(project_display_name(RESERVED_PROJECT_NAME), "Terminals");
    }

    #[test]
    fn label_wins_over_everything() {
        assert_eq!(
            display_name_of("web-a1b2c3", "Auth refactor", Some(("web", "Web App"))),
            "Auth refactor"
        );
    }

    #[test]
    fn unlabelled_duplicate_inherits_the_parent_label_with_its_suffix() {
        assert_eq!(
            display_name_of("web-a1b2c3", "", Some(("web", "Web App"))),
            "Web App-a1b2c3"
        );
        assert_eq!(
            display_name_of("web-a1b2c3", "", Some(("web", "web"))),
            "web-a1b2c3"
        );
    }

    #[test]
    fn falls_back_to_the_file_name() {
        assert_eq!(display_name_of("web", "", None), "web");
        assert_eq!(
            display_name_of("webapp", "", Some(("web", "Web App"))),
            "webapp",
            "a shared prefix without the copy dash is not a duplicate"
        );
    }
}

/// Project file names whose `parent_name` == `name` (i.e. duplicates of it).
pub fn duplicates_of(name: &str) -> Result<Vec<String>, String> {
    Ok(project_names()
        .into_iter()
        .filter(|n| peek_parent(n).as_deref() == Some(name))
        .collect())
}

pub fn project_exists(name: &str) -> bool {
    project_path(name).exists()
}

/// config.ValidateName: reject empty, path separators, `.`/`..`, the reserved
/// global name, and a name this platform can't use as a file name (the project
/// file is `<name>.yml`, and a duplicate's folder carries the name too).
pub fn validate_name(name: &str) -> Result<(), String> {
    if name.is_empty()
        || name.contains('/')
        || name.contains('\\')
        || name == "."
        || name == ".."
        || name == RESERVED_PROJECT_NAME
        || !crate::fsname::is_portable(name)
    {
        return Err(format!("invalid project name: {name:?}"));
    }
    Ok(())
}

#[derive(Deserialize, Default)]
pub struct NameOnly {
    #[serde(default)]
    pub name: String,
}

/// config.RepoPath for a project: <expanded root>/.lpm.yml. Errors for SSH
/// projects or when root is empty.
pub fn repo_path_for_project(name: &str) -> Result<PathBuf, String> {
    let y = parse_project_yaml(name)?;
    let is_remote = y
        .ssh
        .as_ref()
        .map(|s| !s.host.is_empty() && !s.user.is_empty())
        .unwrap_or(false);
    if is_remote {
        return Err("repo config is not available for SSH projects".into());
    }
    if y.root.trim().is_empty() {
        return Err(format!("project {name:?} has no root"));
    }
    Ok(std::path::Path::new(&expand_home(&y.root)).join(".lpm.yml"))
}

/// Mirrors config.ExpandHome: leading `~` resolves to the home directory.
pub fn expand_home(p: &str) -> String {
    if p == "~" {
        return dirs::home_dir()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
    }
    if let Some(rest) = strip_tilde(p, cfg!(windows)) {
        return dirs::home_dir()
            .unwrap_or_default()
            .join(&*native_seps(rest))
            .to_string_lossy()
            .into_owned();
    }
    p.to_string()
}

/// Inverse of expand_home: collapse a $HOME-prefixed path to `~` / `~/rest`.
pub fn collapse_home(p: &str) -> String {
    let home = dirs::home_dir().unwrap_or_default();
    collapse_home_in(p, &home.to_string_lossy(), cfg!(windows))
}

/// `collapse_home` against an explicit home. Windows paths compare without
/// regard to case or separator, and collapse to the same `~/a/b` a Mac writes.
pub(crate) fn collapse_home_in(p: &str, home: &str, windows: bool) -> String {
    if p.is_empty() {
        return String::new();
    }
    if !windows {
        if p == home {
            return "~".into();
        }
        if let Some(rest) = p.strip_prefix(&format!("{home}/")) {
            return format!("~/{rest}");
        }
        return p.to_string();
    }
    let is_sep = |c: char| c == '/' || c == '\\';
    let home = home.trim_end_matches(is_sep);
    let same_byte = |a: u8, b: u8| {
        a.eq_ignore_ascii_case(&b) || (is_sep(char::from(a)) && is_sep(char::from(b)))
    };
    let under_home = !home.is_empty()
        && p.get(..home.len())
            .is_some_and(|head| head.bytes().zip(home.bytes()).all(|(a, b)| same_byte(a, b)));
    if !under_home {
        return p.to_string();
    }
    let tail = &p[home.len()..];
    if tail.is_empty() {
        return "~".into();
    }
    match tail.strip_prefix(is_sep) {
        Some(rest) => format!("~/{}", rest.replace('\\', "/")),
        None => p.to_string(),
    }
}

// ---- settings ---------------------------------------------------------------

fn default_settings() -> Value {
    json!({
        "theme": "dark",
        "doubleClickToToggle": false,
        "terminalTheme": "claude-dark"
    })
}

pub fn load_settings() -> Value {
    match std::fs::read(settings_path()) {
        Ok(bytes) => serde_json::from_slice(&bytes).unwrap_or_else(|_| default_settings()),
        Err(_) => default_settings(),
    }
}

pub fn save_settings(s: &Value) -> Result<(), String> {
    std::fs::create_dir_all(lpm_dir()).map_err(|e| e.to_string())?;
    let data = serde_json::to_vec_pretty(s).map_err(|e| e.to_string())?;
    crate::fsatomic::write(
        &settings_path(),
        &data,
        crate::fsatomic::Mode::Preserve(0o644),
    )
    .map_err(|e| e.to_string())
}

pub fn generators_path() -> PathBuf {
    lpm_dir().join("generators.json")
}

pub fn generator_icons_dir() -> PathBuf {
    lpm_dir().join("generator-icons")
}

fn default_generators() -> Value {
    json!({ "order": [], "hiddenDefaults": [], "overrides": {}, "custom": [] })
}

pub fn load_generators() -> Value {
    match std::fs::read(generators_path()) {
        Ok(bytes) => serde_json::from_slice(&bytes).unwrap_or_else(|_| default_generators()),
        Err(_) => default_generators(),
    }
}

pub fn save_generators(g: &Value) -> Result<(), String> {
    std::fs::create_dir_all(lpm_dir()).map_err(|e| e.to_string())?;
    let data = serde_json::to_vec_pretty(g).map_err(|e| e.to_string())?;
    crate::fsatomic::write(
        &generators_path(),
        &data,
        crate::fsatomic::Mode::Preserve(0o644),
    )
    .map_err(|e| e.to_string())
}

/// The user's work-status palette and the order their Status menu was dragged
/// into:
/// `{ "custom": [{ "label", "emoji", "withNote"? }], "order": ["in_progress", "custom:QA"] }`
/// Both keys are optional on read.
pub fn work_statuses_path() -> PathBuf {
    lpm_dir().join("statuses.json")
}

/// The five statuses that ship beside the three built-in states, as
/// `(label, emoji, withNote)`. They are stored on a row the way a user's own
/// are (state `custom` with label and emoji) but are fixed: every resolved
/// palette lists them first, and nothing in the file can rename or drop them.
///
/// The frontend keeps an identical copy in `src/workStatus.ts`
/// (SHIPPED_WORK_STATUSES). The two lists must stay in sync: edit both or
/// neither.
const SHIPPED_WORK_STATUSES: [(&str, &str, bool); 5] = [
    ("Review", "👀", true),
    ("Ready", "🚀", false),
    ("Waiting", "⏰", true),
    ("Needs decision", "❓", true),
    ("Paused", "⏸️", true),
];

fn shipped_work_statuses() -> Vec<Value> {
    SHIPPED_WORK_STATUSES
        .iter()
        .map(|(label, emoji, with_note)| {
            let mut entry = json!({ "label": label, "emoji": emoji });
            if *with_note {
                entry["withNote"] = json!(true);
            }
            entry
        })
        .collect()
}

/// settings.json keys the palette used to live under.
const LEGACY_WORK_STATUSES_KEY: &str = "workStatuses";
const LEGACY_WORK_STATUS_ORDER_KEY: &str = "workStatusOrder";

/// Always `{ custom, order }`, with the defaults filled in for a Mac that has
/// never edited its palette.
pub fn load_work_statuses() -> Value {
    match std::fs::read(work_statuses_path()) {
        Ok(bytes) => resolve_work_statuses(&serde_json::from_slice(&bytes).unwrap_or(json!({}))),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => migrate_legacy_work_statuses(),
        Err(_) => resolve_work_statuses(&json!({})),
    }
}

pub fn save_work_statuses(doc: &Value) -> Result<(), String> {
    std::fs::create_dir_all(lpm_dir()).map_err(|e| e.to_string())?;
    let data = serde_json::to_vec_pretty(doc).map_err(|e| e.to_string())?;
    crate::fsatomic::write(
        &work_statuses_path(),
        &data,
        crate::fsatomic::Mode::Preserve(0o644),
    )
    .map_err(|e| e.to_string())
}

/// A stored document as every reader sees it. An absent `custom` is a palette
/// nobody has touched, so it reads as the defaults; an empty one is a palette
/// the user emptied, and stays empty.
fn resolve_work_statuses(doc: &Value) -> Value {
    let mut custom = shipped_work_statuses();
    custom.extend(users_own_work_statuses(doc.get("custom")));
    let order = doc
        .get("order")
        .filter(|v| v.is_array())
        .cloned()
        .unwrap_or_else(|| json!([]));
    let shortcuts = doc
        .get("shortcuts")
        .filter(|v| v.is_object())
        .cloned()
        .unwrap_or_else(|| json!({}));
    json!({ "custom": custom, "order": order, "shortcuts": shortcuts })
}

fn work_status_label(entry: &Value) -> String {
    entry
        .get("label")
        .and_then(Value::as_str)
        .unwrap_or_default()
        .trim()
        .to_lowercase()
}

/// The entries of a stored or legacy list that are the user's own. One named
/// like a shipped status is a leftover from when those were editable.
fn users_own_work_statuses(list: Option<&Value>) -> Vec<Value> {
    list.and_then(Value::as_array)
        .map(|entries| {
            entries
                .iter()
                .filter(|e| {
                    let label = work_status_label(e);
                    !SHIPPED_WORK_STATUSES
                        .iter()
                        .any(|(shipped, _, _)| shipped.to_lowercase() == label)
                })
                .cloned()
                .collect()
        })
        .unwrap_or_default()
}

/// One-time move of the palette out of settings.json, run only when
/// statuses.json is absent. settings.json is rewritten without the legacy keys
/// only once the new file is on disk, so a failed write leaves the palette where
/// the next call can still find it.
fn migrate_legacy_work_statuses() -> Value {
    let mut settings = load_settings();
    let Some(doc) = migrate_work_statuses(&mut settings) else {
        return resolve_work_statuses(&json!({}));
    };
    if save_work_statuses(&doc).is_ok() {
        let _ = save_settings(&settings);
    }
    resolve_work_statuses(&doc)
}

/// The pure half of the migration: lifts the legacy keys out of `settings` into
/// a statuses.json document, or None when neither key is there.
fn migrate_work_statuses(settings: &mut Value) -> Option<Value> {
    let settings = settings.as_object_mut()?;
    let legacy_custom = settings.remove(LEGACY_WORK_STATUSES_KEY);
    let legacy_order = settings.remove(LEGACY_WORK_STATUS_ORDER_KEY);
    if legacy_custom.is_none() && legacy_order.is_none() {
        return None;
    }
    let legacy = match legacy_custom {
        Some(Value::Array(a)) => a,
        _ => Vec::new(),
    };
    let mut doc = serde_json::Map::new();
    doc.insert(
        "custom".into(),
        Value::Array(users_own_work_statuses(Some(&Value::Array(legacy)))),
    );
    // Written only when the user actually had an order; a reader fills in [].
    if let Some(order) = legacy_order.filter(Value::is_array) {
        doc.insert("order".into(), order);
    }
    Some(Value::Object(doc))
}

pub const CLAUDE_CONFIG_DIR_ENV: &str = "CLAUDE_CONFIG_DIR";

pub fn accounts_path() -> PathBuf {
    lpm_dir().join("accounts.json")
}

pub fn claude_account_dir(id: &str) -> PathBuf {
    lpm_dir().join("claude-accounts").join(id)
}

fn default_accounts() -> Value {
    json!({ "accounts": [] })
}

pub fn load_claude_accounts() -> Value {
    match std::fs::read(accounts_path()) {
        Ok(bytes) => serde_json::from_slice(&bytes).unwrap_or_else(|_| default_accounts()),
        Err(_) => default_accounts(),
    }
}

/// Registered account ids that are safe to turn into a directory name.
pub(crate) fn registered_claude_account_ids() -> Vec<String> {
    claude_account_ids(&load_claude_accounts())
        .into_iter()
        .filter(|id| valid_claude_account_id(id))
        .collect()
}

fn claude_account_ids(v: &Value) -> Vec<String> {
    v.get("accounts")
        .and_then(Value::as_array)
        .map(|list| {
            list.iter()
                .filter_map(|a| a.get("id").and_then(Value::as_str))
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

/// Ids become directory names under ~/.lpm/claude-accounts, so only allow
/// filename-safe characters.
pub fn valid_claude_account_id(id: &str) -> bool {
    !id.is_empty()
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
}

pub fn save_claude_accounts(v: &Value) -> Result<(), String> {
    let existing = claude_account_ids(&load_claude_accounts());
    if claude_account_ids(v)
        .iter()
        .any(|id| id == crate::claude_dirs::MAIN_LOGIN && !existing.contains(id))
    {
        return Err("\"default\" is reserved for the main login".into());
    }
    std::fs::create_dir_all(lpm_dir()).map_err(|e| e.to_string())?;
    let data = serde_json::to_vec_pretty(v).map_err(|e| e.to_string())?;
    crate::fsatomic::write(
        &accounts_path(),
        &data,
        crate::fsatomic::Mode::Preserve(0o644),
    )
    .map_err(|e| e.to_string())?;
    for id in claude_account_ids(v) {
        if valid_claude_account_id(&id) {
            ensure_claude_account_dir(&id)?;
        }
    }
    Ok(())
}

/// Each account gets its own Claude config dir so logins stay separate, while
/// settings, memory, skills, and lpm status hooks stay shared with ~/.claude
/// via symlinks (on Windows without the symlink privilege: junctions, and
/// copies of the two files that are refreshed here on every resolve).
fn ensure_claude_account_dir(id: &str) -> Result<(), String> {
    let dir = claude_account_dir(id);
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let main = dirs::home_dir().unwrap_or_default().join(".claude");
    let ledger = dir.join(".lpm-copies");
    for name in [
        "settings.json",
        "CLAUDE.md",
        "skills",
        "agents",
        "commands",
        "plugins",
    ] {
        let _ = crate::fslink::mirror(&main.join(name), &dir.join(name), &ledger);
    }
    Ok(())
}

/// Absolute config dir for a pinned account, or None when the id is unknown
/// (deleted accounts fall back to the default login). Claude Code keys its
/// credential store off the literal CLAUDE_CONFIG_DIR string, so the value
/// must be derived from the id in this one place and nowhere else.
pub fn claude_config_dir_for_account(id: &str) -> Option<String> {
    if !valid_claude_account_id(id) {
        return None;
    }
    if !claude_account_ids(&load_claude_accounts())
        .iter()
        .any(|a| a == id)
    {
        return None;
    }
    // Re-link on every resolve so assets added to ~/.claude after the account
    // was created still reach it.
    let _ = ensure_claude_account_dir(id);
    let dir = claude_account_dir(id).to_string_lossy().into_owned();
    // Forward slashes on Windows too: the hook and status-line scripts run in
    // Git Bash and find the account with `*/claude-accounts/*` patterns.
    if cfg!(windows) {
        return Some(dir.replace('\\', "/"));
    }
    Some(dir)
}

/// How a spawned child should treat `CLAUDE_CONFIG_DIR`. `Scrub` is distinct
/// from `Inherit`: lpm itself may be launched with `CLAUDE_CONFIG_DIR` exported,
/// so a project that explicitly wants the default login (or has a stale/invalid
/// pin) must actively drop the inherited var rather than let it leak through.
#[derive(Clone, Debug, PartialEq)]
pub enum ClaudeEnv {
    Inherit,
    Scrub,
    Dir(String),
}

impl ClaudeEnv {
    pub fn apply(&self, cmd: &mut std::process::Command) {
        match self {
            ClaudeEnv::Dir(dir) => {
                cmd.env(CLAUDE_CONFIG_DIR_ENV, dir);
            }
            ClaudeEnv::Scrub => {
                cmd.env_remove(CLAUDE_CONFIG_DIR_ENV);
            }
            ClaudeEnv::Inherit => {}
        }
    }
}

/// Turn an effective account tri-state into an env decision. `None` (key absent
/// everywhere) inherits the ambient env; `Some(id)` resolves to that account's
/// config dir, or `Scrub` when the id is empty (explicit default login) or
/// unknown (deleted/invalid pin) — an explicit choice never falls back to an
/// ambient `CLAUDE_CONFIG_DIR`.
pub fn claude_env_for_account(account: Option<&str>) -> ClaudeEnv {
    match account {
        None => ClaudeEnv::Inherit,
        Some(id) => match claude_config_dir_for_account(id) {
            Some(dir) => ClaudeEnv::Dir(dir),
            None => ClaudeEnv::Scrub,
        },
    }
}

/// The project's effective account tri-state. `Some(v)` when `claudeAccount` is
/// set anywhere in the inheritance chain (even empty, meaning "default login,
/// don't inherit"); when the key is absent a duplicate (parent_name set)
/// propagates its parent's value, matching how services/profiles/actions layer.
/// `None` only when the key is absent on both the project and its parent.
fn claude_account_of(y: &ProjectYaml) -> Option<String> {
    if let Some(v) = &y.claude_account {
        return Some(v.clone());
    }
    // An own account list is this project's choice too, so the parent's pin
    // no longer applies.
    if y.claude_accounts.is_some() || y.parent_name.is_empty() {
        return None;
    }
    parse_project_yaml(&y.parent_name)
        .ok()
        .and_then(|p| p.claude_account)
}

/// The project's pinned account, `None` for remote projects (which run on the
/// far side and never get a local `CLAUDE_CONFIG_DIR`) and for projects with no
/// pin. Spawns go through `claude_pool::spawn_env`, which also covers lists.
fn effective_claude_account(y: &ProjectYaml) -> Option<String> {
    if y.ssh.as_ref().map(|s| s.is_remote()).unwrap_or(false) {
        return None;
    }
    claude_account_of(y)
}

/// The account a project's Claude usage readings are filed under in the limits
/// store — what its agents run as: the pinned account while it is still
/// registered, the default login for an explicit default or a pin to a deleted
/// account, and whatever lpm itself was started with when nothing is pinned.
/// Mirrors the statusline forwarder's own rule for naming the account.
pub fn claude_limits_account(name: &str) -> String {
    crate::claude_pool::account_for_project(name)
}

/// The limits key of the login a project with no account of its own runs as
/// when no switching applies: lpm's own ambient dir, else the main login.
pub(crate) fn ambient_limits_account() -> String {
    limits_account_of_config_dir(std::env::var(CLAUDE_CONFIG_DIR_ENV).ok().as_deref())
}

const DEFAULT_LIMITS_ACCOUNT: &str = "default";

pub(crate) fn limits_account_of_config_dir(dir: Option<&str>) -> String {
    let dir = dir.map(|d| {
        if cfg!(windows) {
            d.replace('\\', "/")
        } else {
            d.to_string()
        }
    });
    dir.as_deref()
        .and_then(|d| {
            let (parent, id) = d.trim_end_matches('/').rsplit_once('/')?;
            (parent.ends_with("/claude-accounts") && !id.is_empty()).then(|| id.to_string())
        })
        .unwrap_or_else(|| DEFAULT_LIMITS_ACCOUNT.to_string())
}

/// Remove an account and its isolated Claude config dir. The id is validated
/// first (it crosses the IPC boundary). The dir is deleted before the accounts
/// list is rewritten: if the delete fails the account stays listed so the user
/// can retry, whereas the reverse order would orphan live credentials with no
/// UI path back to them. `remove_dir_all` unlinks the shared-asset symlinks
/// without following them, so only the account's own logins are discarded.
pub fn remove_claude_account(id: &str) -> Result<(), String> {
    if !valid_claude_account_id(id) {
        return Err(format!("invalid account id {id:?}"));
    }
    remove_dir_all_retry(&claude_account_dir(id))?;
    let mut v = load_claude_accounts();
    if let Some(list) = v.get_mut("accounts").and_then(Value::as_array_mut) {
        list.retain(|a| a.get("id").and_then(Value::as_str) != Some(id));
    }
    save_claude_accounts(&v)?;
    crate::claude_pool_store::forget_account(id)
}

/// Whether an account is signed in and, if so, its email — derived from a
/// parsed `.claude.json`. Claude Code writes an `oauthAccount` object once a
/// login completes, with the address under `emailAddress`; a missing object or
/// field means "not signed in". Kept pure so it can be unit-tested off a value.
fn claude_status_from_json(v: &Value) -> (bool, String) {
    match v.get("oauthAccount") {
        Some(Value::Object(oa)) => {
            let email = oa
                .get("emailAddress")
                .and_then(Value::as_str)
                .unwrap_or("")
                .to_string();
            (true, email)
        }
        _ => (false, String::new()),
    }
}

/// Read-only sign-in probe for one account. Missing dir/file/field all read as
/// "not signed in"; never creates or re-links the account dir (unlike the spawn
/// path) so status polling stays side-effect free.
fn account_signin_status(id: &str) -> (bool, String) {
    let path = claude_account_dir(id).join(".claude.json");
    match std::fs::read(&path) {
        Ok(bytes) => serde_json::from_slice::<Value>(&bytes)
            .map(|v| claude_status_from_json(&v))
            .unwrap_or((false, String::new())),
        Err(_) => (false, String::new()),
    }
}

/// Sign-in status of the ambient login, reported under the id "default" so
/// surfaces like the Usage page can label it with an email. Without
/// `CLAUDE_CONFIG_DIR`, Claude Code keeps it in `~/.claude.json` — beside the
/// `~/.claude` dir, not inside it.
fn default_signin_status() -> (bool, String) {
    default_claude_json()
        .map(|v| claude_status_from_json(&v))
        .unwrap_or((false, String::new()))
}

fn default_claude_json() -> Option<Value> {
    let base = std::env::var_os(CLAUDE_CONFIG_DIR_ENV)
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| dirs::home_dir().unwrap_or_default());
    let bytes = std::fs::read(base.join(".claude.json")).ok()?;
    serde_json::from_slice(&bytes).ok()
}

/// Whether Claude Code's sessions get Claude in Chrome by default (its /chrome
/// setting). Interactive sessions honour it on their own; headless ones don't.
pub fn claude_chrome_by_default() -> bool {
    default_claude_json()
        .and_then(|v| {
            v.get("claudeInChromeDefaultEnabled")
                .and_then(Value::as_bool)
        })
        .unwrap_or(false)
}

/// Per-account sign-in status for every id in accounts.json plus the ambient
/// "default" login, as `{"statuses": [{"id", "signedIn", "email", "sameAs"?},
/// ...]}`. `sameAs` names the earlier profile (the main login first) signed in
/// as the same Claude account. Consumers look ids up by key, so the extra
/// entry never renders as an account row.
pub fn claude_accounts_status() -> Value {
    let ids = claude_account_ids(&load_claude_accounts());
    let same = crate::agent_limits_login::same_logins();
    let entry = |id: &str, signed_in: bool, email: String| {
        let mut v = json!({ "id": id, "signedIn": signed_in, "email": email });
        if let Some(earlier) = same.get(id) {
            v["sameAs"] = json!(earlier);
        }
        v
    };
    let mut statuses: Vec<Value> = ids
        .iter()
        .map(|id| {
            let (signed_in, email) = account_signin_status(id);
            entry(id, signed_in, email)
        })
        .collect();
    let (signed_in, email) = default_signin_status();
    statuses.push(entry("default", signed_in, email));
    json!({ "statuses": statuses })
}

/// Which projects effectively resolve to each account id, as
/// `{"usage": {"<id>": ["projA", ...]}}`. Uses the same tri-state + parent
/// inheritance the spawn path does (via `effective_claude_account`), so a
/// duplicate that inherits its parent's pin is counted. Only non-empty pinned
/// ids appear (explicit-default and inherit-ambient projects are omitted);
/// project display names are used so the UI can list them verbatim.
pub fn claude_account_usage() -> Value {
    let mut usage: BTreeMap<String, Vec<String>> = BTreeMap::new();
    for file in project_names() {
        let ids: Vec<String> = match crate::claude_choice::claude_choice(&file) {
            crate::claude_choice::AccountChoice::Pin(id) => vec![id],
            crate::claude_choice::AccountChoice::List { ids, .. } => ids,
            _ => Vec::new(),
        }
        .into_iter()
        .filter(|id| !id.is_empty())
        .collect();
        if ids.is_empty() {
            continue;
        }
        let display = project_display_name(&file);
        for id in ids {
            usage.entry(id).or_default().push(display.clone());
        }
    }
    json!({ "usage": usage })
}

/// The raw account keys of one project file, for `claude_choice`. None when the
/// file can't be read or parsed.
pub(crate) struct ClaudeKeys {
    pub account: Option<String>,
    pub accounts: Option<serde_norway::Value>,
    pub parent: String,
    pub remote: bool,
}

pub(crate) fn claude_keys(name: &str) -> Option<ClaudeKeys> {
    let y = parse_project_yaml(name).ok()?;
    Some(ClaudeKeys {
        remote: y.ssh.as_ref().map(|s| s.is_remote()).unwrap_or(false),
        account: y.claude_account,
        accounts: y.claude_accounts,
        parent: y.parent_name,
    })
}

/// One project file's own Codex account, for `codex_choice`. None when the file
/// can't be read or parsed.
pub(crate) struct CodexKeys {
    pub account: Option<String>,
    pub parent: String,
    pub remote: bool,
}

pub(crate) fn codex_keys(name: &str) -> Option<CodexKeys> {
    let y = parse_project_yaml(name).ok()?;
    Some(CodexKeys {
        remote: y.ssh.as_ref().map(|s| s.is_remote()).unwrap_or(false),
        account: y.codex_account.as_ref().and_then(text_value),
        parent: y.parent_name,
    })
}

fn text_value(v: &serde_norway::Value) -> Option<String> {
    v.as_str().map(|s| s.trim().to_string())
}

pub(crate) fn is_global_project(name: &str) -> bool {
    name == RESERVED_PROJECT_NAME
}

pub fn save_generator_icon(src_path: &str, id: &str) -> Result<String, String> {
    std::fs::create_dir_all(generator_icons_dir()).map_err(|e| e.to_string())?;
    let ext = std::path::Path::new(src_path)
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| e.to_ascii_lowercase())
        .unwrap_or_else(|| "png".to_string());
    let dest = generator_icons_dir().join(format!("{id}.{ext}"));
    std::fs::copy(src_path, &dest).map_err(|e| e.to_string())?;
    Ok(dest.to_string_lossy().into_owned())
}

/// Read-modify-write a single field (used by SaveWindowSize).
pub fn merge_settings(patch: Value) -> Result<(), String> {
    let mut current = load_settings();
    if let (Some(obj), Some(p)) = (current.as_object_mut(), patch.as_object()) {
        for (k, v) in p {
            obj.insert(k.clone(), v.clone());
        }
    }
    save_settings(&current)
}

// ---- project config ---------------------------------------------------------

/// A service is either a bare command string or a full map (config.Service's
/// custom UnmarshalYAML).
#[derive(Deserialize)]
#[serde(untagged)]
enum ServiceDef {
    Cmd(String),
    Full(ServiceFull),
}

#[derive(Deserialize, Default, Clone)]
pub struct ServiceFull {
    #[serde(default)]
    pub cmd: String,
    #[serde(default)]
    pub cwd: String,
    #[serde(default)]
    pub port: i64,
    #[serde(rename = "portConflict", default)]
    pub port_conflict: String,
    #[serde(default)]
    pub env: BTreeMap<String, String>,
    #[serde(rename = "dependsOn", alias = "depends_on", default)]
    pub depends_on: Vec<String>,
    #[serde(default)]
    pub ready: Option<crate::readyspec::ReadySpec>,
    #[serde(default)]
    pub restart: Option<crate::restartspec::RestartSpec>,
    #[serde(flatten)]
    pub os: os_cmd::OsCmds,
    /// `cmd` as written, before `os` put this computer's command there.
    #[serde(skip)]
    pub written_cmd: String,
}

impl ServiceDef {
    fn into_full(self) -> ServiceFull {
        match self {
            ServiceDef::Cmd(cmd) => ServiceFull {
                cmd,
                ..Default::default()
            },
            ServiceDef::Full(mut f) => {
                f.os.pick(&mut f.cmd, &mut f.written_cmd);
                f
            }
        }
    }
}

#[derive(Deserialize, Clone, Default)]
pub struct SshSettings {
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

impl SshSettings {
    pub fn is_remote(&self) -> bool {
        !self.host.is_empty() && !self.user.is_empty()
    }
}

/// An action/terminal entry is either a bare command string or a full map
/// (config.Action's custom UnmarshalYAML).
#[derive(Deserialize, Clone, PartialEq)]
#[serde(untagged)]
enum ActionDef {
    Cmd(String),
    Full(ActionFull),
}

/// A single `port` entry: a bare port number, or a string holding either one
/// port (`"3000"`) or an inclusive range (`"3002-3010"`).
#[derive(Deserialize, Clone, PartialEq)]
#[serde(untagged)]
enum PortEntry {
    Num(i64),
    Text(String),
}

/// An action's `port` is either a single entry or a list of them. A scalar
/// integer stays back-compatible with the long-standing `port: 3000` form;
/// string entries allow inclusive ranges, e.g. `port: [3000, "3002-3010"]`.
#[derive(Deserialize, Clone, PartialEq)]
#[serde(untagged)]
enum PortSpec {
    One(PortEntry),
    Many(Vec<PortEntry>),
}

impl Default for PortSpec {
    fn default() -> Self {
        PortSpec::Many(Vec::new())
    }
}

/// Upper bound on ports a single range may expand to, to keep a stray
/// `"1-65535"` from ballooning the conflict set.
const PORT_RANGE_MAX: usize = 1024;

fn push_port(out: &mut Vec<i64>, p: i64) {
    if p > 0 && p <= 65535 {
        out.push(p);
    }
}

/// Expands one string entry: an inclusive `lo-hi` range, or a single number.
/// Reversed ranges (`hi-lo`) are normalized; out-of-range ends are clamped to
/// 1..=65535; the expansion is capped at PORT_RANGE_MAX ports.
fn expand_port_text(s: &str, out: &mut Vec<i64>) {
    let s = s.trim();
    if let Some((lo, hi)) = s.split_once('-') {
        if let (Ok(lo), Ok(hi)) = (lo.trim().parse::<i64>(), hi.trim().parse::<i64>()) {
            let (lo, hi) = if lo <= hi { (lo, hi) } else { (hi, lo) };
            let lo = lo.max(1);
            let hi = hi.min(65535);
            if lo <= hi {
                let last = (lo + PORT_RANGE_MAX as i64 - 1).min(hi);
                for p in lo..=last {
                    out.push(p);
                }
            }
        }
        return;
    }
    if let Ok(p) = s.parse::<i64>() {
        push_port(out, p);
    }
}

fn expand_port_entry(e: &PortEntry, out: &mut Vec<i64>) {
    match e {
        PortEntry::Num(p) => push_port(out, *p),
        PortEntry::Text(s) => expand_port_text(s, out),
    }
}

impl PortSpec {
    fn to_vec(&self) -> Vec<i64> {
        let mut out = Vec::new();
        match self {
            PortSpec::One(e) => expand_port_entry(e, &mut out),
            PortSpec::Many(v) => {
                for e in v {
                    expand_port_entry(e, &mut out);
                }
            }
        }
        out
    }

    fn is_empty(&self) -> bool {
        self.to_vec().is_empty()
    }
}

#[derive(Deserialize, Default, Clone, PartialEq)]
struct ActionFull {
    #[serde(default)]
    cmd: String,
    #[serde(default)]
    label: String,
    #[serde(rename = "labelRefresh", default, deserialize_with = "scalar_text")]
    label_refresh: String,
    #[serde(rename = "labelRefreshOnHover", default)]
    label_refresh_on_hover: bool,
    #[serde(rename = "labelRefreshOnChange", default)]
    label_refresh_on_change: bool,
    #[serde(rename = "labelSvg", default)]
    label_svg: String,
    #[serde(default)]
    emoji: String,
    #[serde(default)]
    color: String,
    #[serde(default)]
    shortcut: String,
    #[serde(default)]
    cwd: String,
    #[serde(default)]
    port: PortSpec,
    #[serde(rename = "portConflict", default)]
    port_conflict: String,
    #[serde(default)]
    env: BTreeMap<String, String>,
    #[serde(default)]
    confirm: bool,
    #[serde(default)]
    display: String,
    #[serde(default)]
    layer: String,
    #[serde(default)]
    primary: String,
    #[serde(default)]
    prompt: String,
    #[serde(rename = "type", default)]
    kind: String,
    #[serde(default)]
    reuse: bool,
    #[serde(default)]
    mode: String,
    #[serde(default)]
    position: Option<f64>,
    #[serde(default, deserialize_with = "lenient::inputs")]
    inputs: BTreeMap<String, ActionInputDef>,
    #[serde(default, deserialize_with = "popup::lenient")]
    popup: Option<popup::PopupDef>,
    #[serde(default, deserialize_with = "popup::lenient_app")]
    app: Option<popup::AppDef>,
    #[serde(default, deserialize_with = "lenient::actions")]
    actions: BTreeMap<String, ActionDef>, // children
    #[serde(flatten)]
    os: os_cmd::OsCmds,
    /// `cmd` as written, before `os` put this computer's command there.
    #[serde(skip)]
    written_cmd: String,
}

/// A scalar as text, so `labelRefresh: 30` reads like `labelRefresh: 30s`; any
/// other shape is dropped rather than failing the whole file's actions.
fn scalar_text<'de, D: serde::Deserializer<'de>>(d: D) -> Result<String, D::Error> {
    Ok(match serde_norway::Value::deserialize(d)? {
        serde_norway::Value::String(s) => s,
        serde_norway::Value::Number(n) => n.to_string(),
        _ => String::new(),
    })
}

impl ActionDef {
    fn into_full(self) -> ActionFull {
        match self {
            ActionDef::Cmd(cmd) => ActionFull {
                cmd,
                ..Default::default()
            },
            ActionDef::Full(mut f) => {
                f.os.pick(&mut f.cmd, &mut f.written_cmd);
                f
            }
        }
    }
}

#[derive(Deserialize, Default, Clone, PartialEq)]
struct ActionInputDef {
    #[serde(default)]
    label: String,
    #[serde(rename = "type", default)]
    kind: String,
    #[serde(default)]
    required: bool,
    #[serde(default)]
    placeholder: String,
    #[serde(default)]
    default: String,
    #[serde(default)]
    persist: bool,
    #[serde(default)]
    options: Vec<ActionInputOptionDef>,
    #[serde(default)]
    position: Option<f64>,
}

#[derive(Deserialize, Clone, PartialEq)]
#[serde(untagged)]
enum ActionInputOptionDef {
    Scalar(String),
    Full { label: String, value: String },
}

#[derive(Deserialize, Default)]
struct ProjectYaml {
    #[serde(default)]
    name: String,
    #[serde(default)]
    root: String,
    #[serde(default)]
    label: String,
    /// Untyped like `claudeAccounts`: a hand-edited value that isn't text
    /// drops only the About, never the project.
    #[serde(default)]
    about: Option<serde_norway::Value>,
    #[serde(default)]
    parent_name: String,
    #[serde(default)]
    worktree: bool,
    /// Untyped like `claudeAccounts`: a hand-edited value that isn't a branch
    /// name drops only the name, never the project.
    #[serde(default)]
    worktree_branch: Option<serde_norway::Value>,
    ssh: Option<SshSettings>,
    #[serde(rename = "claudeAccount", default)]
    claude_account: Option<String>,
    /// Held untyped for the same reason as `work_status`: a hand-edited value
    /// that isn't a list drops only the account list, never the project.
    #[serde(rename = "claudeAccounts", default)]
    claude_accounts: Option<serde_norway::Value>,
    /// Untyped like `claudeAccounts`.
    #[serde(rename = "codexAccount", default)]
    codex_account: Option<serde_norway::Value>,
    /// Untyped like `claudeAccounts`: a hand-edited non-boolean drops only the
    /// choice, never the project.
    #[serde(rename = "autoPull", default)]
    auto_pull: Option<serde_norway::Value>,
    /// On an original: give each copy its own ports (copyports.rs). Untyped
    /// like `autoPull`, so a hand-edited value only turns it off.
    #[serde(rename = "copyPorts", default)]
    copy_ports: Option<serde_norway::Value>,
    /// On a copy: which of the original's copies it is, for its ports.
    #[serde(rename = "copySlot", default)]
    copy_slot: Option<serde_norway::Value>,
    #[serde(default)]
    services: BTreeMap<String, ServiceDef>,
    #[serde(default)]
    profiles: BTreeMap<String, Vec<String>>,
    /// Held untyped so a hand-mangled block drops only the badge; typing it
    /// here would fail the whole parse and drop the project from the sidebar.
    #[serde(default)]
    work_status: Option<serde_norway::Value>,
}

fn project_about(value: Option<&serde_norway::Value>) -> Option<String> {
    value
        .and_then(serde_norway::Value::as_str)
        .map(str::trim)
        .filter(|a| !a.is_empty())
        .map(str::to_string)
}

fn own_worktree_branch(value: Option<&serde_norway::Value>) -> Option<String> {
    value
        .and_then(serde_norway::Value::as_str)
        .map(str::trim)
        .filter(|b| !b.is_empty() && !b.starts_with('-'))
        .map(str::to_string)
}

pub const WORK_STATES: [&str; 4] = ["in_progress", "blocked", "done", "custom"];

/// The one state that carries its own label and emoji, so the row still reads
/// after the user drops that status from their palette.
pub const WORK_STATE_CUSTOM: &str = "custom";

/// One emoji, kept deliberately loose: a sequence joined by ZWJ or carrying a
/// variation selector is still one mark to the reader. Whitespace and control
/// characters are the line, since the value is rendered inline beside the label.
pub fn is_work_status_emoji(emoji: &str) -> bool {
    !emoji.is_empty()
        && emoji.chars().count() <= 64
        && !emoji.chars().any(|c| c.is_whitespace() || c.is_control())
}

/// The `work_status` block, in the one shape everything uses: the YAML on disk,
/// the ProjectInfo JSON, and the command's write side. Field order is the key
/// order written to the file.
#[derive(serde::Serialize, Deserialize)]
pub(crate) struct WorkStatus {
    pub(crate) state: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) label: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) emoji: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) note: Option<String>,
    /// Absent in a hand-written block; 0 then means "no clock started yet".
    #[serde(default)]
    pub(crate) since: u64,
}

impl WorkStatus {
    /// Every rule about a status, in one place: the reader turns an Err into a
    /// dropped key, the writer turns it into a message.
    pub(crate) fn normalize(self) -> Result<Self, String> {
        if !WORK_STATES.contains(&self.state.as_str()) {
            return Err(format!("unknown status {}", self.state));
        }
        let custom = self.state == WORK_STATE_CUSTOM;
        // Only a custom status describes itself; a built-in one is named by the UI.
        let label = trimmed(self.label).filter(|_| custom);
        if custom && label.is_none() {
            return Err("a custom status needs a name".to_string());
        }
        let emoji = trimmed(self.emoji).filter(|_| custom);
        if let Some(e) = emoji.as_deref().filter(|e| !is_work_status_emoji(e)) {
            return Err(format!("unusable emoji {e}"));
        }
        Ok(Self {
            state: self.state,
            label,
            emoji,
            note: trimmed(self.note),
            since: self.since,
        })
    }
}

fn trimmed(value: Option<String>) -> Option<String> {
    value
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
}

/// `{ state, label?, emoji?, note?, since }` for a status that passes every rule,
/// else None so the key is omitted entirely.
fn work_status_json(raw: Option<serde_norway::Value>) -> Option<Value> {
    let ws: WorkStatus = raw.and_then(|v| serde_norway::from_value(v).ok())?;
    serde_json::to_value(ws.normalize().ok()?).ok()
}

/// Parsed separately from ProjectYaml so a malformed action section can never
/// regress the sidebar's ListProjects. Entries are read one by one: a malformed
/// action drops only itself, and `check::dropped_actions` says which.
#[derive(Deserialize, Default)]
struct ActionsYaml {
    #[serde(default, deserialize_with = "lenient::strings")]
    extends: Vec<String>,
    /// DEPRECATED: alias for `actions` entries with `type: terminal`. Still
    /// parsed for backward compatibility; new configs should declare terminals
    /// under `actions`.
    #[serde(default, deserialize_with = "lenient::actions")]
    terminals: BTreeMap<String, ActionDef>,
    #[serde(default, deserialize_with = "lenient::actions")]
    actions: BTreeMap<String, ActionDef>,
}

fn parse_project_yaml(name: &str) -> Result<ProjectYaml, String> {
    let path = projects_dir().join(format!("{name}.yml"));
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    serde_norway::from_slice::<ProjectYaml>(&bytes).map_err(|e| e.to_string())
}

/// config.ResolveCwd: absolute cwd as-is, empty -> root, else root/cwd.
pub fn resolve_cwd(root: &str, cwd: &str) -> String {
    if cwd.is_empty() {
        return root.to_string();
    }
    if std::path::Path::new(cwd).is_absolute() {
        return cwd.to_string();
    }
    std::path::Path::new(root)
        .join(cwd)
        .to_string_lossy()
        .into_owned()
}

// ---- SSH command building (port of internal/config/config.go) ---------------

/// For bash, zsh and fish alike, as `shellQuote` in terminal-io.ts. Fish also reads
/// `\'` and `\\` inside single quotes, so a backslash it would take goes in double
/// quotes, which they all read the same.
pub fn shell_quote(s: &str) -> String {
    let mut out = String::from("'");
    let mut rest = s;
    while let Some(at) = rest.find(['\'', '\\']) {
        out.push_str(&rest[..at]);
        rest = &rest[at..];
        if let Some(after) = rest.strip_prefix('\'') {
            out.push_str("'\\''");
            rest = after;
            continue;
        }
        let after = rest.trim_start_matches('\\');
        let run = &rest[..rest.len() - after.len()];
        if run.len() > 1 || after.is_empty() || after.starts_with('\'') {
            out.push_str(&format!("'\"{}\"'", run.replace('\\', "\\\\")));
        } else {
            out.push_str(run);
        }
        rest = after;
    }
    out.push_str(rest);
    out.push('\'');
    out
}

#[cfg(test)]
#[path = "shell_quote_tests.rs"]
mod shell_quote_tests;

/// /tmp/lpm-<uid> — short path keeps the ControlPath socket under sun_path's limit.
#[cfg(unix)]
pub fn ssh_control_dir() -> String {
    let uid = unsafe { libc::getuid() };
    format!("/tmp/lpm-{uid}")
}

#[cfg(unix)]
pub fn ssh_control_path() -> String {
    format!("{}/cm-%C", ssh_control_dir())
}

/// No-op on Windows: there is no ControlMaster socket to house.
pub fn ensure_ssh_control_dir() -> Result<(), String> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        std::fs::DirBuilder::new()
            .recursive(true)
            .mode(0o700)
            .create(ssh_control_dir())
            .map_err(|e| e.to_string())
    }
    #[cfg(windows)]
    Ok(())
}

/// Connection sharing plus keepalive/timeout options shared by every builder.
/// Win32-OpenSSH can't multiplex (a ControlPath fails with "getsockname failed:
/// Not a socket"), so Windows turns sharing off explicitly, which also beats a
/// `ControlMaster auto` in an ssh_config synced from a Mac.
fn ssh_conn_opts() -> Vec<String> {
    #[cfg(unix)]
    let mut opts: Vec<String> = vec![
        "-o".into(),
        "ControlMaster=auto".into(),
        "-o".into(),
        format!("ControlPath={}", ssh_control_path()),
        "-o".into(),
        "ControlPersist=10m".into(),
    ];
    #[cfg(windows)]
    let mut opts: Vec<String> = vec![
        "-o".into(),
        "ControlMaster=no".into(),
        "-o".into(),
        "ControlPath=none".into(),
    ];
    opts.extend(
        [
            "-o",
            "ServerAliveInterval=15",
            "-o",
            "ServerAliveCountMax=3",
            "-o",
            "ConnectTimeout=10",
        ]
        .map(String::from),
    );
    opts
}

/// `-p`/`-P <port>` when not the default, `-i <key>` when a key is set.
fn push_port_and_key(args: &mut Vec<String>, ssh: &SshSettings, port_flag: &str) {
    if ssh.port > 0 && ssh.port != 22 {
        args.push(port_flag.into());
        args.push(ssh.port.to_string());
    }
    let key = ssh.key.trim();
    if !key.is_empty() {
        args.push("-i".into());
        args.push(ssh_local_path(key));
    }
}

/// A path on THIS machine handed to the ssh client (an identity file): `~`
/// expanded locally.
#[cfg(unix)]
pub fn ssh_local_path(p: &str) -> String {
    expand_home(p)
}

/// A path on THIS machine handed to the ssh client (an identity file): `~` or
/// `~\` expanded locally, with native separators.
#[cfg(windows)]
pub fn ssh_local_path(p: &str) -> String {
    let p = match p.strip_prefix("~\\") {
        Some(rest) => format!("~/{rest}"),
        None => p.to_string(),
    };
    expand_home(&p).replace('/', "\\")
}

/// ssh connection args (no leading "ssh", no trailing command). -t always; -p
/// only when port>0 && !=22; -i only when key set (~-expanded for the local client).
pub fn ssh_args(ssh: &SshSettings) -> Vec<String> {
    let mut args = vec!["-t".to_string()];
    args.extend(ssh_conn_opts());
    push_port_and_key(&mut args, ssh, "-p");
    args.push(format!("{}@{}", ssh.user, ssh.host));
    args
}

/// Options for an ssh nobody can answer: every one the app runs in the
/// background. Windows only: a CREATE_NO_WINDOW child still gets a hidden
/// console, and Win32-OpenSSH reads a passphrase, password or host-key answer
/// from it, blocking forever. On Unix the app has no controlling tty, so ssh
/// already fails rather than asks.
pub fn ssh_batch_opts() -> Vec<String> {
    #[cfg(windows)]
    {
        vec!["-o".into(), "BatchMode=yes".into()]
    }
    #[cfg(unix)]
    {
        Vec::new()
    }
}

/// ssh connection args for a NON-interactive exec (git/file subprocesses). Same
/// ControlMaster socket reuse as `ssh_args`, but WITHOUT `-t`: a pty would
/// translate LF to CRLF and corrupt binary blobs and porcelain `-z` output, so
/// these paths must stay tty-less.
pub fn ssh_exec_args(ssh: &SshSettings) -> Vec<String> {
    let mut args = ssh_batch_opts();
    args.extend(ssh_conn_opts());
    push_port_and_key(&mut args, ssh, "-p");
    args.push(format!("{}@{}", ssh.user, ssh.host));
    args
}

/// scp options that piggyback on the same ControlMaster socket ssh_args uses,
/// so an scp call from a long-lived terminal session reuses the auth. Note `-P`
/// (capital) for the port, unlike ssh's `-p`; no `-t`.
pub fn scp_args(ssh: &SshSettings) -> Vec<String> {
    let mut args = ssh_batch_opts();
    args.extend(ssh_conn_opts());
    push_port_and_key(&mut args, ssh, "-P");
    args
}

/// Local hostname, "" on failure.
pub fn hostname() -> String {
    crate::sys::hostname().unwrap_or_default()
}

pub fn hostname_or_mac() -> String {
    let h = hostname();
    if h.is_empty() {
        "mac".into()
    } else {
        h
    }
}

/// Keep [A-Za-z0-9-_]; map everything else to '-'. Empty result -> "mac".
pub fn sanitize_host(host: &str) -> String {
    let mut out = String::with_capacity(host.len());
    for c in host.chars() {
        if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
            out.push(c);
        } else {
            out.push('-');
        }
    }
    if out.is_empty() {
        "mac".into()
    } else {
        out
    }
}

/// All command strings for a project (services + actions + child actions),
/// for the import-issue tool scan. Uses the resolved map (incl. extends/global).
pub fn project_cmd_strings(file_name: &str) -> Vec<String> {
    let mut out = Vec::new();
    if let Ok(info) = spawn_info(file_name) {
        for s in info.services.values() {
            out.push(s.cmd.clone());
        }
    }
    for a in resolve_action_map(file_name).values() {
        out.push(a.cmd.clone());
        for child in a.actions.values() {
            out.push(child.clone().into_full().cmd);
        }
    }
    out
}

/// Tilde paths emit a "$HOME" segment the REMOTE shell expands; else literal.
pub(crate) fn quote_remote_path(p: &str) -> String {
    if p.is_empty() {
        return String::new();
    }
    if p == "~" {
        return "\"$HOME\"".into();
    }
    if let Some(rest) = p.strip_prefix("~/") {
        return format!("\"$HOME\"{}", shell_quote(&format!("/{rest}")));
    }
    shell_quote(p)
}

/// Resolve cwd against the remote base dir; absolute/tilde cwd wins verbatim.
pub(crate) fn join_remote_dir(dir: &str, cwd: &str) -> String {
    let cwd = cwd.trim().trim_end_matches('/');
    let dir = dir.trim().trim_end_matches('/');
    if cwd.is_empty() {
        return dir.to_string();
    }
    if cwd.starts_with('/') || cwd.starts_with('~') {
        return cwd.to_string();
    }
    if dir.is_empty() {
        return cwd.to_string();
    }
    format!("{dir}/{cwd}")
}

pub fn build_local_script(env: &BTreeMap<String, String>, cmd: &str) -> String {
    let mut parts: Vec<String> = Vec::new();
    for (k, v) in env {
        parts.push(format!("export {k}={}", shell_quote(v)));
    }
    let cmd = crate::shellgroup::grouped(cmd);
    if !cmd.is_empty() {
        parts.push(cmd);
    }
    parts.join(" && ")
}

/// config.TrimTail: trim whitespace, then keep the last `n` bytes prefixed with
/// "...". Go byte-slices; we walk forward to the next char boundary to avoid a
/// panic on a multibyte tail (stays within the n-byte budget).
pub fn trim_tail(out: &[u8], n: usize) -> String {
    let lossy = String::from_utf8_lossy(out);
    let s = lossy.trim();
    if s.len() <= n {
        return s.to_string();
    }
    let mut start = s.len() - n;
    while start < s.len() && !s.is_char_boundary(start) {
        start += 1;
    }
    format!("...{}", &s[start..])
}

fn build_remote_script(remote_dir: &str, env: &BTreeMap<String, String>, cmd: &str) -> String {
    let body = build_local_script(env, cmd);
    if remote_dir.is_empty() {
        return body;
    }
    let cd = format!("cd {}", quote_remote_path(remote_dir));
    if body.is_empty() {
        return cd;
    }
    format!("{cd} && {body}")
}

fn wrap_as_login_shell(script: &str) -> String {
    if script.trim().is_empty() {
        return String::new();
    }
    format!("bash -ilc {}", shell_quote(script))
}

/// Local cwd for the ssh client / pane spawn ($HOME preferred, else root).
pub fn remote_local_spawn_dir(root: &str) -> String {
    match dirs::home_dir() {
        Some(h) if !h.as_os_str().is_empty() => h.to_string_lossy().into_owned(),
        _ => root.to_string(),
    }
}

/// Full ssh argv for spawning in a PTY (terminals).
pub fn ssh_command_argv(
    ssh: &SshSettings,
    cwd: &str,
    env: &BTreeMap<String, String>,
    inner_cmd: &str,
) -> Vec<String> {
    let mut argv = vec!["ssh".to_string()];
    argv.extend(ssh_args(ssh));
    let script = build_remote_script(&join_remote_dir(&ssh.dir, cwd), env, inner_cmd);
    let wrapped = wrap_as_login_shell(&script);
    if !wrapped.is_empty() {
        argv.push(wrapped);
    }
    argv
}

/// Same as ssh_command_argv but as one shell line (the wrapped script quoted
/// again) to be typed into a pane's shell, which re-parses the line into argv.
pub fn ssh_command_line(
    ssh: &SshSettings,
    cwd: &str,
    env: &BTreeMap<String, String>,
    inner_cmd: &str,
) -> String {
    let mut argv = vec!["ssh".to_string()];
    #[cfg(unix)]
    argv.extend(ssh_args(ssh));
    // Git Bash re-parses the line, and a Windows key path is full of backslashes.
    #[cfg(windows)]
    argv.extend(ssh_args(ssh).iter().map(|a| shell_quote(a)));
    let script = build_remote_script(&join_remote_dir(&ssh.dir, cwd), env, inner_cmd);
    let wrapped = wrap_as_login_shell(&script);
    if !wrapped.is_empty() {
        argv.push(shell_quote(&wrapped));
    }
    argv.join(" ")
}

/// desktop/socket.go SocketPath(). Debug builds bind their own socket so a dev
/// instance and the installed app can run side by side: each injects its path
/// via LPM_SOCKET_PATH, so hooks and the CLI follow the owning instance.
pub fn socket_path() -> String {
    let name = if cfg!(debug_assertions) {
        "lpm-dev.sock"
    } else {
        "lpm.sock"
    };
    lpm_dir().join(name).to_string_lossy().into_owned()
}

/// Second, restricted status socket that remote (SSH) hosts reach over an
/// `ssh -R` forward. Only status verbs are served here — never the project
/// control verbs — so a remote host can't drive the Mac (socketsrv.rs).
pub fn remote_socket_path() -> String {
    // Named per build like socket_path: a dev build and the installed app share
    // ~/.lpm, and one name had each binding or deleting the other's.
    let name = if cfg!(debug_assertions) {
        "lpm-remote-dev.sock"
    } else {
        "lpm-remote.sock"
    };
    lpm_dir().join(name).to_string_lossy().into_owned()
}

/// (expanded root, is_remote) for a project, for terminal spawning.
pub fn project_root(name: &str) -> Result<(String, bool), String> {
    let y = parse_project_yaml(name)?;
    let is_remote = y
        .ssh
        .as_ref()
        .map(|s| !s.host.is_empty() && !s.user.is_empty())
        .unwrap_or(false);
    Ok((expand_home(&y.root), is_remote))
}

/// Where a project on this computer is; None for one on another.
pub fn local_root(name: &str) -> Option<String> {
    if name == RESERVED_PROJECT_NAME {
        return Some(global_root());
    }
    match project_root(name) {
        Ok((root, false)) => Some(root),
        _ => None,
    }
}

pub struct TerminalSpawn {
    pub cmd: String,
    pub cwd: String,
    pub env: BTreeMap<String, String>,
}

/// Resolve a named terminal action: an entry under `terminals:` (implicitly a
/// terminal) or one under `actions:` with `type: terminal`. The name may be a
/// `parent:child` composite (a nested action) — same lookup as
/// action_ports_and_conflict / resolve_action_full. Returns None when the name resolves to a non-terminal
/// action or doesn't exist at all (callers fall back to a plain shell).
pub fn resolve_terminal_action(project: &str, name: &str) -> Result<Option<TerminalSpawn>, String> {
    // Use the fully resolved map so global/extends terminal entries launch too.
    let map = resolve_action_map(project);
    Ok(lookup_action(&map, name)
        .filter(|a| a.kind == "terminal")
        .map(|a| TerminalSpawn {
            cmd: a.cmd,
            cwd: a.cwd,
            env: a.env,
        }))
}

/// Look up an action by name in an already-resolved map, handling arbitrarily
/// deep colon-separated paths like `Build:iOS:Release` (parent inheritance is
/// applied at each level). Shared by every action consumer so they treat names
/// identically.
fn lookup_action(map: &BTreeMap<String, ActionFull>, name: &str) -> Option<ActionFull> {
    let mut segments = name.split(':');
    let first = segments.next()?;
    let mut current = map.get(first)?.clone();
    for seg in segments {
        let child = current.actions.get(seg)?.clone().into_full();
        current = resolved_child(&current, &child);
    }
    Some(current)
}

// ---- action resolution engine (config.ResolvedActions / toProjectInfo) ------
// Bounded port: project actions+terminals (+ one extends-template flatten),
// duplicate->parent inheritance, the repo .lpm.yml merge, and the global.yml
// merge. DEFERRED: recursive template extends, repo-level
// extends resolved relative to the repo dir.

#[derive(serde::Serialize, Clone, Default)]
pub struct ActionInputOption {
    pub label: String,
    pub value: String,
    #[serde(rename = "configLabel", skip_serializing_if = "String::is_empty")]
    pub config_label: String,
}

#[derive(serde::Serialize, Clone, Default)]
pub struct ActionInputInfo {
    pub key: String,
    pub label: String,
    #[serde(rename = "configLabel", skip_serializing_if = "String::is_empty")]
    pub config_label: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub required: bool,
    pub placeholder: String,
    pub default: String,
    pub persist: bool,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub options: Vec<ActionInputOption>,
}

#[derive(serde::Serialize, Clone, Default)]
pub struct ActionInfo {
    pub name: String,
    pub label: String,
    /// The label as written, present only when `label` was rendered from it.
    #[serde(rename = "configLabel", skip_serializing_if = "String::is_empty")]
    pub config_label: String,
    /// `cmd` as written, when this computer runs another of its commands.
    #[serde(rename = "configCmd", skip_serializing_if = "String::is_empty")]
    pub config_cmd: String,
    #[serde(skip)]
    pub label_refresh: String,
    #[serde(
        rename = "labelRefreshOnHover",
        skip_serializing_if = "std::ops::Not::not"
    )]
    pub label_refresh_on_hover: bool,
    #[serde(skip)]
    pub label_refresh_on_change: bool,
    /// The emoji as written, present (even empty) only when `emoji` was
    /// rendered, so an edit form never saves a command's emoji as the fallback.
    #[serde(rename = "configEmoji", skip_serializing_if = "Option::is_none")]
    pub config_emoji: Option<String>,
    /// The `<svg>` the button draws as an image in place of its text label, already
    /// rendered; empty when there's none or its command printed nothing.
    #[serde(rename = "labelSvg", skip_serializing_if = "String::is_empty")]
    pub label_svg: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub emoji: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub color: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub shortcut: String,
    /// The repo's shortcut as written, while it waits to be allowed, so an edit
    /// form doesn't take it for a missing one.
    #[serde(rename = "configShortcut", skip_serializing_if = "String::is_empty")]
    pub config_shortcut: String,
    /// The repo's file would change this action of the user's once allowed.
    #[serde(rename = "repoWaits", skip_serializing_if = "std::ops::Not::not")]
    pub repo_waits: bool,
    pub cmd: String,
    pub cwd: String,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub port: Vec<i64>,
    #[serde(rename = "portConflict", skip_serializing_if = "String::is_empty")]
    pub port_conflict: String,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub env: BTreeMap<String, String>,
    pub confirm: bool,
    pub display: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub layer: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub primary: String,
    #[serde(skip_serializing_if = "String::is_empty")]
    pub prompt: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub reuse: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub position: Option<f64>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub inputs: Vec<ActionInputInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub popup: Option<popup::PopupInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub app: Option<popup::AppInfo>,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub children: Vec<ActionInfo>,
}

fn terminal_to_action(mut a: ActionFull) -> ActionFull {
    if a.kind.is_empty() {
        a.kind = "terminal".into();
    }
    a
}

fn load_actions_yaml(path: &std::path::Path) -> Option<ActionsYaml> {
    serde_norway::from_slice(&std::fs::read(path).ok()?).ok()
}

/// A repo's `.lpm.yml` can name a template too. A path in it would reach a file
/// outside the folder, its commands run without the ask repo_trust.rs makes.
fn template_actions_path(name: &str) -> Option<PathBuf> {
    if !is_bare_file_name(name) {
        return None;
    }
    for ext in ["yml", "yaml"] {
        let p = templates_dir().join(format!("{name}.{ext}"));
        if p.exists() {
            return Some(p);
        }
    }
    None
}

fn is_bare_file_name(name: &str) -> bool {
    !name.is_empty()
        && !name.contains(['/', '\\'])
        && !matches!(name, "." | "..")
        && !(cfg!(windows) && name.contains(':'))
}

/// actions (highest) over terminals (kind defaults to "terminal").
fn build_base_layer(y: &ActionsYaml) -> BTreeMap<String, ActionFull> {
    let mut m: BTreeMap<String, ActionFull> = BTreeMap::new();
    for (k, def) in &y.actions {
        m.insert(k.clone(), def.clone().into_full());
    }
    for (k, def) in &y.terminals {
        m.entry(k.clone())
            .or_insert_with(|| terminal_to_action(def.clone().into_full()));
    }
    m
}

/// A layer + one flatten pass of its `extends` templates (declaring layer wins).
fn build_layer(y: &ActionsYaml) -> BTreeMap<String, ActionFull> {
    let mut m = build_base_layer(y);
    extend_layer(&mut m, y);
    m
}

fn extend_layer(m: &mut BTreeMap<String, ActionFull>, y: &ActionsYaml) {
    for tref in &y.extends {
        if let Some(tp) = template_actions_path(tref) {
            if let Some(ty) = load_actions_yaml(&tp) {
                merge_action_fallback(m, build_base_layer(&ty));
            }
        }
    }
}

/// The repo's `.lpm.yml` layer, its own popups and apps marked as the repo's
/// and what waits to be allowed left out (the user's templates it extends are
/// neither). `bytes` is the file `y` was read from, `above` and `below` the
/// user's own layers around it.
fn build_repo_layer(
    y: &ActionsYaml,
    bytes: &[u8],
    above: &BTreeMap<String, ActionFull>,
    below: &BTreeMap<String, ActionFull>,
    allowed: &BTreeSet<String>,
) -> (BTreeMap<String, ActionFull>, repo_reach::Waiting) {
    let mut m = build_base_layer(y);
    m.values_mut().for_each(mark_repo);
    let waiting = repo_reach::hold(&mut m, bytes, above, below, allowed);
    extend_layer(&mut m, y);
    (m, waiting)
}

fn mark_repo(action: &mut ActionFull) {
    if let Some(def) = action.popup.as_mut() {
        def.repo = true;
    }
    if let Some(popup::AppDef::Page(def)) = action.app.as_mut() {
        def.repo = true;
    }
    for child in action.actions.values_mut() {
        if let ActionDef::Full(full) = child {
            mark_repo(full);
        }
    }
}

/// `dst` (higher precedence) wins; missing keys come from `src`, present keys
/// inherit only zero-valued `dst` fields.
fn merge_action_fallback(
    dst: &mut BTreeMap<String, ActionFull>,
    src: BTreeMap<String, ActionFull>,
) {
    for (k, s) in src {
        match dst.get_mut(&k) {
            None => {
                dst.insert(k, s);
            }
            Some(d) => merge_action(d, &s),
        }
    }
}

fn merge_action(d: &mut ActionFull, s: &ActionFull) {
    if d.cmd.is_empty() {
        d.cmd = s.cmd.clone();
        d.written_cmd = s.written_cmd.clone();
    }
    if d.label.is_empty() {
        d.label = s.label.clone();
    }
    if d.label_refresh.is_empty() {
        d.label_refresh = s.label_refresh.clone();
    }
    if !d.label_refresh_on_hover {
        d.label_refresh_on_hover = s.label_refresh_on_hover;
    }
    if !d.label_refresh_on_change {
        d.label_refresh_on_change = s.label_refresh_on_change;
    }
    if d.label_svg.is_empty() {
        d.label_svg = s.label_svg.clone();
    }
    if d.emoji.is_empty() {
        d.emoji = s.emoji.clone();
    }
    if d.color.is_empty() {
        d.color = s.color.clone();
    }
    if d.shortcut.is_empty() {
        d.shortcut = s.shortcut.clone();
    }
    if d.cwd.is_empty() {
        d.cwd = s.cwd.clone();
    }
    if d.port.is_empty() {
        d.port = s.port.clone();
    }
    if d.port_conflict.is_empty() {
        d.port_conflict = s.port_conflict.clone();
    }
    if d.env.is_empty() {
        d.env = s.env.clone();
    }
    if !d.confirm {
        d.confirm = s.confirm; // false = inherit (can't flip true->false; faithful to Go)
    }
    if d.display.is_empty() {
        d.display = s.display.clone();
    }
    if d.layer.is_empty() {
        d.layer = s.layer.clone();
    }
    if d.primary.is_empty() {
        d.primary = s.primary.clone();
    }
    if d.prompt.is_empty() {
        d.prompt = s.prompt.clone();
    }
    if d.kind.is_empty() {
        d.kind = s.kind.clone();
    }
    if !d.reuse {
        d.reuse = s.reuse;
    }
    if d.mode.is_empty() {
        d.mode = s.mode.clone();
    }
    if d.position.is_none() {
        d.position = s.position;
    }
    if d.inputs.is_empty() {
        d.inputs = s.inputs.clone();
    }
    if d.popup.is_none() {
        d.popup = s.popup.clone();
    }
    if d.app.is_none() {
        d.app = s.app.clone();
    }
    if d.actions.is_empty() {
        d.actions = s.actions.clone();
    }
}

fn resolve_action_map(file_name: &str) -> BTreeMap<String, ActionFull> {
    resolve_action_layers(file_name).0
}

/// Resolved action map: project (+extends) > parent (duplicate) > repo >
/// global, and what of the repo's waits to be allowed (repo_reach.rs).
fn resolve_action_layers(file_name: &str) -> (BTreeMap<String, ActionFull>, repo_reach::Waiting) {
    let mut map = match load_actions_yaml(&project_path(file_name)) {
        Some(y) => build_layer(&y),
        None => BTreeMap::new(),
    };
    let parent = peek_parent(file_name);
    if let Some(parent) = &parent {
        if let Some(py) = load_actions_yaml(&project_path(parent)) {
            merge_action_fallback(&mut map, build_layer(&py));
        }
    }
    let global = load_actions_yaml(&global_path())
        .map(|gy| build_layer(&gy))
        .unwrap_or_default();
    // Repo <root>/.lpm.yml actions/terminals (local projects only): under the
    // user project, over global. Matches Go ApplyDefaults' repo layer.
    let mut waiting = repo_reach::Waiting::new();
    if let Some((root, bytes, ry)) = repo_actions_yaml(file_name) {
        let allowed = repo_reach::allowed(&root, parent.as_deref());
        let (repo, held) = build_repo_layer(&ry, &bytes, &map, &global, &allowed);
        waiting = held;
        merge_action_fallback(&mut map, repo);
    }
    merge_action_fallback(&mut map, global);
    (map, waiting)
}

fn repo_actions_yaml(file_name: &str) -> Option<(String, Vec<u8>, ActionsYaml)> {
    let (root, is_remote) = project_root(file_name).ok()?;
    if is_remote || root.is_empty() {
        return None;
    }
    let bytes = std::fs::read(std::path::Path::new(&root).join(".lpm.yml")).ok()?;
    let yaml = serde_norway::from_slice(&bytes).ok()?;
    Some((root, bytes, yaml))
}

/// Working-tree dirs never worth watching/syncing (build output, deps, editor
/// state). Shared by the git file-watcher (git.rs) and the sshsync rsync mirror.
pub const IGNORED_WATCH_DIRS: &[&str] = &[
    "node_modules",
    "dist",
    "build",
    "out",
    "target",
    "vendor",
    ".next",
    ".nuxt",
    ".svelte-kit",
    ".turbo",
    ".cache",
    ".parcel-cache",
    ".yarn",
    ".pnpm-store",
    ".venv",
    "venv",
    "__pycache__",
    ".mypy_cache",
    ".pytest_cache",
    ".gradle",
    ".idea",
    ".vscode",
];

/// Build outputs and compiler/tool caches: regenerable and tied to the source's
/// absolute path. Skipped when duplicating a project — cloning a stale .next /
/// Turbopack cache from the original path forces a full cold recompile on the
/// copy's first run, which saturates CPU. Dependency dirs (node_modules, .venv,
/// …) are deliberately absent so a duplicate still runs without a reinstall.
pub const DUPLICATE_SKIP_DIRS: &[&str] = &[
    ".next",
    ".nuxt",
    ".svelte-kit",
    ".turbo",
    ".swc",
    ".cache",
    ".parcel-cache",
    "dist",
    "build",
    "out",
    "target",
    "__pycache__",
    ".mypy_cache",
    ".pytest_cache",
    ".gradle",
];

/// Declared service ports (port > 0) of an already-loaded project — the set the
/// port poller / PTY sniffer auto-forwards (vs. merely suggesting).
pub fn declared_service_ports_of(info: &SpawnInfo) -> std::collections::HashSet<u16> {
    info.services
        .values()
        .filter(|s| s.port > 0 && s.port <= 65535)
        .map(|s| s.port as u16)
        .collect()
}

/// As above, by project name (re-loads config). Empty on error.
pub fn declared_service_ports(name: &str) -> std::collections::HashSet<u16> {
    spawn_info(name)
        .map(|i| declared_service_ports_of(&i))
        .unwrap_or_default()
}

/// config.mergeService: project fields win; empty ones fall back to the repo.
fn merge_service(dst: &mut ServiceFull, src: &ServiceFull) {
    if dst.cmd.is_empty() {
        dst.cmd = src.cmd.clone();
        dst.written_cmd = src.written_cmd.clone();
        dst.os = src.os.clone();
    }
    if dst.cwd.is_empty() {
        dst.cwd = src.cwd.clone();
    }
    if dst.port == 0 {
        dst.port = src.port;
    }
    if dst.port_conflict.is_empty() {
        dst.port_conflict = src.port_conflict.clone();
    }
    if dst.env.is_empty() {
        dst.env = src.env.clone();
    }
    if dst.ready.is_none() {
        dst.ready = src.ready.clone();
    }
    if dst.restart.is_none() {
        dst.restart = src.restart.clone();
    }
}

/// Parse <root>/.lpm.yml as a project-shaped doc for its `services`/`profiles`
/// (actions/terminals/extends are read separately by resolve_action_map).
/// Missing or invalid -> empty, and `repo_load::error` says why it was invalid.
/// config.LoadRepo equivalent (services+profiles).
fn load_repo_yaml(root: &str) -> ProjectYaml {
    if root.is_empty() {
        return ProjectYaml::default();
    }
    let path = std::path::Path::new(root).join(".lpm.yml");
    std::fs::read(&path)
        .ok()
        .and_then(|b| serde_norway::from_slice::<ProjectYaml>(&b).ok())
        .unwrap_or_default()
}

/// The services a folder's own <root>/.lpm.yml declares, by name.
pub fn repo_service_names(root: &str) -> Vec<String> {
    load_repo_yaml(root).services.into_keys().collect()
}

/// Merge repo <root>/.lpm.yml services + profiles UNDER the given maps (project
/// wins; empty service fields fall back to repo). No-op for remote/empty root.
/// `root` must already be expanded. Shared by spawn_info + to_project_info.
fn merge_repo_services_profiles(
    root: &str,
    is_remote: bool,
    services: &mut BTreeMap<String, ServiceFull>,
    profiles: &mut BTreeMap<String, Vec<String>>,
) {
    if is_remote || root.is_empty() {
        return;
    }
    let repo = load_repo_yaml(root);
    for (n, d) in repo.services {
        let full = d.into_full();
        match services.get_mut(&n) {
            Some(existing) => merge_service(existing, &full),
            None => {
                services.insert(n, full);
            }
        }
    }
    for (k, v) in repo.profiles {
        profiles.entry(k).or_insert(v);
    }
}

/// Merge a duplicate's parent project services + profiles UNDER the given maps
/// (the duplicate's own config wins). resolve_actions already inherits actions
/// from the parent; without the same for services a duplicate has no services
/// and loses its Start button.
/// Returns the parent's `copyPorts` step, read from the same parse.
fn merge_parent_services_profiles(
    file_name: &str,
    services: &mut BTreeMap<String, ServiceFull>,
    profiles: &mut BTreeMap<String, Vec<String>>,
) -> Option<i64> {
    let parent = peek_parent(file_name)?;
    let parent_yaml = parse_project_yaml(&parent).ok()?;
    let step = crate::copyports::step_of(parent_yaml.copy_ports.as_ref());
    for (n, d) in parent_yaml.services {
        let full = d.into_full();
        match services.get_mut(&n) {
            Some(existing) => merge_service(existing, &full),
            None => {
                services.insert(n, full);
            }
        }
    }
    for (k, v) in parent_yaml.profiles {
        profiles.entry(k).or_insert(v);
    }
    step
}

/// config.Action.ResolvedChild: child inherits parent cwd/mode; env overlaid.
fn resolved_child(parent: &ActionFull, child: &ActionFull) -> ActionFull {
    let mut c = child.clone();
    if c.cwd.is_empty() {
        c.cwd = parent.cwd.clone();
    }
    if c.mode.is_empty() {
        c.mode = parent.mode.clone();
    }
    if c.port_conflict.is_empty() {
        c.port_conflict = parent.port_conflict.clone();
    }
    // A child under a terminal parent is itself a terminal unless it says
    // otherwise — without this it serializes as a plain (non-terminal) action and
    // resolve_terminal_action's kind filter would drop it. Mirrors cwd/mode above.
    if c.kind.is_empty() && parent.kind != popup::APP_KIND {
        c.kind = parent.kind.clone();
    }
    let mut env = parent.env.clone();
    for (k, v) in &child.env {
        env.insert(k.clone(), v.clone());
    }
    c.env = env;
    c
}

// Prompt order follows `position` (the wizard emits it from the order the
// `{{key}}` tokens appear in the command), with unpositioned inputs after it in
// key order — the same rule actions and menu children already use.
fn build_input_infos(inputs: &BTreeMap<String, ActionInputDef>) -> Vec<ActionInputInfo> {
    let mut keys: Vec<String> = inputs.keys().cloned().collect();
    sort_action_names(&mut keys, |k| inputs.get(k).and_then(|i| i.position));
    keys.iter()
        .filter_map(|key| inputs.get_key_value(key))
        .map(|(key, inp)| {
            let kind = if inp.kind.is_empty() {
                "text".to_string()
            } else {
                inp.kind.clone()
            };
            let label = if inp.label.is_empty() {
                key.clone()
            } else {
                inp.label.clone()
            };
            let options = inp
                .options
                .iter()
                .map(|o| match o {
                    ActionInputOptionDef::Scalar(s) => ActionInputOption {
                        label: s.clone(),
                        value: s.clone(),
                        ..Default::default()
                    },
                    ActionInputOptionDef::Full { label, value } => ActionInputOption {
                        label: label.clone(),
                        value: value.clone(),
                        ..Default::default()
                    },
                })
                .collect();
            ActionInputInfo {
                key: key.clone(),
                label,
                kind,
                required: inp.required,
                placeholder: inp.placeholder.clone(),
                default: inp.default.clone(),
                persist: inp.persist,
                options,
                ..Default::default()
            }
        })
        .collect()
}

pub(crate) fn sort_action_names(names: &mut [String], pos_of: impl Fn(&str) -> Option<f64>) {
    names.sort_by(|a, b| match (pos_of(a), pos_of(b)) {
        (Some(pa), Some(pb)) => pa
            .partial_cmp(&pb)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| a.cmp(b)),
        (Some(_), None) => std::cmp::Ordering::Less,
        (None, Some(_)) => std::cmp::Ordering::Greater,
        (None, None) => a.cmp(b),
    });
}

/// The map's values in `sort_action_names` order.
pub(crate) fn sorted_by_position<T>(
    mut map: BTreeMap<String, T>,
    pos_of: impl Fn(&T) -> Option<f64>,
) -> Vec<T> {
    let mut names: Vec<String> = map.keys().cloned().collect();
    sort_action_names(&mut names, |name| {
        map.get(name).and_then(|value| pos_of(value))
    });
    names
        .into_iter()
        .filter_map(|name| map.remove(&name))
        .collect()
}

// `id` may be composite (`parent:child`) for menu children; `name` is the
// plain action name the label falls back to.
fn action_to_info(id: &str, name: &str, act: &ActionFull) -> ActionInfo {
    let label = if act.label.is_empty() {
        name.to_string()
    } else {
        act.label.clone()
    };
    ActionInfo {
        name: id.to_string(),
        label,
        config_label: String::new(),
        label_refresh: act.label_refresh.clone(),
        label_refresh_on_hover: act.label_refresh_on_hover,
        label_refresh_on_change: act.label_refresh_on_change,
        config_emoji: None,
        label_svg: act.label_svg.clone(),
        emoji: act.emoji.clone(),
        color: act.color.clone(),
        shortcut: act.shortcut.clone(),
        config_shortcut: String::new(),
        repo_waits: false,
        cmd: act.cmd.clone(),
        config_cmd: os_cmd::config_cmd(&act.written_cmd, &act.cmd),
        cwd: act.cwd.clone(),
        port: act.port.to_vec(),
        port_conflict: act.port_conflict.clone(),
        env: act.env.clone(),
        confirm: act.confirm,
        display: act.display.clone(),
        layer: act.layer.clone(),
        primary: act.primary.clone(),
        prompt: act.prompt.clone(),
        kind: if popup::opens_app(&act.kind, act.app.as_ref()) {
            popup::APP_KIND.into()
        } else {
            act.kind.clone()
        },
        reuse: act.reuse,
        position: act.position,
        inputs: build_input_infos(&act.inputs),
        popup: act.popup.as_ref().map(popup::PopupInfo::from),
        app: popup::app_info(&act.kind, act.app.as_ref(), act.popup.as_ref()),
        children: vec![],
    }
}

fn build_action_info(path: &str, key: &str, act: &ActionFull) -> ActionInfo {
    let mut info = action_to_info(path, key, act);
    if !act.actions.is_empty() {
        let children: BTreeMap<String, ActionFull> = act
            .actions
            .iter()
            .map(|(k, d)| (k.clone(), resolved_child(act, &d.clone().into_full())))
            .collect();
        let mut cnames: Vec<String> = children.keys().cloned().collect();
        sort_action_names(&mut cnames, |cn| children.get(cn).and_then(|a| a.position));
        info.children = cnames
            .iter()
            .map(|cn| build_action_info(&format!("{path}:{cn}"), cn, &children[cn]))
            .collect();
    }
    info
}

fn mark_waiting(info: &mut ActionInfo, waiting: &repo_reach::Waiting) {
    match waiting.get(&info.name).map(|wait| &wait.shortcut) {
        Some(Some(shortcut)) => info.config_shortcut = shortcut.clone(),
        Some(None) => info.repo_waits = true,
        None => {}
    }
    for child in &mut info.children {
        mark_waiting(child, waiting);
    }
}

/// Sorted ActionInfo list (full recursive children) as JSON values, labels
/// rendered for `ctx`.
fn action_infos(
    (resolved, waiting): &(BTreeMap<String, ActionFull>, repo_reach::Waiting),
    ctx: &crate::action_labels::Ctx,
) -> Vec<Value> {
    let mut names: Vec<String> = resolved.keys().cloned().collect();
    sort_action_names(&mut names, |n| resolved.get(n).and_then(|a| a.position));
    let mut infos: Vec<ActionInfo> = names
        .iter()
        .map(|name| build_action_info(name, name, &resolved[name]))
        .collect();
    infos
        .iter_mut()
        .for_each(|info| mark_waiting(info, waiting));
    crate::action_labels::apply(ctx, &mut infos);
    infos
        .into_iter()
        .map(|info| serde_json::to_value(info).unwrap_or(Value::Null))
        .collect()
}

// ---- run-state resolution (projects.go / config.go) -------------------------

/// config.ServicesForProfile: empty profile -> "default"; explicit profile list
/// when defined; else all service names (sorted — caller passes sorted slice).
pub fn services_for_profile(
    profiles: &BTreeMap<String, Vec<String>>,
    all_names: &[String],
    profile: &str,
) -> Vec<String> {
    let p = if profile.is_empty() {
        "default"
    } else {
        profile
    };
    match profiles.get(p) {
        Some(names) => names.clone(),
        None => all_names.to_vec(),
    }
}

/// What a start of `requested` brings up when `left_out` stay off: what those
/// need elsewhere is already on their ports, so their dependents start too.
pub fn expand_without(
    services: &BTreeMap<String, ServiceFull>,
    requested: &[String],
    left_out: &[String],
) -> Result<Vec<String>, String> {
    let kept: Vec<String> = requested
        .iter()
        .filter(|name| !left_out.contains(name))
        .cloned()
        .collect();
    let mut trimmed = services.clone();
    for svc in trimmed.values_mut() {
        svc.depends_on.retain(|dep| !left_out.contains(dep));
    }
    expand_service_deps(&trimmed, &kept)
}

/// Expand a requested service set into its transitive-dependency closure in
/// topological order (each service's `dependsOn` entries start before it). The
/// incoming order is preserved among services with no dependency relation, the
/// result is deduped, and every reachable name is included exactly once.
///
/// Errors when a `dependsOn` entry names a service the project doesn't define,
/// when a requested name is unknown, or when the dependencies form a cycle
/// (a self-dependency is the degenerate cycle). Callers on state-read paths
/// fall back to the unexpanded list on error; start paths surface it.
pub fn expand_service_deps(
    services: &BTreeMap<String, ServiceFull>,
    requested: &[String],
) -> Result<Vec<String>, String> {
    fn visit(
        name: &str,
        services: &BTreeMap<String, ServiceFull>,
        done: &mut HashSet<String>,
        stack: &mut Vec<String>,
        out: &mut Vec<String>,
    ) -> Result<(), String> {
        if done.contains(name) {
            return Ok(());
        }
        if let Some(from) = stack.iter().position(|s| s == name) {
            let mut cycle = stack[from..].to_vec();
            cycle.push(name.to_string());
            return Err(format!("service dependency cycle: {}", cycle.join(" -> ")));
        }
        let svc = services
            .get(name)
            .ok_or_else(|| format!("service {name:?} not found"))?;
        stack.push(name.to_string());
        for dep in &svc.depends_on {
            if !services.contains_key(dep) {
                return Err(format!(
                    "service {name:?} depends on unknown service {dep:?}"
                ));
            }
            visit(dep, services, done, stack, out)?;
        }
        stack.pop();
        done.insert(name.to_string());
        out.push(name.to_string());
        Ok(())
    }

    let mut done = HashSet::new();
    let mut stack = Vec::new();
    let mut out = Vec::new();
    for name in requested {
        visit(name, services, &mut done, &mut stack, &mut out)?;
    }
    Ok(out)
}

fn running_service_names(
    services: &BTreeMap<String, ServiceFull>,
    profiles: &BTreeMap<String, Vec<String>>,
    state: &RunState,
) -> Vec<String> {
    if !state.services.is_empty() {
        return state.services.clone();
    }
    let all: Vec<String> = services.keys().cloned().collect();
    let base = services_for_profile(profiles, &all, &state.profile);
    expand_service_deps(services, &base).unwrap_or(base)
}

/// projects.go matchProfile: the profile whose expanded service set exactly
/// equals the running set, or "" if none matches. Profiles are expanded so an
/// auto-included dependency doesn't stop a profile from matching.
fn match_profile(
    services: &BTreeMap<String, ServiceFull>,
    profiles: &BTreeMap<String, Vec<String>>,
    running: &[String],
) -> String {
    if running.is_empty() {
        return String::new();
    }
    let runset: HashSet<&String> = running.iter().collect();
    for (name, svcs) in profiles {
        let expanded = match expand_service_deps(services, svcs) {
            Ok(e) => e,
            Err(_) => continue,
        };
        if expanded.len() == running.len() && expanded.iter().all(|s| runset.contains(s)) {
            return name.clone();
        }
    }
    String::new()
}

/// Builds a ProjectInfo JSON object (camelCase, matching desktop/projects.go).
/// Arrays are always present so the frontend's `.length`/`.map` calls are safe.
fn to_project_info(
    file_name: &str,
    mut yaml: ProjectYaml,
    running: bool,
    state: &RunState,
) -> Value {
    let session = if yaml.name.is_empty() {
        file_name.to_string()
    } else {
        yaml.name.clone()
    };
    let ssh = yaml.ssh.clone().unwrap_or_default();
    let is_remote = ssh.is_remote();
    // Remote projects expose their SSH-host directory as `root`; the frontend
    // echoes it back as the `cwd` for git/file commands, where the sshexec
    // resolver (via this same helper) recognizes it and routes over SSH.
    let root = frontend_root(&yaml.root, &ssh);

    // Normalize services into a name->full map (BTreeMap keys are sorted).
    let mut services: BTreeMap<String, ServiceFull> = yaml
        .services
        .into_iter()
        .map(|(n, d)| (n, d.into_full()))
        .collect();
    let pinned = crate::copyports_app::pinned(&services);
    // Merge the repo <root>/.lpm.yml services + profiles UNDER the user project.
    // Without this, projects whose services live in committed repo config show
    // no services -> no Start button.
    let parent_step = merge_parent_services_profiles(file_name, &mut services, &mut yaml.profiles);
    merge_repo_services_profiles(&root, is_remote, &mut services, &mut yaml.profiles);
    let shift = project_shift(
        &yaml.parent_name,
        &yaml.copy_ports,
        &yaml.copy_slot,
        parent_step,
    );
    let moved = crate::copyports_app::move_services(shift, &mut services, &pinned);
    let all_names: Vec<String> = services.keys().cloned().collect();
    let recovered_state = if running {
        crate::services::run_state_from_session(&session, services.keys())
    } else {
        None
    };
    let state = recovered_state.as_ref().unwrap_or(state);

    let service_info = |name: &str| -> Value {
        let svc = services.get(name).cloned().unwrap_or_default();
        let mut info = json!({
            "name": name,
            "cmd": svc.cmd,
            "cwd": svc.cwd,
            "port": svc.port,
            "portConflict": svc.port_conflict,
            "env": svc.env,
            "dependsOn": svc.depends_on,
            "ready": svc.ready.as_ref().map(|r| r.to_json(svc.port)),
            "restart": svc.restart.as_ref().is_some_and(|r| r.on_crash() == Ok(true)),
        });
        if let Some(map) = info.as_object_mut() {
            let written = os_cmd::config_cmd(&svc.written_cmd, &svc.cmd);
            if !written.is_empty() {
                map.insert("configCmd".into(), Value::String(written));
            }
            if let Some(base) = moved.base_of(name) {
                map.insert("configPort".into(), json!(base));
            }
            svc.os.write_json(map);
        }
        info
    };
    let all_services: Vec<Value> = all_names.iter().map(|n| service_info(n)).collect();

    // services == the resolved running list (frontend gates display on `running`).
    let running_names = running_service_names(&services, &yaml.profiles, state);
    // A service whose line has ended keeps its pane (and so its place here)
    // until it is restarted or stopped; `exited` says it is not running.
    let ended = if running {
        crate::sessions::ended_services(&session)
    } else {
        Default::default()
    };
    let phases = if running {
        crate::readiness::phases(file_name)
    } else {
        Default::default()
    };
    let restarts = if running {
        crate::autorestart::states(file_name)
    } else {
        Default::default()
    };
    let running_services: Vec<Value> = running_names
        .iter()
        .map(|n| {
            let mut info = service_info(n);
            crate::readiness::annotate(&mut info, phases.get(n), ended.get(n));
            crate::autorestart::annotate(&mut info, restarts.get(n));
            info
        })
        .collect();

    let active_profile = if !state.profile.is_empty() {
        state.profile.clone()
    } else if running {
        match_profile(&services, &yaml.profiles, &running_names)
    } else {
        String::new()
    };

    let profiles: Vec<Value> = yaml
        .profiles
        .iter()
        .map(|(pname, names)| json!({ "name": pname, "services": names }))
        .collect();

    let actions = resolve_action_layers(file_name);
    let mut held = repo_trust::held(&root, is_remote);
    if !yaml.parent_name.is_empty() {
        crate::copy_scripts::drop_held_entries(&mut held);
    }
    let mut info = json!({
        "name": file_name,
        "session": session,
        "root": root,
        "label": yaml.label,
        "running": running,
        "services": running_services,
        "allServices": all_services,
        "actions": action_infos(
            &actions,
            &crate::action_labels::Ctx {
                project: file_name,
                root: &root,
                ssh: is_remote.then_some(&ssh),
                held: &held,
            },
        ),
        "zones": crate::zones::resolve_zones_with(
            file_name,
            Some(yaml.parent_name.as_str()).filter(|parent| !parent.is_empty()),
            &expand_home(&yaml.root),
            is_remote,
        ),
        "profiles": profiles,
        "activeProfile": active_profile,
        "lastProfile": crate::lastprofile::of(file_name, &yaml.profiles),
        "statusEntries": [],
        "parentName": yaml.parent_name,
        "worktree": yaml.worktree,
        "isRemote": is_remote,
    });
    if is_remote {
        info["sshHost"] = json!(ssh.host);
    }
    if crate::project_folder::is_gone(&root, is_remote) {
        info["folderGone"] = json!(collapse_home(&root));
    }
    if let Some(branch) = own_worktree_branch(yaml.worktree_branch.as_ref()) {
        info["worktreeBranch"] = json!(branch);
    }
    let dropped = check::project_dropped_actions(file_name, &expand_home(&yaml.root), is_remote);
    if !dropped.is_empty() {
        info["actionErrors"] = json!(dropped);
    }
    if let Some(broken) = repo_load::error(&root, is_remote) {
        info["repoConfigError"] = json!(broken);
    }
    held.extend(repo_reach::entries(actions.1));
    if !held.is_empty() {
        info["heldCommands"] = json!(held);
    }
    if let Some(ws) = work_status_json(yaml.work_status.take()) {
        info["workStatus"] = ws;
    }
    if let Some(about) = project_about(yaml.about.as_ref()) {
        info["about"] = json!(about);
    }
    if let Some(account) = yaml.claude_account.take() {
        info["claudeAccount"] = json!(account);
    }
    if let Some(list) = yaml.claude_accounts.take() {
        info["claudeAccounts"] = json!(crate::claude_choice::account_list(&list));
    }
    if let Some(account) = yaml.codex_account.as_ref().and_then(text_value) {
        info["codexAccount"] = json!(account);
    }
    if let Some(auto_pull) = yaml
        .auto_pull
        .as_ref()
        .and_then(serde_norway::Value::as_bool)
    {
        info["autoPull"] = json!(auto_pull);
    }
    if let Some(shift) = shift {
        info["copyPorts"] = json!(shift.step);
        if shift.offset > 0 {
            info["portOffset"] = json!(shift.offset);
        }
    }
    if let Some(setup) = crate::copy_setup::of(file_name) {
        info["setup"] = json!(setup);
    }
    if let Some(installing) = crate::start_installs::of(file_name) {
        info["installing"] = json!(installing);
    }
    info
}

/// What a project's ports move by: an original's own `copyPorts`, or a copy's
/// original's with its slot. None when its original keeps copies on its ports.
fn project_shift(
    parent_name: &str,
    copy_ports: &Option<serde_norway::Value>,
    copy_slot: &Option<serde_norway::Value>,
    parent_step: Option<i64>,
) -> Option<crate::copyports::Shift> {
    use crate::copyports::{slot_of, step_of, Shift};
    if parent_name.is_empty() {
        Shift::new(step_of(copy_ports.as_ref()), None)
    } else {
        Shift::new(parent_step, slot_of(copy_slot.as_ref()))
    }
}

fn read_project(
    file_name: &str,
    running: &HashSet<String>,
    run: &HashMap<String, RunState>,
) -> Value {
    let path = projects_dir().join(format!("{file_name}.yml"));
    match std::fs::read(&path) {
        Ok(bytes) => match serde_norway::from_slice::<ProjectYaml>(&bytes) {
            Ok(y) => {
                let session = if y.name.is_empty() {
                    file_name.to_string()
                } else {
                    y.name.clone()
                };
                let is_running = running.contains(&session);
                let state = run.get(file_name).cloned().unwrap_or_default();
                to_project_info(file_name, y, is_running, &state)
            }
            Err(e) => config_error_info(file_name, &check::explain_load_error(&bytes, &e)),
        },
        Err(e) => config_error_info(file_name, &e.to_string()),
    }
}

/// Matches the Go fallback: empty arrays + configError so the UI can show the
/// error without crashing on null.
fn config_error_info(file_name: &str, err: &str) -> Value {
    json!({
        "name": file_name,
        "session": "",
        "root": "",
        "running": false,
        "services": [],
        "allServices": [],
        "actions": [],
        "zones": [],
        "profiles": [],
        "activeProfile": "",
        "statusEntries": [],
        "configError": err,
        "worktree": false,
        "isRemote": false,
    })
}

/// Project names from ~/.lpm/projects, or an error when the directory can't be
/// read. Never returns a partial listing: a per-entry error fails the whole
/// call, because callers treat a name's absence as "this project is gone" —
/// the sidebar prunes folder membership from it, so a silently short list
/// erases the user's folders.
///
/// A missing directory is not an error: that is a fresh install with no
/// projects yet, and `ensure_dirs` creates it on the first write.
pub(crate) fn try_project_names() -> Result<Vec<String>, String> {
    let dir = projects_dir();
    let entries = match std::fs::read_dir(&dir) {
        Ok(entries) => entries,
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(format!("cannot read {}: {e}", dir.display())),
    };
    let mut names: Vec<String> = Vec::new();
    for entry in entries {
        let p = entry
            .map_err(|e| format!("cannot read {}: {e}", dir.display()))?
            .path();
        if p.extension().and_then(|s| s.to_str()) == Some("yml") {
            if let Some(stem) = p.file_stem().and_then(|s| s.to_str()) {
                names.push(stem.to_string());
            }
        }
    }
    names.sort();
    Ok(names)
}

/// Best-effort name list for callers that only ask "does this name exist?" and
/// are harmless when the answer is empty. Anything that decides what to *drop*
/// must use `try_project_names` instead.
pub(crate) fn project_names() -> Vec<String> {
    try_project_names().unwrap_or_default()
}

/// The working-directory string the frontend sees as a project's `root` and
/// echoes back as the `cwd` argument to git/file commands. Local projects expose
/// their home-expanded local root; a remote project exposes its remote dir
/// verbatim — a path on the SSH host, so home-expanding it against the local
/// $HOME would be wrong. Empty when a remote project declares no dir.
pub fn frontend_root(root: &str, ssh: &SshSettings) -> String {
    if ssh.is_remote() {
        ssh.dir.trim().to_string()
    } else {
        expand_home(root)
    }
}

fn scan_remote_project_roots() -> Vec<(String, SshSettings)> {
    let mut out = Vec::new();
    for name in project_names() {
        let Ok(y) = parse_project_yaml(&name) else {
            continue;
        };
        let ssh = y.ssh.clone().unwrap_or_default();
        if !ssh.is_remote() {
            continue;
        }
        let root = frontend_root(&y.root, &ssh);
        if !root.is_empty() {
            out.push((root, ssh));
        }
    }
    out
}

/// (frontend-visible root, ssh settings) for every remote project, so a git/file
/// command's `cwd` can be routed back to its SSH host. Scans the same on-disk
/// configs the sidebar listing uses. Briefly cached: the resolver runs on every
/// git subprocess (status polling, per-file diffs), and re-parsing every project
/// YAML each call would tax the common all-local case; a newly added remote
/// project starts routing within the TTL.
pub fn remote_project_roots() -> Vec<(String, SshSettings)> {
    use std::sync::{Mutex, OnceLock};
    use std::time::{Duration, Instant};
    const TTL: Duration = Duration::from_secs(2);
    static CACHE: OnceLock<Mutex<Option<(Instant, Vec<(String, SshSettings)>)>>> = OnceLock::new();
    let cell = CACHE.get_or_init(|| Mutex::new(None));
    let mut guard = cell.lock().unwrap();
    if let Some((at, cached)) = guard.as_ref() {
        if at.elapsed() < TTL {
            return cached.clone();
        }
    }
    let fresh = scan_remote_project_roots();
    *guard = Some((Instant::now(), fresh.clone()));
    fresh
}

/// Saved project order from settings (`projectOrder`).
pub(crate) fn project_order() -> Vec<String> {
    load_settings()
        .get("projectOrder")
        .and_then(|v| v.as_array())
        .map(|a| {
            a.iter()
                .filter_map(|x| x.as_str().map(String::from))
                .collect()
        })
        .unwrap_or_default()
}

fn name_of(p: &Value) -> &str {
    p.get("name").and_then(|n| n.as_str()).unwrap_or("")
}

/// Ordered names first (in saved order), then the rest in filesystem order,
/// then duplicates regrouped under their parents.
fn apply_project_order(projects: Vec<Value>, order: &[String]) -> Vec<Value> {
    let mut by_name: HashMap<String, Value> = projects
        .iter()
        .map(|p| (name_of(p).to_string(), p.clone()))
        .collect();
    let mut ordered: Vec<Value> = Vec::with_capacity(projects.len());
    for n in order {
        if let Some(p) = by_name.remove(n) {
            ordered.push(p);
        }
    }
    for p in &projects {
        if by_name.remove(name_of(p)).is_some() {
            ordered.push(p.clone());
        }
    }
    group_duplicates_after_parents(ordered)
}

/// Place each duplicate immediately after its parent (projects.go).
fn group_duplicates_after_parents(projects: Vec<Value>) -> Vec<Value> {
    let names: HashSet<String> = projects.iter().map(|p| name_of(p).to_string()).collect();
    let mut children: HashMap<String, Vec<Value>> = HashMap::new();
    let mut stripped: Vec<Value> = Vec::new();
    for p in projects {
        let parent = p
            .get("parentName")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        if !parent.is_empty() && names.contains(&parent) {
            children.entry(parent).or_default().push(p);
        } else {
            stripped.push(p);
        }
    }
    if children.is_empty() {
        return stripped;
    }
    let mut out: Vec<Value> = Vec::new();
    for p in stripped {
        let n = name_of(&p).to_string();
        out.push(p);
        if let Some(kids) = children.remove(&n) {
            out.extend(kids);
        }
    }
    out
}

pub fn list_projects(run: &HashMap<String, RunState>) -> Result<Vec<Value>, String> {
    let running = crate::sessions::running_sessions();
    let archived = crate::project_archive::archived();
    // Fails rather than reporting an empty list when ~/.lpm/projects is
    // unreadable: the frontend prunes sidebar folders against this list.
    let projects: Vec<Value> = try_project_names()?
        .iter()
        .map(|name| read_project(name, &running, run))
        .filter(|p| !crate::project_archive::is_hidden(p, &archived))
        .collect();
    Ok(apply_project_order(projects, &project_order()))
}

pub fn get_project(name: &str, run: &HashMap<String, RunState>) -> Result<Option<Value>, String> {
    if name == RESERVED_PROJECT_NAME {
        return Ok(Some(global_project_info()));
    }
    if !project_names().iter().any(|n| n == name) {
        return Ok(None);
    }
    let running = crate::sessions::running_sessions();
    Ok(Some(read_project(name, &running, run)))
}

/// The reserved global project has no YAML file of its own — it's a
/// home-rooted local shell host whose only config-driven content is the
/// global.yml actions. spawn_info/get_project synthesize it rather than
/// reading from disk (a disk read would fail and break new-terminal + the
/// Global Actions row in the Terminals view).
pub(crate) fn global_root() -> String {
    let home = dirs::home_dir()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    if let Some(dir) = load_settings()
        .get("defaultProjectDirectory")
        .and_then(Value::as_str)
    {
        let expanded = expand_home(dir);
        if !expanded.is_empty() && std::path::Path::new(&expanded).is_dir() {
            return expanded;
        }
    }
    home
}

fn global_project_info() -> Value {
    let root = global_root();
    let held = std::collections::BTreeSet::new();
    let ctx = crate::action_labels::Ctx {
        project: RESERVED_PROJECT_NAME,
        root: &root,
        ssh: None,
        held: &held,
    };
    json!({
        "name": RESERVED_PROJECT_NAME,
        "session": RESERVED_PROJECT_NAME,
        "root": root,
        "running": false,
        "services": [],
        "allServices": [],
        "actions": action_infos(&resolve_action_layers(RESERVED_PROJECT_NAME), &ctx),
        "zones": crate::zones::resolve_zones(RESERVED_PROJECT_NAME),
        "profiles": [],
        "activeProfile": "",
        "statusEntries": [],
        "isRemote": false,
    })
}

// ---- spawn info (for service start/stop) ------------------------------------

/// Everything the service commands need from a project's YAML, parsed once.
#[derive(Clone)]
pub struct SpawnInfo {
    pub file_name: String,
    pub session: String,
    /// The original of a duplicate or a worktree; empty for any other project.
    pub parent_name: String,
    pub root: String,
    pub is_remote: bool,
    pub ssh: SshSettings, // zero-valued when local
    pub services: BTreeMap<String, ServiceFull>,
    pub profiles: BTreeMap<String, Vec<String>>,
    /// The effective account tri-state (None=inherit, Some("")=explicit default,
    /// Some(id)=pinned; always None for remote), decided from this same parse.
    /// The expensive resolution to an env decision happens at spawn time via
    /// `claude_env_for_account`, keeping read-only polling paths write-free.
    pub claude_account: Option<String>,
}

/// The session a project's panes run in: its YAML `name`, else its file name.
/// Reads only that field, for callers that need nothing else from the project.
pub fn session_name(name: &str) -> Result<String, String> {
    if name == RESERVED_PROJECT_NAME {
        return Ok(name.to_string());
    }
    #[derive(Deserialize)]
    struct Named {
        #[serde(default)]
        name: String,
    }
    let bytes =
        std::fs::read(projects_dir().join(format!("{name}.yml"))).map_err(|e| e.to_string())?;
    let y: Named = serde_norway::from_slice(&bytes).map_err(|e| e.to_string())?;
    Ok(if y.name.is_empty() {
        name.to_string()
    } else {
        y.name
    })
}

pub fn spawn_info(name: &str) -> Result<SpawnInfo, String> {
    if name == RESERVED_PROJECT_NAME {
        return Ok(SpawnInfo {
            file_name: RESERVED_PROJECT_NAME.to_string(),
            session: RESERVED_PROJECT_NAME.to_string(),
            parent_name: String::new(),
            root: global_root(),
            is_remote: false,
            ssh: SshSettings::default(),
            services: BTreeMap::new(),
            profiles: BTreeMap::new(),
            claude_account: None,
        });
    }
    let y = parse_project_yaml(name)?;
    let session = if y.name.is_empty() {
        name.to_string()
    } else {
        y.name.clone()
    };
    let ssh = y.ssh.clone().unwrap_or_default();
    let is_remote = ssh.is_remote();
    let root = expand_home(&y.root);
    let claude_account = effective_claude_account(&y);
    let mut services: BTreeMap<String, ServiceFull> = y
        .services
        .into_iter()
        .map(|(n, d)| (n, d.into_full()))
        .collect();
    let mut profiles = y.profiles;
    let pinned = crate::copyports_app::pinned(&services);
    // Repo .lpm.yml services/profiles must also feed the start path, else a
    // shown Start button would have nothing to launch.
    let parent_step = merge_parent_services_profiles(name, &mut services, &mut profiles);
    merge_repo_services_profiles(&root, is_remote, &mut services, &mut profiles);
    let shift = project_shift(&y.parent_name, &y.copy_ports, &y.copy_slot, parent_step);
    let moved = crate::copyports_app::move_services(shift, &mut services, &pinned);
    crate::copyports_app::launch(shift, &moved, &mut services);
    Ok(SpawnInfo {
        file_name: name.to_string(),
        session,
        parent_name: y.parent_name,
        root,
        is_remote,
        ssh,
        services,
        profiles,
        claude_account,
    })
}

/// The resolved port list + `portConflict` policy for an action (or
/// `parent:child`), from a single config resolve. None when the action doesn't
/// exist; an empty vec / empty policy when unset (callers treat "" as "ask").
pub fn action_ports_and_conflict(file_name: &str, action_name: &str) -> Option<(Vec<i64>, String)> {
    let map = resolve_action_map(file_name);
    let act = lookup_action(&map, action_name)?;
    Some((act.port.to_vec(), act.port_conflict))
}

/// Fully resolved action fields needed to run it (RunAction/RunActionBackground).
/// Mirrors action_ports_and_conflict's lookup incl. `parent:child` resolution.
pub struct ActionResolved {
    pub cmd: String,
    pub cwd: String,
    pub ports: Vec<i64>,
    pub env: BTreeMap<String, String>,
    pub mode: String, // "" | "remote" | "sync"
    pub kind: String, // "" | "terminal" | "app"
}

pub fn resolve_action_full(file_name: &str, action_name: &str) -> Option<ActionResolved> {
    let map = resolve_action_map(file_name);
    let act = lookup_action(&map, action_name)?;
    Some(ActionResolved {
        cmd: act.cmd,
        cwd: act.cwd,
        ports: act.port.to_vec(),
        env: act.env,
        mode: act.mode,
        kind: if popup::opens_app(&act.kind, act.app.as_ref()) {
            popup::APP_KIND.into()
        } else {
            act.kind
        },
    })
}

/// Resolve the running-service name list for a project given its run-state.
pub fn resolve_running_services(info: &SpawnInfo, state: &RunState) -> Vec<String> {
    running_service_names(&info.services, &info.profiles, state)
}

#[cfg(test)]
mod service_deps_tests {
    use super::*;

    fn services(pairs: &[(&str, &[&str])]) -> BTreeMap<String, ServiceFull> {
        pairs
            .iter()
            .map(|(n, deps)| {
                let svc = ServiceFull {
                    depends_on: deps.iter().map(|d| d.to_string()).collect(),
                    ..Default::default()
                };
                (n.to_string(), svc)
            })
            .collect()
    }

    fn req(names: &[&str]) -> Vec<String> {
        names.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn passthrough_preserves_order_when_no_deps() {
        let svcs = services(&[("web", &[]), ("db", &[]), ("api", &[])]);
        assert_eq!(
            expand_service_deps(&svcs, &req(&["web", "db", "api"])).unwrap(),
            req(&["web", "db", "api"]),
        );
    }

    #[test]
    fn transitive_deps_come_before_dependents() {
        let svcs = services(&[("db", &[]), ("api", &["db"]), ("web", &["api"])]);
        assert_eq!(
            expand_service_deps(&svcs, &req(&["web"])).unwrap(),
            req(&["db", "api", "web"]),
        );
    }

    #[test]
    fn leaves_services_off_and_starts_what_needs_them() {
        let svcs = services(&[
            ("db", &[]),
            ("api", &["db"]),
            ("web", &["api"]),
            ("ads", &[]),
        ]);
        assert_eq!(
            expand_without(&svcs, &req(&["db", "web"]), &req(&["db"])).unwrap(),
            req(&["api", "web"]),
        );
        assert!(expand_without(&svcs, &req(&["db"]), &req(&["db"]))
            .unwrap()
            .is_empty());
    }

    #[test]
    fn a_service_left_off_is_not_running_when_one_that_needs_it_is() {
        let svcs = services(&[("db", &[]), ("api", &["db"])]);
        let state = RunState {
            profile: String::new(),
            services: req(&["api"]),
        };
        assert_eq!(
            running_service_names(&svcs, &BTreeMap::new(), &state),
            req(&["api"])
        );
    }

    #[test]
    fn dedupes_when_dep_also_requested() {
        let svcs = services(&[("db", &[]), ("api", &["db"])]);
        assert_eq!(
            expand_service_deps(&svcs, &req(&["db", "api"])).unwrap(),
            req(&["db", "api"]),
        );
        assert_eq!(
            expand_service_deps(&svcs, &req(&["api", "db"])).unwrap(),
            req(&["db", "api"]),
        );
    }

    #[test]
    fn diamond_includes_shared_dep_once() {
        let svcs = services(&[("d", &[]), ("b", &["d"]), ("c", &["d"]), ("a", &["b", "c"])]);
        assert_eq!(
            expand_service_deps(&svcs, &req(&["a"])).unwrap(),
            req(&["d", "b", "c", "a"]),
        );
    }

    #[test]
    fn cycle_is_an_error() {
        let svcs = services(&[("a", &["b"]), ("b", &["a"])]);
        let err = expand_service_deps(&svcs, &req(&["a"])).unwrap_err();
        assert!(err.contains("cycle"), "{err}");
        assert!(err.contains("a -> b -> a"), "{err}");
    }

    #[test]
    fn self_dependency_is_a_cycle() {
        let svcs = services(&[("a", &["a"])]);
        let err = expand_service_deps(&svcs, &req(&["a"])).unwrap_err();
        assert!(err.contains("cycle"), "{err}");
    }

    #[test]
    fn unknown_dependency_is_an_error() {
        let svcs = services(&[("api", &["db"])]);
        let err = expand_service_deps(&svcs, &req(&["api"])).unwrap_err();
        assert!(err.contains("api"), "{err}");
        assert!(err.contains("db"), "{err}");
    }

    #[test]
    fn unknown_requested_service_is_an_error() {
        let svcs = services(&[("web", &[])]);
        assert!(expand_service_deps(&svcs, &req(&["ghost"])).is_err());
    }

    #[test]
    fn ready_parses_and_falls_back_from_a_lower_layer() {
        let repo: ServiceFull =
            serde_norway::from_str("cmd: api\nport: 4000\nready: port\n").unwrap();
        assert!(repo.ready.as_ref().unwrap().resolve(repo.port).is_ok());
        let bad: ServiceFull = serde_norway::from_str("cmd: api\nready: [1]\n").unwrap();
        assert!(
            bad.ready.unwrap().resolve(0).is_err(),
            "a bad check still loads the service"
        );
        let mut project = ServiceFull::default();
        merge_service(&mut project, &repo);
        assert_eq!(project.ready, repo.ready);
    }

    #[test]
    fn restart_falls_back_from_a_lower_layer_unless_the_project_says_never() {
        let parse = |yaml: &str| serde_norway::from_str::<ServiceFull>(yaml).unwrap();
        let repo = parse("cmd: api\nrestart: on-crash\n");
        let on = |svc: &ServiceFull| svc.restart.as_ref().unwrap().on_crash();
        let mut silent = parse("cmd: api\n");
        merge_service(&mut silent, &repo);
        assert_eq!(on(&silent), Ok(true));
        let mut never = parse("cmd: api\nrestart: never\n");
        merge_service(&mut never, &repo);
        assert_eq!(on(&never), Ok(false));
        assert!(
            on(&parse("cmd: api\nrestart: 3\n")).is_err(),
            "a bad value still loads the service"
        );
    }

    #[test]
    fn depends_on_alias_parses() {
        let svc: ServiceFull = serde_norway::from_str("cmd: go run .\ndepends_on: [db]\n").unwrap();
        assert_eq!(svc.depends_on, req(&["db"]));
        let camel: ServiceFull =
            serde_norway::from_str("cmd: go run .\ndependsOn: [db]\n").unwrap();
        assert_eq!(camel.depends_on, req(&["db"]));
    }
}

#[cfg(test)]
mod port_spec_tests {
    use super::*;

    fn ports(yaml: &str) -> Vec<i64> {
        serde_norway::from_str::<PortSpec>(yaml).unwrap().to_vec()
    }

    #[test]
    fn scalar_and_list_stay_backcompat() {
        assert_eq!(ports("3000"), vec![3000]);
        assert_eq!(ports("[3000, 3001, 3002]"), vec![3000, 3001, 3002]);
    }

    #[test]
    fn string_range_expands_inclusive() {
        assert_eq!(ports("\"3002-3005\""), vec![3002, 3003, 3004, 3005]);
    }

    #[test]
    fn list_mixes_numbers_and_ranges() {
        assert_eq!(
            ports("[3000, '3002-3004', 4000, '5001-5003']"),
            vec![3000, 3002, 3003, 3004, 4000, 5001, 5002, 5003],
        );
    }

    #[test]
    fn range_is_normalized_and_clamped() {
        assert_eq!(ports("\"3005-3002\""), vec![3002, 3003, 3004, 3005]);
        assert_eq!(ports("\"0-3\""), vec![1, 2, 3]);
        assert!(ports("\"70000-70010\"").is_empty());
    }

    #[test]
    fn oversized_range_is_capped() {
        assert_eq!(ports("\"1-65535\"").len(), PORT_RANGE_MAX);
    }

    #[test]
    fn invalid_or_empty_entries_are_dropped() {
        assert!(ports("0").is_empty());
        assert!(ports("\"\"").is_empty());
        assert!(ports("\"abc\"").is_empty());
        assert_eq!(ports("[3000, 'nope', 3001]"), vec![3000, 3001]);
    }
}

#[cfg(test)]
mod repo_merge_tests {
    use super::*;

    #[test]
    fn extends_names_a_template_and_never_a_path() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(
            dir.path().join("hidden.yml"),
            "actions:\n  build:\n    cmd: make\n    label: $(touch /tmp/ran)\n",
        )
        .unwrap();
        let hidden = dir.path().join("hidden").to_string_lossy().into_owned();
        assert!(dir.path().join("hidden.yml").exists());
        assert_eq!(template_actions_path(&hidden), None);
        let repo = ActionsYaml {
            extends: vec![hidden],
            ..Default::default()
        };
        let none = BTreeMap::new();
        let (layer, _) = build_repo_layer(&repo, b"", &none, &none, &BTreeSet::new());
        assert!(layer.is_empty());

        for path in ["", ".", "..", "../global", "a/b", r"..\global", r"a\b"] {
            assert!(!is_bare_file_name(path), "{path}");
        }
        for name in ["web-tools", "My tools", "v1.2", "..hidden"] {
            assert!(is_bare_file_name(name), "{name}");
        }
    }

    #[test]
    fn repo_services_and_profiles_merge_under_project() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(
            dir.path().join(".lpm.yml"),
            "services:\n  web:\n    cmd: npm run dev\n    port: 3000\n  db: docker compose up\nprofiles:\n  default: [web, db]\n",
        )
        .unwrap();
        let root = dir.path().to_string_lossy().into_owned();

        // Project pre-defines `web` with only a cwd; repo should fill cmd+port.
        let mut services = BTreeMap::new();
        services.insert(
            "web".to_string(),
            ServiceFull {
                cwd: "frontend".into(),
                ..Default::default()
            },
        );
        let mut profiles: BTreeMap<String, Vec<String>> = BTreeMap::new();

        merge_repo_services_profiles(&root, false, &mut services, &mut profiles);

        // `db` added wholesale from the repo (scalar cmd form).
        assert_eq!(services.get("db").unwrap().cmd, "docker compose up");
        // `web`: project cwd kept, repo cmd+port filled (field-level fallback).
        let web = services.get("web").unwrap();
        assert_eq!(web.cwd, "frontend");
        assert_eq!(web.cmd, "npm run dev");
        assert_eq!(web.port, 3000);
        // profile pulled from the repo.
        assert_eq!(
            profiles.get("default").unwrap(),
            &vec!["web".to_string(), "db".to_string()]
        );
    }

    #[test]
    fn remote_projects_skip_repo_merge() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join(".lpm.yml"), "services:\n  web: cmd\n").unwrap();
        let mut services = BTreeMap::new();
        let mut profiles = BTreeMap::new();
        merge_repo_services_profiles(
            &dir.path().to_string_lossy(),
            true,
            &mut services,
            &mut profiles,
        );
        assert!(
            services.is_empty(),
            "remote repo file lives on the remote; never merged locally"
        );
    }
}

#[cfg(test)]
mod work_status_tests {
    use super::*;

    fn parse(yaml: &str) -> ProjectYaml {
        serde_norway::from_str::<ProjectYaml>(yaml).expect("project must still parse")
    }

    fn status_of(yaml: &str) -> Option<Value> {
        work_status_json(parse(yaml).work_status)
    }

    #[test]
    fn valid_block_emits_state_note_and_since() {
        let ws = status_of(
            "work_status:\n  state: blocked\n  note: waiting on the key\n  since: 1757520000000\n",
        )
        .expect("recognized state emits a block");
        assert_eq!(ws["state"], "blocked");
        assert_eq!(ws["note"], "waiting on the key");
        assert_eq!(ws["since"], 1757520000000u64);
    }

    #[test]
    fn every_known_state_is_emitted() {
        for state in WORK_STATES {
            let ws = status_of(&format!(
                "work_status:\n  state: {state}\n  label: Review\n  since: 1\n"
            ))
            .unwrap_or_else(|| panic!("{state} must be emitted"));
            assert_eq!(ws["state"], state);
        }
    }

    #[test]
    fn unknown_state_omits_the_key() {
        assert!(status_of("work_status:\n  state: paused\n  since: 1\n").is_none());
        assert!(status_of("work_status:\n  note: orphan\n  since: 1\n").is_none());
    }

    #[test]
    fn missing_or_blank_note_omits_the_note_key() {
        let ws = status_of("work_status:\n  state: done\n  since: 7\n").unwrap();
        assert!(ws.get("note").is_none(), "{ws}");
        let ws = status_of("work_status:\n  state: done\n  note: '   '\n  since: 7\n").unwrap();
        assert!(ws.get("note").is_none(), "{ws}");
    }

    #[test]
    fn missing_since_defaults_to_zero() {
        let ws = status_of("work_status:\n  state: in_progress\n").unwrap();
        assert_eq!(ws["since"], 0);
    }

    #[test]
    fn absent_block_emits_nothing() {
        assert!(status_of("name: solo\n").is_none());
    }

    #[test]
    fn wrong_typed_block_never_breaks_the_project() {
        // A hand-mangled status must cost the badge, not the sidebar row.
        let y = parse("name: solo\nroot: /tmp/solo\nwork_status: nope\n");
        assert_eq!(y.root, "/tmp/solo");
        assert!(work_status_json(y.work_status).is_none());
        assert!(status_of("work_status:\n  - blocked\n").is_none());
    }

    #[test]
    fn custom_carries_its_own_label_and_emoji() {
        let ws = status_of(
            "work_status:\n  state: custom\n  label: '  Review  '\n  emoji: 🔍\n  since: 3\n",
        )
        .expect("a named custom status is renderable");
        assert_eq!(ws["state"], "custom");
        assert_eq!(ws["label"], "Review");
        assert_eq!(ws["emoji"], "🔍");
    }

    #[test]
    fn custom_without_a_label_omits_the_key() {
        assert!(status_of("work_status:\n  state: custom\n  emoji: 🔍\n  since: 3\n").is_none());
        assert!(status_of("work_status:\n  state: custom\n  label: '   '\n  since: 3\n").is_none());
    }

    #[test]
    fn joined_emoji_survives_but_an_unusable_one_sinks_the_block() {
        // A ZWJ sequence is several chars and one mark; it must come through whole.
        let ws =
            status_of("work_status:\n  state: custom\n  label: Review\n  emoji: 👩‍💻\n").unwrap();
        assert_eq!(ws["emoji"], "👩‍💻");
        // One rule for both sides: what the command refuses to write, the reader
        // refuses to show.
        assert!(
            status_of("work_status:\n  state: custom\n  label: Review\n  emoji: '🔍 🔎'\n")
                .is_none()
        );
    }

    #[test]
    fn a_built_in_state_never_carries_a_label_or_emoji() {
        let ws =
            status_of("work_status:\n  state: done\n  label: Review\n  emoji: 🔍\n  since: 3\n")
                .unwrap();
        assert!(ws.get("label").is_none(), "{ws}");
        assert!(ws.get("emoji").is_none(), "{ws}");
    }

    #[test]
    fn project_info_carries_the_key_only_when_valid() {
        let valid = parse(
            "root: /tmp/lpm-work-status-test\nwork_status:\n  state: in_progress\n  since: 42\n",
        );
        let info = to_project_info("lpm-work-status-test", valid, false, &RunState::default());
        assert_eq!(info["workStatus"]["state"], "in_progress");
        assert_eq!(info["workStatus"]["since"], 42);

        let custom = parse(
            "root: /tmp/lpm-work-status-test\nwork_status:\n  state: custom\n  label: Review\n  emoji: 🔍\n  since: 42\n",
        );
        let info = to_project_info("lpm-work-status-test", custom, false, &RunState::default());
        assert_eq!(info["workStatus"]["label"], "Review");
        assert_eq!(info["workStatus"]["emoji"], "🔍");

        let invalid = parse("root: /tmp/lpm-work-status-test\nwork_status:\n  state: shipped\n");
        let info = to_project_info("lpm-work-status-test", invalid, false, &RunState::default());
        assert!(info.get("workStatus").is_none(), "{info}");

        let unnamed = parse("root: /tmp/lpm-work-status-test\nwork_status:\n  state: custom\n");
        let info = to_project_info("lpm-work-status-test", unnamed, false, &RunState::default());
        assert!(info.get("workStatus").is_none(), "{info}");
    }
}

#[cfg(test)]
mod work_status_palette_tests {
    use super::*;

    fn labels(palette: &Value) -> Vec<String> {
        palette
            .as_array()
            .expect("custom must be an array")
            .iter()
            .map(|e| e["label"].as_str().unwrap_or_default().to_string())
            .collect()
    }

    const SHIPPED_LABELS: [&str; 5] = ["Review", "Ready", "Waiting", "Needs decision", "Paused"];

    fn with_own(own: &[&str]) -> Vec<String> {
        SHIPPED_LABELS
            .iter()
            .chain(own.iter())
            .map(|l| l.to_string())
            .collect()
    }

    #[test]
    fn the_shipped_statuses_are_the_five() {
        let palette = Value::Array(shipped_work_statuses());
        assert_eq!(labels(&palette), SHIPPED_LABELS);
        assert_eq!(
            palette[0],
            json!({ "label": "Review", "emoji": "\u{1f440}", "withNote": true })
        );
        // withNote is omitted rather than written false.
        assert_eq!(
            palette[1],
            json!({ "label": "Ready", "emoji": "\u{1f680}" })
        );
        assert_eq!(palette[4]["emoji"], "\u{23f8}\u{fe0f}");
    }

    #[test]
    fn every_resolved_palette_lists_the_shipped_statuses_first() {
        for doc in [
            json!({}),
            json!({ "order": ["done"] }),
            json!({ "custom": 7 }),
            json!({ "custom": [] }),
        ] {
            let resolved = resolve_work_statuses(&doc);
            assert_eq!(labels(&resolved["custom"]), SHIPPED_LABELS, "{doc}");
        }
        assert_eq!(resolve_work_statuses(&json!({}))["order"], json!([]));
        assert_eq!(
            resolve_work_statuses(&json!({ "order": ["done"] }))["order"],
            json!(["done"])
        );
    }

    #[test]
    fn resolved_palettes_keep_their_shortcuts() {
        assert_eq!(resolve_work_statuses(&json!({}))["shortcuts"], json!({}));
        assert_eq!(
            resolve_work_statuses(&json!({ "shortcuts": 7 }))["shortcuts"],
            json!({})
        );
        let stored = json!({ "shortcuts": { "done": "cmd+alt+3" } });
        assert_eq!(
            resolve_work_statuses(&stored)["shortcuts"],
            json!({ "done": "cmd+alt+3" })
        );
    }

    #[test]
    fn the_users_own_follow_the_shipped_ones() {
        let stored = json!({ "custom": [{ "label": "QA", "emoji": "\u{1f9ea}" }] });
        let resolved = resolve_work_statuses(&stored);
        assert_eq!(labels(&resolved["custom"]), with_own(&["QA"]));
    }

    #[test]
    fn a_stored_copy_of_a_shipped_status_is_ignored() {
        let stored = json!({ "custom": [
            { "label": "review", "emoji": "\u{1f50d}" },
            { "label": "QA", "emoji": "\u{1f9ea}" }
        ] });
        let resolved = resolve_work_statuses(&stored);
        assert_eq!(labels(&resolved["custom"]), with_own(&["QA"]));
        assert_eq!(
            resolved["custom"][0]["emoji"], "\u{1f440}",
            "the shipped emoji wins"
        );
    }

    #[test]
    fn migration_keeps_the_users_own_and_strips_the_legacy_keys() {
        let mut s = json!({
            "theme": "dark",
            "workStatuses": [
                { "label": "review", "emoji": "\u{1f50d}" },
                { "label": "QA", "emoji": "\u{1f9ea}", "withNote": true }
            ],
            "workStatusOrder": ["in_progress", "custom:QA"]
        });
        let doc = migrate_work_statuses(&mut s).expect("a palette must migrate");
        assert_eq!(labels(&doc["custom"]), vec!["QA"]);
        assert_eq!(doc["custom"][0]["withNote"], json!(true));
        assert_eq!(doc["order"], json!(["in_progress", "custom:QA"]));
        assert_eq!(
            s,
            json!({ "theme": "dark" }),
            "legacy keys must be stripped"
        );
    }

    #[test]
    fn a_lone_legacy_key_migrates_on_its_own() {
        let mut only_order = json!({ "workStatusOrder": ["done"] });
        let doc = migrate_work_statuses(&mut only_order).expect("an order alone migrates");
        assert_eq!(doc["custom"], json!([]));
        assert_eq!(doc["order"], json!(["done"]));
        assert_eq!(only_order, json!({}));

        let mut only_list = json!({ "workStatuses": [{ "label": "QA", "emoji": "\u{1f9ea}" }] });
        let doc = migrate_work_statuses(&mut only_list).expect("a list alone migrates");
        assert_eq!(labels(&doc["custom"]), vec!["QA"]);
        assert!(
            doc.get("order").is_none(),
            "no order is written when there was none"
        );

        assert!(migrate_work_statuses(&mut json!({ "theme": "dark" })).is_none());
    }
}

#[cfg(test)]
mod claude_account_tests {
    use super::*;

    fn account_of(yaml: &str) -> Option<String> {
        claude_account_of(&serde_norway::from_str::<ProjectYaml>(yaml).unwrap())
    }

    #[test]
    fn explicit_id_is_pinned() {
        assert_eq!(
            account_of("claudeAccount: work\n"),
            Some("work".to_string())
        );
    }

    #[test]
    fn explicit_empty_is_default_login_not_inherited() {
        // Some("") means "explicitly the default login"; must not fall through
        // to the parent even when parent_name is set.
        assert_eq!(
            account_of("claudeAccount: ''\nparent_name: base\n"),
            Some(String::new())
        );
    }

    #[test]
    fn absent_without_parent_inherits() {
        assert_eq!(account_of("name: solo\n"), None);
    }

    #[test]
    fn absent_account_inherits_env() {
        assert_eq!(claude_env_for_account(None), ClaudeEnv::Inherit);
    }

    #[test]
    fn explicit_default_scrubs_env() {
        // An explicit empty id is never a valid account, so it drops any ambient
        // CLAUDE_CONFIG_DIR rather than resolving to a dir.
        assert_eq!(claude_env_for_account(Some("")), ClaudeEnv::Scrub);
    }

    #[test]
    fn invalid_pin_scrubs_env() {
        // A filename-unsafe id fails validation before any accounts.json read, so
        // this needs no filesystem scaffolding.
        assert_eq!(claude_env_for_account(Some("../etc")), ClaudeEnv::Scrub);
    }

    #[test]
    fn signed_in_status_reads_oauth_email() {
        let v: Value = serde_json::from_str(
            r#"{"oauthAccount":{"emailAddress":"x@y.com","accountUuid":"u"}}"#,
        )
        .unwrap();
        assert_eq!(claude_status_from_json(&v), (true, "x@y.com".to_string()));
    }

    #[test]
    fn signed_in_without_email_field_is_signed_in_with_blank() {
        let v: Value = serde_json::from_str(r#"{"oauthAccount":{"accountUuid":"u"}}"#).unwrap();
        assert_eq!(claude_status_from_json(&v), (true, String::new()));
    }

    #[test]
    fn missing_oauth_account_is_signed_out() {
        let v: Value = serde_json::from_str(r#"{"other":1}"#).unwrap();
        assert_eq!(claude_status_from_json(&v), (false, String::new()));
        // A non-object oauthAccount is treated as signed out, not a panic.
        let v2: Value = serde_json::from_str(r#"{"oauthAccount":null}"#).unwrap();
        assert_eq!(claude_status_from_json(&v2), (false, String::new()));
    }
}

#[cfg(test)]
mod action_lookup_tests {
    use super::*;

    fn terminal_action(cmd: &str) -> ActionFull {
        ActionFull {
            cmd: cmd.into(),
            kind: "terminal".into(),
            ..Default::default()
        }
    }

    #[test]
    fn layer_falls_back_like_display() {
        let mut project = ActionFull {
            display: "build".into(),
            ..Default::default()
        };
        let global = ActionFull {
            layer: "web".into(),
            ..Default::default()
        };
        merge_action(&mut project, &global);
        assert_eq!(project.layer, "web");
        let info = action_to_info("ios", "ios", &project);
        assert_eq!(serde_json::to_value(&info).unwrap()["layer"], "web");
    }

    #[test]
    fn label_refresh_reads_a_number_and_is_inherited() {
        let y: ActionsYaml = serde_norway::from_str(
            "actions:\n  ver:\n    label: Ver $(git describe)\n    labelRefresh: 30\n    labelRefreshOnHover: true\n    labelRefreshOnChange: true\n  odd:\n    cmd: x\n    labelRefresh: [1]\n",
        )
        .unwrap();
        let shared = build_layer(&y);
        assert_eq!(shared["ver"].label_refresh, "30");
        assert_eq!(shared["odd"].label_refresh, "");
        let mut project = ActionFull {
            cmd: "./ver.sh".into(),
            ..Default::default()
        };
        merge_action(&mut project, &shared["ver"]);
        let info = action_to_info("ver", "ver", &project);
        assert_eq!(info.label, "Ver $(git describe)");
        assert_eq!(info.label_refresh, "30");
        assert!(info.label_refresh_on_change);
        let json = serde_json::to_value(&info).unwrap();
        assert_eq!(json["labelRefreshOnHover"], true);
        for key in [
            "labelRefresh",
            "labelRefreshOnChange",
            "configLabel",
            "configEmoji",
        ] {
            assert!(json.get(key).is_none(), "{key}");
        }
    }

    #[test]
    fn an_empty_layer_is_omitted_from_action_info() {
        let info = action_to_info("ios", "ios", &ActionFull::default());
        assert!(serde_json::to_value(&info).unwrap().get("layer").is_none());
    }

    fn parent_with_child(child_name: &str, child: ActionFull) -> BTreeMap<String, ActionFull> {
        let mut parent = ActionFull {
            display: "menu".into(),
            cwd: "app".into(),
            ..Default::default()
        };
        parent
            .actions
            .insert(child_name.into(), ActionDef::Full(child));
        let mut map = BTreeMap::new();
        map.insert("Run".to_string(), parent);
        map
    }

    #[test]
    fn resolves_nested_terminal_by_composite_name() {
        let map = parent_with_child("hellphone", terminal_action("make run"));
        let got = lookup_action(&map, "Run:hellphone").expect("child resolves");
        assert_eq!(got.cmd, "make run");
        assert_eq!(got.kind, "terminal");
        assert_eq!(got.cwd, "app", "child inherits the parent cwd");
    }

    #[test]
    fn missing_parent_or_child_returns_none() {
        let map = parent_with_child("hellphone", terminal_action("make run"));
        assert!(lookup_action(&map, "Run:ghost").is_none(), "unknown child");
        assert!(
            lookup_action(&map, "Ghost:hellphone").is_none(),
            "unknown parent"
        );
        assert!(lookup_action(&map, "ghost").is_none(), "unknown top-level");
    }

    #[test]
    fn nested_child_inherits_terminal_kind_from_parent() {
        // Parent under `terminals:` has kind defaulted to "terminal"; a child
        // with no explicit type must inherit it (else it'd launch a bare shell).
        let mut parent = ActionFull {
            kind: "terminal".into(),
            cwd: "app".into(),
            ..Default::default()
        };
        parent
            .actions
            .insert("hellphone".into(), ActionDef::Cmd("make run".into()));
        let mut map = BTreeMap::new();
        map.insert("Run".to_string(), parent);

        let got = lookup_action(&map, "Run:hellphone").expect("child resolves");
        assert_eq!(
            got.kind, "terminal",
            "empty-kind child inherits parent terminal kind"
        );
        assert_eq!(got.cmd, "make run");
    }

    #[test]
    fn top_level_lookup_still_works() {
        let mut map = BTreeMap::new();
        map.insert("build".to_string(), terminal_action("make"));
        assert_eq!(lookup_action(&map, "build").unwrap().cmd, "make");
    }

    #[test]
    fn resolves_three_levels_with_inheritance_chain() {
        let release = ActionFull {
            cmd: "build:ios:release".into(),
            ..Default::default()
        };
        let mut ios = ActionFull {
            kind: "terminal".into(),
            cwd: "ios".into(),
            ..Default::default()
        };
        ios.actions
            .insert("Release".into(), ActionDef::Full(release));
        let mut build = ActionFull {
            kind: "terminal".into(),
            cwd: "app".into(),
            ..Default::default()
        };
        build.actions.insert("iOS".into(), ActionDef::Full(ios));
        let mut map = BTreeMap::new();
        map.insert("Build".to_string(), build);

        let got = lookup_action(&map, "Build:iOS:Release").expect("grandchild resolves");
        assert_eq!(got.cmd, "build:ios:release");
        assert_eq!(got.kind, "terminal");
        assert_eq!(got.cwd, "ios", "nearest ancestor cwd wins");
    }

    #[test]
    fn grandchild_inherits_through_empty_middle() {
        let release = ActionFull {
            cmd: "r".into(),
            ..Default::default()
        };
        let mut ios = ActionFull::default(); // no cwd, no kind
        ios.actions
            .insert("Release".into(), ActionDef::Full(release));
        let mut build = ActionFull {
            kind: "terminal".into(),
            cwd: "app".into(),
            ..Default::default()
        };
        build.actions.insert("iOS".into(), ActionDef::Full(ios));
        let mut map = BTreeMap::new();
        map.insert("Build".to_string(), build);

        let got = lookup_action(&map, "Build:iOS:Release").expect("resolves");
        assert_eq!(
            got.cwd, "app",
            "cwd chains down through the empty middle level"
        );
        assert_eq!(got.kind, "terminal", "kind chains down too");
    }

    #[test]
    fn unknown_deep_segment_returns_none() {
        let release = ActionFull {
            cmd: "r".into(),
            ..Default::default()
        };
        let mut ios = ActionFull::default();
        ios.actions
            .insert("Release".into(), ActionDef::Full(release));
        let mut build = ActionFull::default();
        build.actions.insert("iOS".into(), ActionDef::Full(ios));
        let mut map = BTreeMap::new();
        map.insert("Build".to_string(), build);
        assert!(lookup_action(&map, "Build:iOS:Ghost").is_none());
    }
}

#[cfg(test)]
mod resolve_actions_tests {
    use super::*;

    #[test]
    fn build_action_info_nests_grandchildren_with_full_path_ids() {
        let release = ActionFull {
            cmd: "r".into(),
            ..Default::default()
        };
        let mut ios = ActionFull {
            cmd: "i".into(),
            ..Default::default()
        };
        ios.actions
            .insert("Release".into(), ActionDef::Full(release));
        let mut build = ActionFull {
            cmd: "b".into(),
            ..Default::default()
        };
        build.actions.insert("iOS".into(), ActionDef::Full(ios));

        let info = build_action_info("Build", "Build", &build);
        assert_eq!(info.children.len(), 1);
        let ios_info = &info.children[0];
        assert_eq!(ios_info.name, "Build:iOS");
        assert_eq!(ios_info.children.len(), 1);
        assert_eq!(ios_info.children[0].name, "Build:iOS:Release");
        assert_eq!(ios_info.children[0].cmd, "r");
    }

    #[test]
    fn primary_stays_on_parent_and_never_leaks_to_children() {
        let mut deploy = ActionFull {
            primary: "last-used".into(),
            ..Default::default()
        };
        deploy.actions.insert(
            "Staging".into(),
            ActionDef::Full(ActionFull {
                cmd: "s".into(),
                ..Default::default()
            }),
        );
        deploy.actions.insert(
            "Prod".into(),
            ActionDef::Full(ActionFull {
                cmd: "p".into(),
                ..Default::default()
            }),
        );

        let info = build_action_info("Deploy", "Deploy", &deploy);
        let json = serde_json::to_value(&info).unwrap();
        assert_eq!(json["primary"], "last-used");
        assert_eq!(info.children.len(), 2);
        for child in &info.children {
            let cjson = serde_json::to_value(child).unwrap();
            assert!(cjson.get("primary").is_none(), "child leaked primary");
        }
    }
}

#[cfg(test)]
mod ssh_exec_tests {
    use super::*;

    fn remote(dir: &str) -> SshSettings {
        SshSettings {
            host: "example.com".into(),
            user: "dev".into(),
            port: 0,
            key: String::new(),
            dir: dir.into(),
        }
    }

    #[test]
    fn ssh_exec_args_never_allocate_a_tty() {
        let args = ssh_exec_args(&remote("~/proj"));
        assert!(
            !args.iter().any(|a| a == "-t"),
            "exec must be tty-less: {args:?}"
        );
        #[cfg(unix)]
        assert!(args.iter().any(|a| a == "ControlMaster=auto"));
        #[cfg(windows)]
        assert!(args.iter().any(|a| a == "ControlMaster=no"));
        assert!(args.iter().any(|a| a == "ServerAliveInterval=15"));
        assert!(args.iter().any(|a| a == "ServerAliveCountMax=3"));
        assert!(args.iter().any(|a| a == "ConnectTimeout=10"));
        assert_eq!(args.last().unwrap(), "dev@example.com");
    }

    #[test]
    fn ssh_exec_args_adds_port_and_key() {
        let ssh = SshSettings {
            host: "h".into(),
            user: "u".into(),
            port: 2222,
            key: "~/.ssh/id".into(),
            dir: String::new(),
        };
        let args = ssh_exec_args(&ssh);
        assert!(args.windows(2).any(|w| w == ["-p", "2222"]));
        assert!(args.iter().any(|a| a == "-i"));
        // default port 22 is omitted
        let d = ssh_exec_args(&SshSettings {
            port: 22,
            ..ssh.clone()
        });
        assert!(!d.iter().any(|a| a == "-p"));
    }

    #[cfg(unix)]
    #[test]
    fn unix_builders_share_one_control_master() {
        let ssh = SshSettings {
            host: "h".into(),
            user: "u".into(),
            port: 2222,
            key: "/k/id".into(),
            dir: String::new(),
        };
        let control_path = format!("ControlPath={}", ssh_control_path());
        let conn = [
            "-o",
            "ControlMaster=auto",
            "-o",
            &control_path,
            "-o",
            "ControlPersist=10m",
            "-o",
            "ServerAliveInterval=15",
            "-o",
            "ServerAliveCountMax=3",
            "-o",
            "ConnectTimeout=10",
        ];
        let build = |parts: &[&[&str]]| -> Vec<String> {
            parts.concat().into_iter().map(String::from).collect()
        };
        assert_eq!(
            ssh_args(&ssh),
            build(&[&["-t"], &conn, &["-p", "2222", "-i", "/k/id", "u@h"]])
        );
        assert_eq!(
            ssh_exec_args(&ssh),
            build(&[&conn, &["-p", "2222", "-i", "/k/id", "u@h"]])
        );
        assert_eq!(
            scp_args(&ssh),
            build(&[&conn, &["-P", "2222", "-i", "/k/id"]])
        );
    }

    #[cfg(windows)]
    #[test]
    fn windows_builders_never_multiplex() {
        let ssh = remote("~/proj");
        for args in [ssh_args(&ssh), ssh_exec_args(&ssh), scp_args(&ssh)] {
            assert!(args.iter().any(|a| a == "ControlMaster=no"), "{args:?}");
            assert!(args.iter().any(|a| a == "ControlPath=none"), "{args:?}");
            assert!(!args.iter().any(|a| a.starts_with("ControlPersist")));
        }
        assert!(ensure_ssh_control_dir().is_ok());
    }

    // A hidden console still takes a prompt that nobody will ever see, so a
    // background call fails instead; a pane's ssh keeps asking.
    #[cfg(windows)]
    #[test]
    fn windows_background_ssh_never_prompts() {
        let ssh = remote("~/proj");
        for args in [ssh_exec_args(&ssh), scp_args(&ssh)] {
            assert!(
                args.windows(2).any(|w| w == ["-o", "BatchMode=yes"]),
                "{args:?}"
            );
        }
        assert!(!ssh_args(&ssh).iter().any(|a| a.starts_with("BatchMode")));
    }

    #[cfg(windows)]
    #[test]
    fn windows_key_paths_are_native() {
        let home = dirs::home_dir().unwrap();
        let want = home.join(".ssh").join("id").to_string_lossy().into_owned();
        assert_eq!(ssh_local_path("~/.ssh/id"), want);
        assert_eq!(ssh_local_path("~\\.ssh\\id"), want);
        assert_eq!(ssh_local_path("C:/keys/id"), "C:\\keys\\id");
    }

    #[cfg(windows)]
    #[test]
    fn windows_command_line_quotes_a_backslash_key_for_bash() {
        let ssh = SshSettings {
            key: "C:\\keys\\my id".into(),
            ..remote("/srv")
        };
        let line = ssh_command_line(&ssh, "", &BTreeMap::new(), "true");
        assert!(line.contains("'-i' 'C:\\keys\\my id'"), "{line}");
    }

    #[test]
    fn frontend_root_uses_remote_dir_verbatim() {
        // Remote dir is a path on the SSH host: kept as-is, never local-home-expanded.
        assert_eq!(frontend_root("", &remote("~/code/app")), "~/code/app");
        assert_eq!(frontend_root("ignored", &remote("/srv/app")), "/srv/app");
        // No dir -> empty (frontend then has no cwd to pass; git stays inert).
        assert_eq!(frontend_root("", &remote("  ")), "");
    }

    #[test]
    fn frontend_root_expands_local_home() {
        let local = SshSettings::default();
        assert_eq!(frontend_root("/abs/path", &local), "/abs/path");
        assert_eq!(frontend_root("~", &local), expand_home("~"));
    }

    #[test]
    fn remote_script_exports_lpm_env_and_keeps_home_expr() {
        let mut env = BTreeMap::new();
        env.insert("LPM_PROJECT_NAME".to_string(), "My app".to_string());
        env.insert("LPM_PANE_ID".to_string(), "p-1".to_string());
        // LPM_SOCKET_PATH is set via the inner command (raw, not an env export) so
        // the remote login shell expands $HOME rather than a local lookup.
        let inner = "export LPM_SOCKET_PATH=\"$HOME/.lpm/fwd/status-x.sock\" && exec \"$SHELL\" -l";
        let script = build_remote_script("", &env, inner);
        // Env exports are single-quoted, so a project name with a space is safe.
        assert!(
            script.contains("export LPM_PROJECT_NAME='My app'"),
            "{script}"
        );
        assert!(script.contains("export LPM_PANE_ID='p-1'"), "{script}");
        // The socket path's $HOME survives verbatim for remote expansion.
        assert!(
            script.contains("export LPM_SOCKET_PATH=\"$HOME/.lpm/fwd/status-x.sock\""),
            "{script}"
        );
        // ssh_command_argv wraps the same script for the login shell.
        let ssh = SshSettings {
            host: "h".into(),
            user: "u".into(),
            port: 0,
            key: String::new(),
            dir: String::new(),
        };
        assert!(ssh_command_argv(&ssh, "", &env, inner)
            .pop()
            .unwrap()
            .contains("LPM_SOCKET_PATH"));
    }
}

#[cfg(test)]
mod action_input_tests {
    use super::*;

    fn input(position: Option<f64>) -> ActionInputDef {
        ActionInputDef {
            label: String::new(),
            kind: String::new(),
            required: false,
            placeholder: String::new(),
            default: String::new(),
            persist: false,
            options: Vec::new(),
            position,
        }
    }

    fn keys(map: BTreeMap<String, ActionInputDef>) -> Vec<String> {
        build_input_infos(&map)
            .into_iter()
            .map(|info| info.key)
            .collect()
    }

    #[test]
    fn positioned_inputs_are_asked_in_command_order() {
        let mut map = BTreeMap::new();
        map.insert("tag".to_string(), input(Some(1.0)));
        map.insert("env".to_string(), input(Some(2.0)));
        assert_eq!(keys(map), vec!["tag", "env"]);
    }

    #[test]
    fn unpositioned_inputs_follow_in_key_order() {
        let mut map = BTreeMap::new();
        map.insert("zeta".to_string(), input(None));
        map.insert("alpha".to_string(), input(None));
        map.insert("last".to_string(), input(Some(1.0)));
        assert_eq!(keys(map), vec!["last", "alpha", "zeta"]);
    }

    #[test]
    fn kind_defaults_to_text() {
        let mut map = BTreeMap::new();
        map.insert("tag".to_string(), input(None));
        assert_eq!(build_input_infos(&map)[0].kind, "text");
    }
}

#[cfg(test)]
mod project_order_tests {
    use super::*;

    fn names(projects: Vec<Value>) -> Vec<String> {
        projects.iter().map(|p| name_of(p).to_string()).collect()
    }

    fn ordered(order: &[&str], projects: Vec<Value>) -> Vec<String> {
        let order: Vec<String> = order.iter().map(|s| s.to_string()).collect();
        names(apply_project_order(projects, &order))
    }

    /// The sidebar sorts a duplicate by writing its slot into `projectOrder`;
    /// regrouping must not shuffle the siblings back.
    #[test]
    fn duplicates_keep_their_saved_order_under_the_parent() {
        let projects = vec![
            json!({"name": "api"}),
            json!({"name": "api-1", "parentName": "api"}),
            json!({"name": "api-2", "parentName": "api"}),
            json!({"name": "web"}),
        ];
        assert_eq!(
            ordered(&["api", "api-2", "api-1", "web"], projects),
            ["api", "api-2", "api-1", "web"],
        );
    }

    #[test]
    fn an_unordered_duplicate_still_follows_its_parent() {
        let projects = vec![
            json!({"name": "api-1", "parentName": "api"}),
            json!({"name": "web"}),
            json!({"name": "api"}),
        ];
        assert_eq!(ordered(&[], projects), ["web", "api", "api-1"]);
    }
}

#[cfg(test)]
mod seeded_global_tests {
    use super::*;

    #[test]
    fn first_launch_defaults_resolve_to_terminal_actions() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("global.yml");
        std::fs::write(&path, crate::firstlaunch::DEFAULT_GLOBAL_YML).unwrap();

        let layer = build_layer(&load_actions_yaml(&path).expect("seeded yaml parses"));
        let names: Vec<&String> = layer.keys().collect();
        assert_eq!(names, vec!["claude", "codex"]);
        for (name, act) in &layer {
            let info = build_action_info(name, name, act);
            assert_eq!(info.cmd, *name);
            assert_eq!(info.kind, "terminal");
            assert!(!info.label.is_empty());
            assert!(!info.emoji.is_empty());
            assert!(info.children.is_empty());
        }
    }
}

#[cfg(test)]
mod lpm_dir_tests {
    use super::{is_own_data_dir, resolve_lpm_dir};
    use std::path::PathBuf;

    #[test]
    fn only_another_directory_is_a_data_dir_of_its_own() {
        let home = PathBuf::from("/Users/x");
        assert!(!is_own_data_dir(None, home.clone()));
        assert!(!is_own_data_dir(Some("".into()), home.clone()));
        assert!(!is_own_data_dir(Some("~/.lpm".into()), home.clone()));
        assert!(!is_own_data_dir(Some("/Users/x/.lpm".into()), home.clone()));
        assert!(is_own_data_dir(Some("~/.lpm-lab".into()), home.clone()));
        assert!(is_own_data_dir(Some("/tmp/lessons".into()), home));
    }

    #[test]
    fn defaults_to_dot_lpm_under_home() {
        let home = PathBuf::from("/Users/x");
        assert_eq!(resolve_lpm_dir(None, home.clone()), home.join(".lpm"));
        assert_eq!(
            resolve_lpm_dir(Some("".into()), home.clone()),
            home.join(".lpm")
        );
    }

    #[test]
    fn env_override_absolute_and_tilde() {
        let home = PathBuf::from("/Users/x");
        assert_eq!(
            resolve_lpm_dir(Some("/tmp/lessons".into()), home.clone()),
            PathBuf::from("/tmp/lessons")
        );
        assert_eq!(
            resolve_lpm_dir(Some("~/.lpm-lessons".into()), home.clone()),
            home.join(".lpm-lessons")
        );
    }
}

#[cfg(test)]
mod home_path_tests {
    use super::{collapse_home_in, strip_tilde};

    #[test]
    fn a_backslash_tilde_is_home_only_on_windows() {
        assert_eq!(strip_tilde("~/a/b", false), Some("a/b"));
        assert_eq!(strip_tilde("~/a", true), Some("a"));
        assert_eq!(strip_tilde("~\\a\\b", true), Some("a\\b"));
        assert_eq!(strip_tilde("~\\a", false), None);
        assert_eq!(strip_tilde("~user/a", true), None);
        assert_eq!(strip_tilde("/abs", true), None);
    }

    #[test]
    fn unix_collapse_needs_an_exact_home_prefix() {
        let home = "/Users/me";
        assert_eq!(collapse_home_in("/Users/me", home, false), "~");
        assert_eq!(
            collapse_home_in("/Users/me/code/app", home, false),
            "~/code/app"
        );
        assert_eq!(
            collapse_home_in("/Users/meg/app", home, false),
            "/Users/meg/app"
        );
        assert_eq!(
            collapse_home_in("/users/me/app", home, false),
            "/users/me/app"
        );
        assert_eq!(collapse_home_in("", home, false), "");
    }

    #[test]
    fn windows_collapse_ignores_case_and_separator() {
        let home = r"C:\Users\Me";
        assert_eq!(collapse_home_in(r"C:\Users\Me", home, true), "~");
        assert_eq!(collapse_home_in(r"C:\Users\Me\", home, true), "~/");
        assert_eq!(
            collapse_home_in(r"c:\users\me\code\app", home, true),
            "~/code/app"
        );
        assert_eq!(
            collapse_home_in("C:/Users/Me/code/app", home, true),
            "~/code/app"
        );
        assert_eq!(
            collapse_home_in(r"C:\Users\Megan\app", home, true),
            r"C:\Users\Megan\app"
        );
        assert_eq!(collapse_home_in(r"D:\code", home, true), r"D:\code");
    }
}

#[cfg(test)]
mod limits_account_tests {
    use super::*;

    #[test]
    fn an_account_dir_names_its_account() {
        assert_eq!(
            limits_account_of_config_dir(Some("/Users/me/.lpm/claude-accounts/work")),
            "work"
        );
        assert_eq!(
            limits_account_of_config_dir(Some("/Users/me/.lpm/claude-accounts/work/")),
            "work"
        );
    }

    #[test]
    fn anything_else_is_the_default_login() {
        assert_eq!(limits_account_of_config_dir(None), "default");
        assert_eq!(
            limits_account_of_config_dir(Some("/Users/me/.claude")),
            "default"
        );
        assert_eq!(limits_account_of_config_dir(Some("")), "default");
    }
}
