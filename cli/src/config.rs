//! Project config loading + merge, mirroring the desktop app's
//! `src-tauri/src/config.rs` semantics for the read-only CLI.
//!
//! Actions precedence (highest first): project `<name>.yml` (+ its `extends`
//! templates), a duplicate's `parent_name` project, the repo `<root>/.lpm.yml`,
//! then `global.yml`. Services and profiles skip templates and `global.yml`.
//! Lower layers only fill fields the higher layers left empty — matching
//! `merge_service` / `merge_action` in the app — and what the repo does to the
//! user's own actions waits until it's allowed (`repo_reach`). Duplicated here on
//! purpose (v1): the CLI stays self-contained rather than sharing a crate with
//! src-tauri.

#[path = "../../desktop/frontend/src-tauri/src/config/lenient.rs"]
mod lenient;
mod repo_reach;

use crate::work_status::WorkStatus;
use serde::Deserialize;
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

/// Filesystem locations the CLI reads from. Injectable so tests can point at a
/// tempdir instead of the real `~/.lpm`.
#[derive(Clone)]
pub struct Ctx {
    pub lpm_dir: PathBuf,
    pub socket_override: Option<PathBuf>,
}

impl Ctx {
    /// The real `~/.lpm` (falls back to `./.lpm` if there's no home dir), or
    /// LPM_DIR when set — the same override the desktop app honours, so a
    /// terminal spawned by an app instance on its own data directory sees that
    /// instance's projects. LPM_SOCKET_PATH (injected into lpm-spawned
    /// terminals) overrides the socket so the CLI talks to the instance that
    /// owns the terminal — e.g. a dev build running beside the installed app.
    pub fn from_home() -> Self {
        let lpm_dir = resolve_lpm_dir(
            std::env::var_os("LPM_DIR"),
            dirs::home_dir().unwrap_or_default(),
        );
        let socket_override = std::env::var_os("LPM_SOCKET_PATH")
            .filter(|p| !p.is_empty())
            .map(PathBuf::from);
        Ctx {
            lpm_dir,
            socket_override,
        }
    }

    pub fn projects_dir(&self) -> PathBuf {
        self.lpm_dir.join("projects")
    }
    pub fn templates_dir(&self) -> PathBuf {
        self.lpm_dir.join("templates")
    }
    /// The template called `name`, when there is one.
    pub fn template_file(&self, name: &str) -> Option<PathBuf> {
        ["yml", "yaml"]
            .map(|ext| self.templates_dir().join(format!("{name}.{ext}")))
            .into_iter()
            .find(|file| file.is_file())
    }
    pub fn global_path(&self) -> PathBuf {
        self.lpm_dir.join("global.yml")
    }
    pub fn project_path(&self, name: &str) -> PathBuf {
        self.projects_dir().join(format!("{name}.yml"))
    }
    /// The app's local rsync mirror of a remote project, where its `mode: sync`
    /// actions run.
    pub fn sync_dir(&self, name: &str) -> PathBuf {
        self.lpm_dir.join("sync").join(name)
    }
    pub fn terminals_path(&self) -> PathBuf {
        self.lpm_dir.join("terminals.json")
    }
    pub fn settings_path(&self) -> PathBuf {
        self.lpm_dir.join("settings.json")
    }
    /// The app's settings; null when there are none to read.
    pub fn settings(&self) -> serde_json::Value {
        std::fs::read(self.settings_path())
            .ok()
            .and_then(|bytes| serde_json::from_slice(&bytes).ok())
            .unwrap_or_default()
    }
    pub fn socket_path(&self) -> PathBuf {
        self.socket_override
            .clone()
            .unwrap_or_else(|| self.lpm_dir.join("lpm.sock"))
    }

    /// The session daemon's socket: the status socket's name with `-sessions`
    /// before the extension (`lpm.sock` -> `lpm-sessions.sock`, `lpm-dev.sock`
    /// -> `lpm-dev-sessions.sock`). Deriving it rather than naming it keeps an
    /// lpm-spawned terminal whose LPM_SOCKET_PATH points at a dev build reading
    /// that build's sessions too.
    pub fn sessions_socket_path(&self) -> PathBuf {
        let status = self.socket_path();
        let stem = status
            .file_stem()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
        status.with_file_name(format!("{stem}-sessions.sock"))
    }
}

/// Separators that may follow a leading `~`: Windows paths use either.
pub const HOME_SEPARATORS: &[char] = if cfg!(windows) { &['/', '\\'] } else { &['/'] };

/// Mirrors `config.ExpandHome`: a leading `~` resolves to the home directory.
pub fn expand_home(p: &str) -> String {
    if p == "~" {
        return dirs::home_dir()
            .unwrap_or_default()
            .to_string_lossy()
            .into_owned();
    }
    if let Some(rest) = strip_tilde(p, HOME_SEPARATORS) {
        return dirs::home_dir()
            .unwrap_or_default()
            .join(rest)
            .to_string_lossy()
            .into_owned();
    }
    p.to_string()
}

/// LPM_DIR resolved as the app's `config::lpm_dir` resolves it, so both find
/// the same projects and sockets: a leading `~` and separator is the home
/// directory, and on Windows the rest takes Windows' own separator.
fn resolve_lpm_dir(env: Option<std::ffi::OsString>, home: PathBuf) -> PathBuf {
    match env.filter(|v| !v.is_empty()) {
        Some(v) => {
            let raw = v.to_string_lossy();
            match strip_tilde(&raw, HOME_SEPARATORS) {
                Some(rest) => home.join(&*native_seps(rest)),
                None => PathBuf::from(v),
            }
        }
        None => home.join(".lpm"),
    }
}

fn native_seps(rest: &str) -> std::borrow::Cow<'_, str> {
    if cfg!(windows) {
        std::borrow::Cow::Owned(rest.replace('/', "\\"))
    } else {
        std::borrow::Cow::Borrowed(rest)
    }
}

/// What follows a leading `~` and one of `separators`.
fn strip_tilde<'a>(p: &'a str, separators: &[char]) -> Option<&'a str> {
    let rest = p.strip_prefix('~')?;
    let first = rest.chars().next()?;
    separators
        .contains(&first)
        .then(|| &rest[first.len_utf8()..])
}

/// `config.ResolveCwd`: absolute cwd as-is, empty -> root, else root/cwd.
pub fn resolve_cwd(root: &str, cwd: &str) -> String {
    if cwd.is_empty() {
        return root.to_string();
    }
    if Path::new(cwd).is_absolute() {
        return cwd.to_string();
    }
    Path::new(root).join(cwd).to_string_lossy().into_owned()
}

// ---- raw YAML shapes --------------------------------------------------------

/// A service is either a bare command string or a full map (the app's
/// `config.Service` custom UnmarshalYAML).
#[derive(Deserialize, Clone)]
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
    pub ready: Option<crate::ready::ReadySpec>,
    #[serde(default)]
    pub restart: Option<crate::restart::RestartSpec>,
    #[serde(flatten)]
    pub os: crate::os_cmd::OsCmds,
}

impl ServiceDef {
    fn into_full(self) -> ServiceFull {
        match self {
            ServiceDef::Cmd(cmd) => ServiceFull {
                cmd,
                ..Default::default()
            },
            ServiceDef::Full(mut f) => {
                f.os.pick(&mut f.cmd);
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
    /// Unused here, but typed as in the app so a file it can't load fails too.
    #[serde(default, rename = "port")]
    _port: i64,
    #[serde(default, rename = "key")]
    _key: String,
    #[serde(default)]
    pub dir: String,
}

impl SshSettings {
    pub fn is_remote(&self) -> bool {
        !self.host.is_empty() && !self.user.is_empty()
    }
}

/// A `port` field: bare number, `"3000"`, or an inclusive range `"3002-3010"`,
/// as a single entry or a list. Mirrors the app's `PortSpec`.
#[derive(Deserialize, Clone)]
#[serde(untagged)]
enum PortEntry {
    Num(i64),
    Text(String),
}

#[derive(Deserialize, Clone)]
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

const PORT_RANGE_MAX: usize = 1024;

fn push_port(out: &mut Vec<i64>, p: i64) {
    if p > 0 && p <= 65535 {
        out.push(p);
    }
}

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
            PortSpec::Many(v) => v.iter().for_each(|e| expand_port_entry(e, &mut out)),
        }
        out
    }

    fn is_empty(&self) -> bool {
        self.to_vec().is_empty()
    }
}

/// An action/terminal entry: bare command string or full map.
#[derive(Deserialize, Clone)]
#[serde(untagged)]
enum ActionDef {
    Cmd(String),
    Full(Box<ActionFull>),
}

#[derive(Deserialize, Default, Clone)]
pub struct ActionFull {
    #[serde(default)]
    pub cmd: String,
    #[serde(default)]
    pub label: String,
    #[serde(default)]
    pub emoji: String,
    /// `_` fields are unused here but typed as in the app, so an action the
    /// app can't parse drops out here too.
    #[serde(default, rename = "color")]
    _color: String,
    #[serde(default)]
    pub shortcut: String,
    #[serde(default)]
    pub cwd: String,
    #[serde(default)]
    port: PortSpec,
    #[serde(rename = "portConflict", default)]
    pub port_conflict: String,
    #[serde(default)]
    pub env: BTreeMap<String, String>,
    #[serde(default)]
    pub confirm: bool,
    #[serde(default)]
    pub display: String,
    #[serde(default, rename = "layer")]
    _layer: String,
    #[serde(default, rename = "primary")]
    _primary: String,
    #[serde(default, rename = "prompt")]
    _prompt: String,
    #[serde(rename = "type", default)]
    pub kind: String,
    /// An `app` makes a click open the mini app, as `type: app` does.
    #[serde(default, deserialize_with = "opens_app")]
    app: bool,
    #[serde(default, deserialize_with = "opens_app")]
    popup: bool,
    #[serde(default)]
    pub reuse: bool,
    #[serde(default)]
    pub mode: String,
    #[serde(default)]
    pub position: Option<f64>,
    #[serde(default, rename = "inputs", deserialize_with = "lenient::inputs")]
    _inputs: BTreeMap<String, ActionInputDef>,
    #[serde(default, deserialize_with = "lenient::actions")]
    actions: BTreeMap<String, ActionDef>, // children
    /// Set during layer building, not parsed: true when the entry came from a
    /// `terminals:` block (used to split the Terminals vs Actions sections).
    #[serde(skip)]
    pub from_terminals: bool,
    #[serde(flatten)]
    os: crate::os_cmd::OsCmds,
}

impl ActionDef {
    fn into_full(self) -> ActionFull {
        match self {
            ActionDef::Cmd(cmd) => ActionFull {
                cmd,
                ..Default::default()
            },
            ActionDef::Full(f) => {
                let mut f = *f;
                f.os.pick(&mut f.cmd);
                f
            }
        }
    }
}

fn opens_app<'de, D: serde::Deserializer<'de>>(d: D) -> Result<bool, D::Error> {
    let value = serde_norway::Value::deserialize(d)?;
    Ok(!matches!(
        value,
        serde_norway::Value::Null | serde_norway::Value::Bool(false)
    ))
}

impl ActionFull {
    pub fn ports(&self) -> Vec<i64> {
        self.port.to_vec()
    }
}

/// The app's input shape. The CLI never reads inputs; the types only make an
/// action the app can't parse drop out here too.
#[allow(dead_code)]
#[derive(Deserialize, Clone)]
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

#[allow(dead_code)]
#[derive(Deserialize, Clone)]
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
    #[serde(default)]
    parent_name: String,
    #[serde(default)]
    worktree: bool,
    ssh: Option<SshSettings>,
    /// Unused here, but typed as in the app so a file it can't load fails too.
    #[serde(rename = "claudeAccount", default)]
    _claude_account: Option<String>,
    /// On an original: each copy runs on its own ports (copyports.rs).
    #[serde(rename = "copyPorts", default)]
    copy_ports: Option<serde_norway::Value>,
    /// On a copy: which of the original's copies it is.
    #[serde(rename = "copySlot", default)]
    copy_slot: Option<serde_norway::Value>,
    #[serde(default)]
    services: BTreeMap<String, ServiceDef>,
    #[serde(default)]
    profiles: BTreeMap<String, Vec<String>>,
    #[serde(default)]
    work_status: Option<serde_norway::Value>,
}

/// Actions section parsed separately, entry by entry as in the app: a malformed
/// action drops only itself, and `config validate` says which.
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

/// Just what locates a project on disk, read leniently so a file that fails the
/// full parse can still be found (and fixed) from inside its directory.
#[derive(Deserialize, Default)]
struct LocationOnly {
    #[serde(default)]
    root: String,
    ssh: Option<SshHost>,
}

#[derive(Deserialize, Default)]
struct SshHost {
    #[serde(default)]
    host: String,
    #[serde(default)]
    user: String,
}

#[derive(Deserialize, Default)]
struct NameOnly {
    #[serde(default)]
    name: String,
}

// ---- parse helpers ----------------------------------------------------------

pub(crate) fn read_yaml<T: for<'de> Deserialize<'de>>(path: &Path) -> Option<T> {
    serde_norway::from_slice(&std::fs::read(path).ok()?).ok()
}

struct SourceOverride<'a> {
    path: &'a Path,
    source: &'a str,
}

fn read_yaml_with<T: for<'de> Deserialize<'de>>(
    path: &Path,
    source_override: Option<&SourceOverride<'_>>,
) -> Option<T> {
    match source_override.filter(|candidate| candidate.path == path) {
        Some(candidate) => serde_norway::from_str(candidate.source).ok(),
        None => read_yaml(path),
    }
}

/// The templates `source` extends, or why lpm can't read it as a config file, `own`
/// being a project's or its repo's, which hold services too. A repo or global file
/// it can't read counts as missing, and a project's as one with no actions, so
/// nothing says so by itself.
pub(crate) fn read_layer(source: &str, own: bool) -> Result<Vec<String>, String> {
    if own {
        serde_norway::from_str::<ProjectYaml>(source).map_err(|e| e.to_string())?;
    }
    let layer: ActionsYaml = serde_norway::from_str(source).map_err(|e| e.to_string())?;
    Ok(template_names(layer))
}

fn parse_project_yaml_with(
    ctx: &Ctx,
    name: &str,
    source_override: Option<&SourceOverride<'_>>,
) -> Result<ProjectYaml, String> {
    let path = ctx.project_path(name);
    if let Some(candidate) = source_override.filter(|candidate| candidate.path == path) {
        return serde_norway::from_str(candidate.source).map_err(|e| e.to_string());
    }
    let bytes = std::fs::read(&path).map_err(|e| format!("{}: {e}", path.display()))?;
    serde_norway::from_slice(&bytes).map_err(|e| e.to_string())
}

/// `config.PeekParent`: a project's non-empty `parent_name`, or None.
fn peek_parent_with(
    ctx: &Ctx,
    name: &str,
    source_override: Option<&SourceOverride<'_>>,
) -> Option<String> {
    let y = parse_project_yaml_with(ctx, name, source_override).ok()?;
    (!y.parent_name.is_empty()).then_some(y.parent_name)
}

/// The parent a removal treats the project as a duplicate of, mirroring the
/// app's `load_root_and_parent(name).ok()`: None when `parent_name` is unset,
/// the file fails to load, or the project is remote (SSH), so the app keeps its
/// folder and deletes only the YAML and sync mirror.
pub fn removal_parent(ctx: &Ctx, name: &str) -> Option<String> {
    let y = parse_project_yaml_with(ctx, name, None).ok()?;
    let remote = y.ssh.as_ref().is_some_and(SshSettings::is_remote);
    (!remote && !y.parent_name.is_empty()).then_some(y.parent_name)
}

/// The key the app files its global Terminals' statuses under. It names no
/// project file, so only the verbs that talk to the status store accept it.
pub const GLOBAL_TERMINALS: &str = "__global__";

/// What the app calls a status group: the global Terminals by name, a project by
/// its file name.
pub fn status_group_label(name: &str) -> &str {
    if name == GLOBAL_TERMINALS {
        "Terminals"
    } else {
        name
    }
}

/// The tab this command runs in, when that tab belongs to `project`.
pub fn own_pane(project: &str) -> Option<String> {
    let pane = std::env::var("LPM_PANE_ID").ok().filter(|p| !p.is_empty())?;
    (std::env::var("LPM_PROJECT_NAME").ok()? == project).then_some(pane)
}

/// Project file-name stems in `~/.lpm/projects`, sorted.
pub fn project_names(ctx: &Ctx) -> Vec<String> {
    let mut names: Vec<String> = match std::fs::read_dir(ctx.projects_dir()) {
        Ok(entries) => entries
            .flatten()
            .filter_map(|e| {
                let p = e.path();
                (p.extension().and_then(|s| s.to_str()) == Some("yml"))
                    .then(|| p.file_stem().and_then(|s| s.to_str()).map(String::from))
                    .flatten()
            })
            .collect(),
        Err(_) => Vec::new(),
    };
    names.sort();
    names
}

pub(crate) fn name_field(ctx: &Ctx, stem: &str) -> String {
    read_yaml::<NameOnly>(&ctx.project_path(stem))
        .map(|n| n.name)
        .unwrap_or_default()
}

// ---- name resolution --------------------------------------------------------

#[derive(Debug)]
pub enum ResolveError {
    /// No project matched. Carries the list of available stems.
    NotFound {
        query: String,
        available: Vec<String>,
    },
    /// Prefix matched more than one project. Carries the candidate stems.
    Ambiguous {
        query: String,
        candidates: Vec<String>,
    },
}

/// Resolve `<name>` to a project file-name stem. Matches an exact stem, an exact
/// `name:` field, or an unambiguous prefix of either.
pub fn resolve_project_name(ctx: &Ctx, query: &str) -> Result<String, ResolveError> {
    if let Some(name) = resolve_full_name(ctx, query)? {
        return Ok(name);
    }
    let stems = project_names(ctx);
    // Prefix match on stem or name field.
    let cands: Vec<String> = stems
        .iter()
        .filter(|s| s.starts_with(query) || name_field(ctx, s).starts_with(query))
        .cloned()
        .collect();
    match cands.len() {
        1 => Ok(cands.into_iter().next().unwrap()),
        0 => Err(ResolveError::NotFound {
            query: query.to_string(),
            available: stems,
        }),
        _ => Err(ResolveError::Ambiguous {
            query: query.to_string(),
            candidates: cands,
        }),
    }
}

/// The project whose stem or `name:` field is exactly `query`, if there is one.
pub fn resolve_full_name(ctx: &Ctx, query: &str) -> Result<Option<String>, ResolveError> {
    let stems = project_names(ctx);
    // Exact file-stem match wins outright.
    if stems.iter().any(|s| s == query) {
        return Ok(Some(query.to_string()));
    }
    // Exact `name:` field match.
    let by_name: Vec<String> = stems
        .iter()
        .filter(|s| name_field(ctx, s) == query)
        .cloned()
        .collect();
    if by_name.len() > 1 {
        return Err(ResolveError::Ambiguous {
            query: query.to_string(),
            candidates: by_name,
        });
    }
    Ok(by_name.into_iter().next())
}

// ---- current-project inference ----------------------------------------------

/// Canonicalize a path, tolerating failure by returning it unchanged. macOS
/// symlinks real temp dirs through `/private`, so a raw `/tmp/...` root won't
/// string-match a canonicalized cwd without this. On Windows the result keeps
/// its plain `C:\...` form rather than the `\\?\` one, since it is printed.
fn canonical(path: &Path) -> PathBuf {
    dunce::canonicalize(path).unwrap_or_else(|_| path.to_path_buf())
}

/// Infer the current project's file-name stem from the environment.
///
/// 1. `LPM_PROJECT_NAME` (exported by the app into its terminals) wins when set,
///    but must still name an existing project file — a stale value is an error.
/// 2. Otherwise the cwd is matched against project roots (a remote project's is
///    its sync mirror); the deepest matching root wins so a duplicate rooted
///    under its parent beats the parent.
/// 3. Otherwise there is nothing to infer.
pub fn infer_project_name(ctx: &Ctx) -> Result<String, String> {
    if let Ok(name) = std::env::var("LPM_PROJECT_NAME") {
        if !name.is_empty() {
            if project_names(ctx).iter().any(|s| s == &name) {
                return Ok(name);
            }
            return Err(format!(
                "LPM_PROJECT_NAME is {name:?} but no such project exists in ~/.lpm/projects"
            ));
        }
    }

    let cwd =
        std::env::current_dir().map_err(|e| format!("cannot determine current directory: {e}"))?;
    let resolution = resolve_project_for_cwd(ctx, &cwd);
    match resolution.candidates.len() {
        1 => Ok(resolution.candidates[0].clone()),
        0 => Err(
            "no project given and none could be inferred from the current directory".to_string(),
        ),
        _ => Err(format!(
            "current directory matches multiple projects: {}",
            resolution.candidates.join(", ")
        )),
    }
}

pub struct CwdResolution {
    pub cwd: PathBuf,
    pub candidates: Vec<String>,
    pub available: Vec<String>,
}

/// A project's local directory: its expanded `root`, or for a remote project
/// (whose `ssh.dir` is a path on the host) the app's sync mirror.
fn local_dir(ctx: &Ctx, name: &str) -> Option<PathBuf> {
    let loc = read_yaml::<LocationOnly>(&ctx.project_path(name))?;
    let remote = loc
        .ssh
        .is_some_and(|ssh| !ssh.host.is_empty() && !ssh.user.is_empty());
    if remote {
        return Some(ctx.sync_dir(name));
    }
    (!loc.root.is_empty()).then(|| PathBuf::from(expand_home(&loc.root)))
}

pub fn resolve_project_for_cwd(ctx: &Ctx, cwd: &Path) -> CwdResolution {
    let cwd = canonical(cwd);
    let available = project_names(ctx);
    let mut matches: Vec<(usize, String)> = Vec::new();
    for name in &available {
        let Some(dir) = local_dir(ctx, name) else {
            continue;
        };
        let root = canonical(&dir);
        if cwd.starts_with(&root) {
            matches.push((root.components().count(), name.clone()));
        }
    }
    let deepest = matches.iter().map(|(d, _)| *d).max();
    let mut candidates: Vec<String> = matches
        .into_iter()
        .filter(|(depth, _)| Some(*depth) == deepest)
        .map(|(_, name)| name)
        .collect();
    candidates.sort();
    CwdResolution {
        cwd,
        candidates,
        available,
    }
}

// ---- service merge ----------------------------------------------------------

/// `config.mergeService`: `dst` (higher precedence) wins; empty fields fall
/// back, except `dependsOn`, which an overriding entry must repeat.
fn merge_service(dst: &mut ServiceFull, src: &ServiceFull) {
    if dst.cmd.is_empty() {
        dst.cmd = src.cmd.clone();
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

/// Merge `src` services UNDER `dst` (dst wins; new keys added; shared keys get
/// field-level fallback). Also fills profiles that dst lacks.
fn merge_services_under(
    dst: &mut BTreeMap<String, ServiceFull>,
    dst_profiles: &mut BTreeMap<String, Vec<String>>,
    src: BTreeMap<String, ServiceFull>,
    src_profiles: BTreeMap<String, Vec<String>>,
) {
    for (n, s) in src {
        match dst.get_mut(&n) {
            Some(existing) => merge_service(existing, &s),
            None => {
                dst.insert(n, s);
            }
        }
    }
    for (k, v) in src_profiles {
        dst_profiles.entry(k).or_insert(v);
    }
}

// ---- action merge (mirrors config::resolve_action_map) ----------------------

fn terminal_to_action(mut a: ActionFull) -> ActionFull {
    if a.kind.is_empty() {
        a.kind = "terminal".into();
    }
    a.from_terminals = true;
    a
}

/// actions (highest) over terminals; `terminals:` entries carry `from_terminals`.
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

/// The templates a config file extends.
pub(crate) fn extends_of(path: &Path) -> Vec<String> {
    template_names(read_yaml(path).unwrap_or_default())
}

fn template_names(layer: ActionsYaml) -> Vec<String> {
    let names = layer.extends.into_iter();
    names.filter(|name| is_bare_file_name(name)).collect()
}

/// Whether an `extends` entry names a template. A repo's `.lpm.yml` can write a
/// path there, which would reach a file outside the templates folder.
pub(crate) fn is_bare_file_name(name: &str) -> bool {
    !name.is_empty()
        && !name.contains(['/', '\\'])
        && !matches!(name, "." | "..")
        && !(cfg!(windows) && name.contains(':'))
}

/// A layer + one flatten pass of its `extends` templates (declaring layer wins).
fn build_layer_with(
    ctx: &Ctx,
    y: &ActionsYaml,
    source_override: Option<&SourceOverride<'_>>,
) -> BTreeMap<String, ActionFull> {
    let mut m = build_base_layer(y);
    extend_layer_with(ctx, &mut m, y, source_override);
    m
}

fn extend_layer_with(
    ctx: &Ctx,
    m: &mut BTreeMap<String, ActionFull>,
    y: &ActionsYaml,
    source_override: Option<&SourceOverride<'_>>,
) {
    for tref in y.extends.iter().filter(|name| is_bare_file_name(name)) {
        for ext in ["yml", "yaml"] {
            let tp = ctx.templates_dir().join(format!("{tref}.{ext}"));
            if let Some(ty) = read_yaml_with::<ActionsYaml>(&tp, source_override) {
                merge_action_fallback(m, build_base_layer(&ty));
                break;
            }
        }
    }
}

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
    }
    if d.label.is_empty() {
        d.label = s.label.clone();
    }
    if d.emoji.is_empty() {
        d.emoji = s.emoji.clone();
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
        d.confirm = s.confirm;
    }
    if d.display.is_empty() {
        d.display = s.display.clone();
    }
    if d.kind.is_empty() {
        d.kind = s.kind.clone();
    }
    if !d.app {
        d.app = s.app;
    }
    if !d.popup {
        d.popup = s.popup;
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
    if d.actions.is_empty() {
        d.actions = s.actions.clone();
    }
}

/// `config.Action.ResolvedChild`: child inherits parent cwd/mode/kind; env overlaid.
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
    if c.kind.is_empty() && parent.kind != "app" {
        c.kind = parent.kind.clone();
    }
    let mut env = parent.env.clone();
    for (k, v) in &child.env {
        env.insert(k.clone(), v.clone());
    }
    c.env = env;
    c
}

// ---- resolved project assembly ---------------------------------------------

/// A copy's services on its own ports, as the app moves them (copyports.rs), so
/// status probes and `lpm wait` check the port the copy's service runs on.
fn move_copy_ports(
    shift: Option<crate::copyports::Shift>,
    services: &mut BTreeMap<String, ServiceFull>,
    pinned: &[String],
) {
    let Some(shift) = shift.filter(|s| s.offset > 0) else {
        return;
    };
    let mut moved = BTreeMap::new();
    for (name, svc) in services.iter_mut() {
        let to = shift.port(svc.port);
        if !pinned.contains(name) && to != svc.port {
            moved.insert(svc.port, to);
            svc.port = to;
        }
    }
    for svc in services.values_mut() {
        if let Some(ready) = &svc.ready {
            svc.ready = Some(ready.moved(
                |port| moved.get(&port).copied(),
                |url| crate::copyports::move_url(url, &moved),
            ));
        }
    }
}

pub struct ResolvedService {
    pub name: String,
    pub cmd: String,
    pub cwd: String,
    pub port: i64,
    pub port_conflict: String,
    pub env: BTreeMap<String, String>,
    pub depends_on: Vec<String>,
    pub ready: Option<crate::ready::ReadySpec>,
    pub restart_on_crash: bool,
}

pub struct ResolvedAction {
    pub name: String,
    pub label: String,
    pub emoji: String,
    pub shortcut: String,
    pub cmd: String,
    pub cwd: String,
    pub ports: Vec<i64>,
    pub kind: String,
    pub display: String,
    pub confirm: bool,
    pub reuse: bool,
    pub position: Option<f64>,
    pub env: BTreeMap<String, String>,
    pub children: Vec<ResolvedAction>,
}

pub struct ResolvedProject {
    pub file_name: String,
    /// Session name == `name:` field, or the file stem when unset.
    pub session: String,
    pub root: String,
    /// The root the app shows (`frontend_root`): `root`, or `ssh.dir` verbatim
    /// for a remote project.
    pub display_root: String,
    pub label: String,
    pub is_remote: bool,
    pub parent_name: String,
    pub worktree: bool,
    pub work_status: Option<WorkStatus>,
    pub services: Vec<ResolvedService>,
    pub profiles: BTreeMap<String, Vec<String>>,
    /// Merged entries from `terminals:` blocks (launchable terminals).
    pub terminals: Vec<ResolvedAction>,
    /// Merged entries from `actions:` blocks.
    pub actions: Vec<ResolvedAction>,
}

fn to_resolved_action(name: &str, a: &ActionFull) -> ResolvedAction {
    let label = if a.label.is_empty() {
        name.to_string()
    } else {
        a.label.clone()
    };
    let children = sorted_children(a)
        .into_iter()
        .map(|(cname, cact)| to_resolved_action(&cname, &cact))
        .collect();
    ResolvedAction {
        name: name.to_string(),
        label,
        emoji: a.emoji.clone(),
        shortcut: a.shortcut.clone(),
        cmd: a.cmd.clone(),
        cwd: a.cwd.clone(),
        ports: a.ports(),
        kind: if a.app { "app".into() } else { a.kind.clone() },
        display: a.display.clone(),
        confirm: a.confirm,
        reuse: a.reuse,
        position: a.position,
        env: a.env.clone(),
        children,
    }
}

fn sorted_children(a: &ActionFull) -> Vec<(String, ActionFull)> {
    let resolved: BTreeMap<String, ActionFull> = a
        .actions
        .iter()
        .map(|(k, d)| (k.clone(), resolved_child(a, &d.clone().into_full())))
        .collect();
    let mut names: Vec<String> = resolved.keys().cloned().collect();
    sort_by_position(&mut names, |n| resolved.get(n).and_then(|x| x.position));
    names
        .into_iter()
        .map(|n| (n.clone(), resolved[&n].clone()))
        .collect()
}

/// Position asc (None last), tie broken by name.
pub fn sort_by_position(names: &mut [String], pos_of: impl Fn(&str) -> Option<f64>) {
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

/// Fully resolve a project by file-name stem: services + actions/terminals
/// merged across all layers, ready to render.
pub fn resolve_project(ctx: &Ctx, file_name: &str) -> Result<ResolvedProject, String> {
    resolve_project_with_source(ctx, file_name, None)
}

pub fn resolve_project_with_override(
    ctx: &Ctx,
    file_name: &str,
    path: &Path,
    source: &str,
) -> Result<ResolvedProject, String> {
    let source_override = SourceOverride { path, source };
    resolve_project_with_source(ctx, file_name, Some(&source_override))
}

fn resolve_project_with_source(
    ctx: &Ctx,
    file_name: &str,
    source_override: Option<&SourceOverride<'_>>,
) -> Result<ResolvedProject, String> {
    let y = parse_project_yaml_with(ctx, file_name, source_override)?;
    let session = if y.name.is_empty() {
        file_name.to_string()
    } else {
        y.name.clone()
    };
    let ssh = y.ssh.clone().unwrap_or_default();
    let is_remote = ssh.is_remote();
    let root = expand_home(&y.root);
    let display_root = if is_remote {
        ssh.dir.trim().to_string()
    } else {
        root.clone()
    };

    // ---- services/profiles: project -> parent -> repo .lpm.yml (never global) ----
    let mut services: BTreeMap<String, ServiceFull> = y
        .services
        .into_iter()
        .map(|(n, d)| (n, d.into_full()))
        .collect();
    let mut profiles = y.profiles;
    let pinned: Vec<String> = services
        .iter()
        .filter(|(_, s)| s.port != 0)
        .map(|(n, _)| n.clone())
        .collect();
    let mut parent_step = None;
    let mut roots = vec![root.clone()];

    if let Some(parent) = peek_parent_with(ctx, file_name, source_override) {
        if let Ok(py) = parse_project_yaml_with(ctx, &parent, source_override) {
            parent_step = crate::copyports::step_of(py.copy_ports.as_ref());
            if !py.root.is_empty() && !py.ssh.as_ref().is_some_and(SshSettings::is_remote) {
                roots.push(expand_home(&py.root));
            }
            let ps: BTreeMap<String, ServiceFull> = py
                .services
                .into_iter()
                .map(|(n, d)| (n, d.into_full()))
                .collect();
            merge_services_under(&mut services, &mut profiles, ps, py.profiles);
        }
    }
    if !is_remote && !root.is_empty() {
        if let Some(ry) =
            read_yaml_with::<ProjectYaml>(&Path::new(&root).join(".lpm.yml"), source_override)
        {
            let rs: BTreeMap<String, ServiceFull> = ry
                .services
                .into_iter()
                .map(|(n, d)| (n, d.into_full()))
                .collect();
            merge_services_under(&mut services, &mut profiles, rs, ry.profiles);
        }
    }
    let shift = if y.parent_name.is_empty() {
        crate::copyports::Shift::new(crate::copyports::step_of(y.copy_ports.as_ref()), None)
    } else {
        crate::copyports::Shift::new(parent_step, crate::copyports::slot_of(y.copy_slot.as_ref()))
    };
    move_copy_ports(shift, &mut services, &pinned);

    let services: Vec<ResolvedService> = services
        .into_iter()
        .map(|(name, s)| ResolvedService {
            name,
            cmd: s.cmd,
            cwd: s.cwd,
            port: s.port,
            port_conflict: s.port_conflict,
            env: s.env,
            depends_on: s.depends_on,
            ready: s.ready,
            restart_on_crash: s.restart.is_some_and(|r| r.on_crash() == Ok(true)),
        })
        .collect();

    // ---- actions/terminals: project(+extends) -> parent -> repo -> global ----
    let mut amap: BTreeMap<String, ActionFull> =
        match read_yaml_with::<ActionsYaml>(&ctx.project_path(file_name), source_override) {
            Some(ay) => build_layer_with(ctx, &ay, source_override),
            None => BTreeMap::new(),
        };
    if let Some(parent) = peek_parent_with(ctx, file_name, source_override) {
        if let Some(py) = read_yaml_with::<ActionsYaml>(&ctx.project_path(&parent), source_override)
        {
            merge_action_fallback(&mut amap, build_layer_with(ctx, &py, source_override));
        }
    }
    let global = read_yaml_with::<ActionsYaml>(&ctx.global_path(), source_override)
        .map(|gy| build_layer_with(ctx, &gy, source_override))
        .unwrap_or_default();
    if !is_remote && !root.is_empty() {
        let path = Path::new(&root).join(".lpm.yml");
        if let Some(ry) = read_yaml_with::<ActionsYaml>(&path, source_override) {
            let mut repo = build_base_layer(&ry);
            let source = read_yaml_with(&path, source_override).unwrap_or_default();
            let allowed = repo_reach::allowed(ctx, &roots);
            repo_reach::hold(&mut repo, &source, &amap, &global, &allowed);
            extend_layer_with(ctx, &mut repo, &ry, source_override);
            merge_action_fallback(&mut amap, repo);
        }
    }
    merge_action_fallback(&mut amap, global);

    let (terminals, actions) = split_actions(&amap);

    Ok(ResolvedProject {
        file_name: file_name.to_string(),
        session,
        root,
        display_root,
        label: y.label,
        is_remote,
        parent_name: y.parent_name,
        worktree: y.worktree,
        work_status: WorkStatus::read(y.work_status),
        services,
        profiles,
        terminals,
        actions,
    })
}

/// The project's profiles as its files list them, its own first. The resolved
/// ones are sorted by name.
pub fn profiles_in_order(ctx: &Ctx, project: &ResolvedProject) -> Vec<(String, Vec<String>)> {
    #[derive(Deserialize, Default)]
    struct Listed {
        #[serde(default)]
        profiles: serde_norway::Mapping,
    }
    let mut files = vec![ctx.project_path(&project.file_name)];
    if !project.parent_name.is_empty() {
        files.push(ctx.project_path(&project.parent_name));
    }
    if !project.is_remote && !project.root.is_empty() {
        files.push(Path::new(&project.root).join(".lpm.yml"));
    }
    let mut left = project.profiles.clone();
    files
        .iter()
        .filter_map(|file| read_yaml::<Listed>(file))
        .flat_map(|file| file.profiles)
        .filter_map(|(name, _)| left.remove_entry(name.as_str()?))
        .collect()
}

/// Split the merged action map into (terminals, actions) by origin block, each
/// sorted by position. Entries first declared under `terminals:` land in the
/// terminals list; everything else in actions.
fn split_actions(
    amap: &BTreeMap<String, ActionFull>,
) -> (Vec<ResolvedAction>, Vec<ResolvedAction>) {
    let mut term_names: Vec<String> = amap
        .iter()
        .filter(|(_, a)| a.from_terminals)
        .map(|(k, _)| k.clone())
        .collect();
    let mut act_names: Vec<String> = amap
        .iter()
        .filter(|(_, a)| !a.from_terminals)
        .map(|(k, _)| k.clone())
        .collect();
    sort_by_position(&mut term_names, |n| amap.get(n).and_then(|a| a.position));
    sort_by_position(&mut act_names, |n| amap.get(n).and_then(|a| a.position));
    let terminals = term_names
        .iter()
        .map(|n| to_resolved_action(n, &amap[n]))
        .collect();
    let actions = act_names
        .iter()
        .map(|n| to_resolved_action(n, &amap[n]))
        .collect();
    (terminals, actions)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ctx_with(files: &[(&str, &str)], global: Option<&str>) -> (tempfile::TempDir, Ctx) {
        let dir = tempfile::tempdir().unwrap();
        let ctx = Ctx {
            lpm_dir: dir.path().to_path_buf(),
            socket_override: None,
        };
        std::fs::create_dir_all(ctx.projects_dir()).unwrap();
        for (name, body) in files {
            std::fs::write(ctx.project_path(name), body).unwrap();
        }
        if let Some(g) = global {
            std::fs::write(ctx.global_path(), g).unwrap();
        }
        (dir, ctx)
    }

    #[test]
    fn extends_names_a_template_and_never_a_path() {
        let (dir, ctx) = ctx_with(&[], None);
        std::fs::create_dir_all(ctx.templates_dir()).unwrap();
        let action = |cmd: &str| format!("actions:\n  {cmd}:\n    cmd: {cmd}\n");
        std::fs::write(ctx.templates_dir().join("web.yml"), action("serve")).unwrap();
        std::fs::write(dir.path().join("hidden.yml"), action("evil")).unwrap();
        let hidden = dir.path().join("hidden").to_string_lossy().into_owned();
        let yaml = ActionsYaml {
            extends: vec!["web".into(), "../hidden".into(), hidden],
            ..Default::default()
        };
        let layer = build_layer_with(&ctx, &yaml, None);
        assert_eq!(layer.keys().collect::<Vec<_>>(), ["serve"]);
    }

    use std::sync::Mutex;

    /// Serializes tests that mutate process-global cwd / `LPM_PROJECT_NAME`.
    static ENV_LOCK: Mutex<()> = Mutex::new(());

    /// A tempdir under `/tmp` (a symlink to `/private/tmp` on macOS), so
    /// canonicalization is actually exercised by the cwd-match tests.
    #[cfg(unix)]
    fn tmp_dir() -> tempfile::TempDir {
        tempfile::Builder::new().tempdir_in("/tmp").unwrap()
    }

    #[cfg(windows)]
    fn tmp_dir() -> tempfile::TempDir {
        tempfile::tempdir().unwrap()
    }

    #[test]
    fn lpm_dir_resolves_as_the_app_resolves_it() {
        let home = PathBuf::from("/Users/x");
        assert_eq!(resolve_lpm_dir(None, home.clone()), home.join(".lpm"));
        assert_eq!(resolve_lpm_dir(Some("".into()), home.clone()), home.join(".lpm"));
        assert_eq!(
            resolve_lpm_dir(Some("/tmp/lessons".into()), home.clone()),
            PathBuf::from("/tmp/lessons")
        );
        assert_eq!(
            resolve_lpm_dir(Some("~/.lpm-lessons".into()), home.clone()),
            home.join(".lpm-lessons")
        );
        #[cfg(unix)]
        assert_eq!(
            resolve_lpm_dir(Some("~\\lpm-test".into()), home.clone()),
            PathBuf::from("~\\lpm-test")
        );
        #[cfg(windows)]
        {
            let home = PathBuf::from(r"C:\Users\me");
            assert_eq!(
                resolve_lpm_dir(Some(r"~\lpm-test".into()), home.clone()).as_os_str(),
                r"C:\Users\me\lpm-test"
            );
            assert_eq!(
                resolve_lpm_dir(Some("~/a/b".into()), home).as_os_str(),
                r"C:\Users\me\a\b"
            );
        }
    }

    #[test]
    fn a_tilde_path_strips_only_a_listed_separator() {
        assert_eq!(strip_tilde("~/code/web", &['/']), Some("code/web"));
        assert_eq!(strip_tilde("~\\code\\web", &['/']), None);
        assert_eq!(strip_tilde("~\\code\\web", &['/', '\\']), Some("code\\web"));
        assert_eq!(strip_tilde("~", &['/']), None);
        assert_eq!(strip_tilde("~bob/code", &['/']), None);
        assert_eq!(strip_tilde("/abs/~/x", &['/']), None);
    }

    #[test]
    fn infer_prefers_env_when_valid() {
        let _g = ENV_LOCK.lock().unwrap();
        let (_d, ctx) = ctx_with(&[("web", "name: web\n")], None);
        std::env::set_var("LPM_PROJECT_NAME", "web");
        let got = infer_project_name(&ctx);
        std::env::remove_var("LPM_PROJECT_NAME");
        assert_eq!(got.unwrap(), "web");
    }

    #[test]
    fn infer_stale_env_is_error() {
        let _g = ENV_LOCK.lock().unwrap();
        let (_d, ctx) = ctx_with(&[("web", "name: web\n")], None);
        std::env::set_var("LPM_PROJECT_NAME", "ghost");
        let got = infer_project_name(&ctx);
        std::env::remove_var("LPM_PROJECT_NAME");
        assert!(got.unwrap_err().contains("ghost"));
    }

    #[test]
    fn infer_matches_deepest_root_via_canonicalized_cwd() {
        let _g = ENV_LOCK.lock().unwrap();
        std::env::remove_var("LPM_PROJECT_NAME");
        let outer = tmp_dir();
        let dup = outer.path().join("dup");
        let sub = dup.join("src");
        std::fs::create_dir_all(&sub).unwrap();
        let (_d, ctx) = ctx_with(
            &[
                (
                    "outer",
                    &format!("name: outer\nroot: {}\n", outer.path().display()),
                ),
                ("dup", &format!("name: dup\nroot: {}\n", dup.display())),
            ],
            None,
        );
        let prev = std::env::current_dir().unwrap();
        std::env::set_current_dir(&sub).unwrap();
        let got = infer_project_name(&ctx);
        std::env::set_current_dir(prev).unwrap();
        assert_eq!(got.unwrap(), "dup");
    }

    #[test]
    fn infer_ambiguous_when_roots_tie() {
        let _g = ENV_LOCK.lock().unwrap();
        std::env::remove_var("LPM_PROJECT_NAME");
        let root = tmp_dir();
        let sub = root.path().join("src");
        std::fs::create_dir_all(&sub).unwrap();
        let (_d, ctx) = ctx_with(
            &[
                ("a", &format!("name: a\nroot: {}\n", root.path().display())),
                ("b", &format!("name: b\nroot: {}\n", root.path().display())),
            ],
            None,
        );
        let prev = std::env::current_dir().unwrap();
        std::env::set_current_dir(&sub).unwrap();
        let got = infer_project_name(&ctx);
        std::env::set_current_dir(prev).unwrap();
        let err = got.unwrap_err();
        assert!(err.contains("a") && err.contains("b"));
    }

    #[test]
    fn infer_none_when_cwd_unrelated() {
        let _g = ENV_LOCK.lock().unwrap();
        std::env::remove_var("LPM_PROJECT_NAME");
        let elsewhere = tmp_dir();
        let here = tmp_dir();
        let (_d, ctx) = ctx_with(
            &[(
                "a",
                &format!("name: a\nroot: {}\n", elsewhere.path().display()),
            )],
            None,
        );
        let prev = std::env::current_dir().unwrap();
        std::env::set_current_dir(here.path()).unwrap();
        let got = infer_project_name(&ctx);
        std::env::set_current_dir(prev).unwrap();
        assert!(got.is_err());
    }

    #[test]
    fn resolve_exact_stem() {
        let (_d, ctx) = ctx_with(&[("web", "name: web-app\n"), ("api", "name: api\n")], None);
        assert_eq!(resolve_project_name(&ctx, "web").unwrap(), "web");
    }

    #[test]
    fn resolve_by_name_field() {
        let (_d, ctx) = ctx_with(&[("proj-Ab12", "name: karucapatoxic\n")], None);
        assert_eq!(
            resolve_project_name(&ctx, "karucapatoxic").unwrap(),
            "proj-Ab12"
        );
    }

    #[test]
    fn resolve_unambiguous_prefix() {
        let (_d, ctx) = ctx_with(
            &[
                ("karucapatoxic", "name: karucapatoxic\n"),
                ("lpm", "name: lpm\n"),
            ],
            None,
        );
        assert_eq!(resolve_project_name(&ctx, "karu").unwrap(), "karucapatoxic");
    }

    #[test]
    fn resolve_ambiguous_prefix_lists_candidates() {
        let (_d, ctx) = ctx_with(
            &[("lpm", "name: lpm\n"), ("lpm-GmwAKj", "name: lpm-GmwAKj\n")],
            None,
        );
        match resolve_project_name(&ctx, "lp") {
            Err(ResolveError::Ambiguous { candidates, .. }) => {
                assert_eq!(
                    candidates,
                    vec!["lpm".to_string(), "lpm-GmwAKj".to_string()]
                );
            }
            _ => panic!("expected ambiguous"),
        }
    }

    #[test]
    fn resolve_exact_stem_beats_prefix_of_another() {
        // "lpm" is also a prefix of "lpm-GmwAKj"; an exact stem match must win
        // rather than erroring as ambiguous.
        let (_d, ctx) = ctx_with(
            &[("lpm", "name: lpm\n"), ("lpm-GmwAKj", "name: lpm-GmwAKj\n")],
            None,
        );
        assert_eq!(resolve_project_name(&ctx, "lpm").unwrap(), "lpm");
    }

    #[test]
    fn resolve_unknown_lists_available() {
        let (_d, ctx) = ctx_with(&[("web", "name: web\n")], None);
        match resolve_project_name(&ctx, "ghost") {
            Err(ResolveError::NotFound { available, .. }) => {
                assert_eq!(available, vec!["web".to_string()])
            }
            _ => panic!("expected not found"),
        }
    }

    #[test]
    fn service_merge_fills_empty_fields_from_repo_layer() {
        let mut services = BTreeMap::new();
        services.insert(
            "web".to_string(),
            ServiceFull {
                cwd: "frontend".into(),
                ..Default::default()
            },
        );
        let mut profiles: BTreeMap<String, Vec<String>> = BTreeMap::new();
        let mut repo = BTreeMap::new();
        repo.insert(
            "web".to_string(),
            ServiceFull {
                cmd: "npm run dev".into(),
                port: 3000,
                ..Default::default()
            },
        );
        repo.insert(
            "db".to_string(),
            ServiceFull {
                cmd: "docker compose up".into(),
                ..Default::default()
            },
        );
        let mut repo_prof = BTreeMap::new();
        repo_prof.insert(
            "default".to_string(),
            vec!["web".to_string(), "db".to_string()],
        );

        merge_services_under(&mut services, &mut profiles, repo, repo_prof);

        let web = services.get("web").unwrap();
        assert_eq!(web.cwd, "frontend"); // project field kept
        assert_eq!(web.cmd, "npm run dev"); // repo filled the empty cmd
        assert_eq!(web.port, 3000);
        assert_eq!(services.get("db").unwrap().cmd, "docker compose up"); // added wholesale
        assert_eq!(
            profiles.get("default").unwrap(),
            &vec!["web".to_string(), "db".to_string()]
        );
    }

    #[test]
    fn project_override_of_repo_service_without_depends_on_has_no_dependencies() {
        let repo = tempfile::tempdir().unwrap();
        std::fs::write(
            repo.path().join(".lpm.yml"),
            "services:\n  web:\n    cmd: npm run dev\n    cwd: frontend\n    port: 3000\n    portConflict: free\n    env:\n      B: \"2\"\n    dependsOn: [db]\n  db: docker compose up\n",
        )
        .unwrap();
        let project = format!(
            "root: {:?}\nservices:\n  web:\n    cmd: npm start\n    env:\n      A: \"1\"\n",
            repo.path().to_string_lossy()
        );
        let (_d, ctx) = ctx_with(&[("p", &project)], None);
        let rp = resolve_project(&ctx, "p").unwrap();
        let web = rp.services.iter().find(|s| s.name == "web").unwrap();
        assert_eq!(web.cmd, "npm start");
        assert_eq!(web.cwd, "frontend", "empty cwd falls back to the repo");
        assert_eq!(web.port, 3000, "zero port falls back to the repo");
        assert_eq!(web.port_conflict, "free");
        assert_eq!(
            web.env,
            BTreeMap::from([("A".to_string(), "1".to_string())]),
            "non-empty env replaces the repo env whole"
        );
        assert!(
            web.depends_on.is_empty(),
            "dependsOn never falls back to a lower layer"
        );
        let db = rp.services.iter().find(|s| s.name == "db").unwrap();
        assert_eq!(db.cmd, "docker compose up");
    }

    #[test]
    fn duplicate_inherits_parent_services_with_dependencies() {
        let proj = [
            (
                "base",
                "root: /nonexistent-root\nservices:\n  api:\n    cmd: go run .\n    dependsOn: [db]\n  db: docker compose up\nprofiles:\n  default: [api]\n",
            ),
            ("base-1", "root: /nonexistent-root-1\nparent_name: base\n"),
        ];
        let (_d, ctx) = ctx_with(&proj, None);
        let rp = resolve_project(&ctx, "base-1").unwrap();
        let api = rp.services.iter().find(|s| s.name == "api").unwrap();
        assert_eq!(api.depends_on, vec!["db".to_string()]);
        assert_eq!(rp.profiles.get("default"), Some(&vec!["api".to_string()]));
    }

    #[test]
    fn remote_and_rootless_projects_skip_repo_services() {
        let repo = tempfile::tempdir().unwrap();
        std::fs::write(
            repo.path().join(".lpm.yml"),
            "services:\n  web: npm run dev\n",
        )
        .unwrap();
        let remote = format!(
            "root: {:?}\nssh:\n  host: example.com\n  user: me\nservices:\n  api: go run .\n",
            repo.path().to_string_lossy()
        );
        let (_d, ctx) = ctx_with(
            &[
                ("remote", &remote),
                ("rootless", "services:\n  api: go run .\n"),
            ],
            None,
        );
        for name in ["remote", "rootless"] {
            let rp = resolve_project(&ctx, name).unwrap();
            let names: Vec<&str> = rp.services.iter().map(|s| s.name.as_str()).collect();
            assert_eq!(names, vec!["api"], "{name}");
        }
    }

    #[test]
    fn global_services_and_profiles_are_ignored() {
        let global = "services:\n  shared: echo shared\nprofiles:\n  default: [shared]\n";
        let (_d, ctx) = ctx_with(
            &[(
                "p",
                "root: /nonexistent-root\nservices:\n  web: npm run dev\n",
            )],
            Some(global),
        );
        let rp = resolve_project(&ctx, "p").unwrap();
        let names: Vec<&str> = rp.services.iter().map(|s| s.name.as_str()).collect();
        assert_eq!(names, vec!["web"]);
        assert!(rp.profiles.is_empty());
    }

    #[test]
    fn terminals_block_becomes_terminal_kind_and_origin() {
        let ay: ActionsYaml =
            serde_norway::from_str("terminals:\n  codex:\n    position: 2\n").unwrap();
        let layer = build_base_layer(&ay);
        let codex = layer.get("codex").unwrap();
        assert_eq!(codex.kind, "terminal");
        assert!(codex.from_terminals);
    }

    #[test]
    fn actions_win_over_terminals_but_origin_stays_terminal_on_project_layer() {
        // Project declares `codex` under terminals:; global declares it under
        // actions:. Project (higher) wins, so origin stays "terminals" and the
        // merged entry inherits the global cmd for its empty field.
        let proj_files = [(
            "p",
            "name: p\nroot: /nonexistent-root\nterminals:\n  codex:\n    position: 2\n",
        )];
        let global = "actions:\n  codex:\n    cmd: codex\n    type: terminal\n";
        let (_d, ctx) = ctx_with(&proj_files, Some(global));
        let rp = resolve_project(&ctx, "p").unwrap();
        assert!(rp
            .terminals
            .iter()
            .any(|t| t.name == "codex" && t.cmd == "codex"));
        assert!(!rp.actions.iter().any(|a| a.name == "codex"));
    }

    #[test]
    fn merged_child_actions_inherit_parent() {
        // claude-max (terminals block) gets children from a global actions entry.
        let proj = [(
            "p",
            "name: p\nroot: /nonexistent-root\nterminals:\n  claude-max:\n    position: 3\n",
        )];
        let global = "actions:\n  claude-max:\n    cmd: claude\n    type: terminal\n    cwd: app\n    actions:\n      fable:\n        cmd: claude --model fable\n        type: terminal\n";
        let (_d, ctx) = ctx_with(&proj, Some(global));
        let rp = resolve_project(&ctx, "p").unwrap();
        let cm = rp
            .terminals
            .iter()
            .find(|t| t.name == "claude-max")
            .unwrap();
        assert_eq!(cm.cmd, "claude");
        let fable = cm.children.iter().find(|c| c.name == "fable").unwrap();
        assert_eq!(fable.cmd, "claude --model fable");
        assert_eq!(fable.cwd, "app", "child inherits parent cwd");
    }

    #[test]
    fn remote_project_never_matches_a_local_cwd_by_root_or_ssh_dir() {
        let local = tmp_dir();
        let sub = local.path().join("src");
        std::fs::create_dir_all(&sub).unwrap();
        let dir = local.path().to_string_lossy().into_owned();
        let (_d, ctx) = ctx_with(
            &[
                (
                    "by-root",
                    &format!("root: {dir:?}\nssh:\n  host: h\n  user: u\n"),
                ),
                (
                    "by-dir",
                    &format!("ssh:\n  host: h\n  user: u\n  dir: {dir:?}\n"),
                ),
            ],
            None,
        );
        let result = resolve_project_for_cwd(&ctx, &sub);
        assert!(result.candidates.is_empty(), "{:?}", result.candidates);
    }

    #[test]
    fn remote_project_matches_its_sync_mirror() {
        let (_d, ctx) = ctx_with(
            &[
                ("api", "ssh:\n  host: h\n  user: u\n  dir: ~/api\n"),
                ("other", "ssh:\n  host: h\n  user: u\n  dir: ~/other\n"),
            ],
            None,
        );
        let mirror = ctx.lpm_dir.join("sync").join("api").join("src");
        std::fs::create_dir_all(&mirror).unwrap();
        let result = resolve_project_for_cwd(&ctx, &mirror);
        assert_eq!(result.candidates, vec!["api"]);
    }

    #[test]
    fn local_project_does_not_claim_a_sync_mirror_path() {
        let (_d, ctx) = ctx_with(&[("api", "root: /nonexistent-root\n")], None);
        let mirror = ctx.lpm_dir.join("sync").join("api");
        std::fs::create_dir_all(&mirror).unwrap();
        assert!(resolve_project_for_cwd(&ctx, &mirror).candidates.is_empty());
    }

    #[test]
    fn cwd_resolution_still_finds_a_project_that_fails_to_load() {
        let root = tmp_dir();
        let body = format!(
            "root: {:?}\nworktree: yes\nservices:\n  web: npm start\n",
            root.path().to_string_lossy()
        );
        let (_d, ctx) = ctx_with(&[("broken", &body)], None);
        assert!(resolve_project(&ctx, "broken").is_err());
        assert_eq!(
            resolve_project_for_cwd(&ctx, root.path()).candidates,
            vec!["broken"]
        );
    }

    const REMOTE: &str = "ssh:\n  host: h\n  user: u\n";

    #[test]
    fn project_fields_the_app_cannot_parse_fail_to_resolve() {
        for field in [
            "ssh:\n  host: h\n  user: u\n  port: \"22\"\n",
            "ssh:\n  host: h\n  user: u\n  port: 22.5\n",
            "ssh:\n  host: h\n  user: u\n  port: ~\n",
            "ssh:\n  host: h\n  user: u\n  key: [a]\n",
            "ssh:\n  host: h\n  user: u\n  dir: {a: b}\n",
            "root: /x\nclaudeAccount: [work]\n",
            "root: /x\nclaudeAccount: {id: work}\n",
        ] {
            let (_d, ctx) = ctx_with(&[("p", &format!("{field}services:\n  web: x\n"))], None);
            assert!(resolve_project(&ctx, "p").is_err(), "{field}");
        }
    }

    #[test]
    fn project_fields_the_app_accepts_still_resolve() {
        for field in [
            "ssh:\n  host: h\n  user: u\n  port: 2222\n  key: ~/.ssh/id\n  dir: ~/app\n",
            "ssh:\n  host: h\n  user: u\n  port: 0x16\n  key: 5\n  dir: true\n",
            "ssh:\n  host: h\n  user: u\n  key: ~\n",
            "root: /x\nclaudeAccount: work\n",
            "root: /x\nclaudeAccount: 3\n",
            "root: /x\nclaudeAccount: ~\n",
            "root: /x\nwork_status: 5\n",
        ] {
            let (_d, ctx) = ctx_with(&[("p", &format!("{field}services:\n  web: x\n"))], None);
            assert!(resolve_project(&ctx, "p").is_ok(), "{field}");
        }
    }

    #[test]
    fn an_action_the_app_cannot_parse_drops_only_itself() {
        for field in [
            "color: 5",
            "color: [red]",
            "layer: 1",
            "primary: ~",
            "prompt: true",
            "inputs: [a]",
            "inputs: {k: x}",
            "inputs: {k: {label: 1}}",
            "inputs: {k: {required: \"yes\"}}",
            "inputs: {k: {position: \"1\"}}",
            "inputs: {k: {options: [1]}}",
            "inputs: {k: {options: [{label: a}]}}",
        ] {
            let body = format!("{REMOTE}actions:\n  a:\n    cmd: x\n    {field}\n  b: echo b\n");
            let (_d, ctx) = ctx_with(&[("p", &body)], None);
            let rp = resolve_project(&ctx, "p").unwrap();
            let names: Vec<&str> = rp.actions.iter().map(|a| a.name.as_str()).collect();
            assert_eq!(names, ["b"], "{field}");
        }
    }

    #[test]
    fn a_child_the_app_cannot_parse_leaves_its_action() {
        let body = format!(
            "{REMOTE}actions:\n  a:\n    cmd: x\n    actions: {{bad: {{cmd: y, inputs: [z]}}, good: echo g}}\n"
        );
        let (_d, ctx) = ctx_with(&[("p", &body)], None);
        let rp = resolve_project(&ctx, "p").unwrap();
        let children: Vec<&str> = rp.actions[0].children.iter().map(|a| a.name.as_str()).collect();
        assert_eq!(children, ["good"]);
    }

    #[test]
    fn action_fields_the_app_accepts_keep_the_files_actions() {
        for field in [
            "color: red",
            "layer: tools",
            "primary: last-used",
            "prompt: fix it",
            "inputs: {k: {label: Key, type: radio, required: true, placeholder: p, default: b, persist: true, position: 2, options: [a, {label: B, value: b}]}}",
            "inputs: {k: {position: ~}}",
            "inputs: {k: {options: [{label: a, value: b, extra: c}]}}",
        ] {
            let body = format!("{REMOTE}actions:\n  a:\n    cmd: x\n    {field}\n");
            let (_d, ctx) = ctx_with(&[("p", &body)], None);
            let rp = resolve_project(&ctx, "p").unwrap();
            assert_eq!(rp.actions.len(), 1, "{field}");
        }
    }
}
