//! Extra Codex accounts: the list the user keeps in Settings, and the folder
//! each one signs in under.
//!
//! Codex keeps everything it knows in one folder (`CODEX_HOME`), its login
//! among it. An added account is a folder of its own under
//! `~/.lpm/codex-accounts/<id>`, with the settings, instructions, skills and
//! hooks of the main folder linked into it. Its login and its conversations
//! stay its own: Codex ties a conversation to the account that started it, so
//! one is always carried on where it began.
use crate::claude_dirs::kept_main_label;
use crate::codex_login::{self, Login};
use crate::config;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::{BTreeMap, HashMap};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

pub const CODEX_HOME_ENV: &str = "CODEX_HOME";
pub use crate::claude_dirs::MAIN_LOGIN;
const DIR: &str = "codex-accounts";
pub const REGISTRY: &str = "codex-accounts.json";

/// What an account's folder shares with the main one. Never `auth.json` (the
/// login) nor `sessions` and the databases beside it (the conversations).
const SHARED: [&str; 9] = [
    "config.toml",
    "hooks.json",
    "AGENTS.md",
    "AGENTS.override.md",
    "prompts",
    "skills",
    "rules",
    "themes",
    ".tmp/marketplaces",
];
/// Codex's named profiles, one `<name>.config.toml` each.
const PROFILE_SUFFIX: &str = ".config.toml";
const PLUGIN_CACHE: &str = "plugins/cache";
/// The marketplaces whose plugins belong to the ChatGPT account: Codex deletes
/// from their cache whatever the signed-in account hasn't installed, so shared
/// ones would have two accounts deleting each other's.
const ACCOUNT_MARKETPLACES: [&str; 6] = [
    "openai-curated-remote",
    "created-by-me-remote",
    "workspace-directory",
    "workspace-shared-with-me",
    "workspace-shared-with-me-private",
    "workspace-shared-with-me-unlisted",
];

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub struct CodexAccount {
    pub id: String,
    pub label: String,
}

#[derive(Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct Registry {
    #[serde(default)]
    accounts: Vec<CodexAccount>,
    /// What the user calls the main login; empty until they name it.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    main_label: String,
}

/// One folder Codex runs from.
#[derive(Clone, Debug, PartialEq)]
pub struct CodexHome {
    /// `default` for the main login.
    pub id: String,
    pub dir: PathBuf,
}

fn accounts_dir() -> PathBuf {
    config::lpm_dir().join(DIR)
}

pub fn registry_path() -> PathBuf {
    config::lpm_dir().join(REGISTRY)
}

fn valid_id(id: &str) -> bool {
    id != MAIN_LOGIN && config::valid_claude_account_id(id)
}

/// The accounts added in Settings, in the order they were added.
pub fn registered() -> Vec<CodexAccount> {
    registered_at(&registry_path())
}

fn registry_at(path: &Path) -> Registry {
    std::fs::read(path)
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

/// The name given to the main login; empty while it has none.
pub fn main_label() -> String {
    registry_at(&registry_path()).main_label
}

/// The names given to the Codex accounts, by id; the main login is among them
/// once it has one.
pub(crate) fn labels() -> HashMap<String, String> {
    let registry = registry_at(&registry_path());
    let main =
        (!registry.main_label.is_empty()).then(|| (MAIN_LOGIN.to_string(), registry.main_label));
    let added = registry.accounts.into_iter().map(|a| (a.id, a.label));
    added.chain(main).collect()
}

fn registered_at(path: &Path) -> Vec<CodexAccount> {
    known_at(path).accounts
}

/// The registry without the accounts whose id can't be one.
fn known_at(path: &Path) -> Registry {
    let mut registry = registry_at(path);
    registry.accounts.retain(|a| valid_id(&a.id));
    registry
}

pub fn is_registered(id: &str) -> bool {
    registered().iter().any(|a| a.id == id)
}

/// The folder account `id` signs in under. Only for a registered id.
pub fn account_dir(id: &str) -> PathBuf {
    accounts_dir().join(id)
}

/// Whether `dir` is an added account's folder rather than the main login's: lpm
/// itself started from a terminal of an account would otherwise take it for the
/// main one.
pub fn is_account_dir(dir: &Path) -> bool {
    dir.parent()
        .and_then(Path::file_name)
        .is_some_and(|parent| parent == DIR)
}

/// Whether this process inherited an account's `CODEX_HOME`.
pub fn inherited() -> bool {
    std::env::var_os(CODEX_HOME_ENV).is_some_and(|dir| is_account_dir(Path::new(&dir)))
}

/// The main login's folder and each account's, main first.
pub fn homes() -> Vec<CodexHome> {
    homes_of(registered())
}

fn homes_of(accounts: Vec<CodexAccount>) -> Vec<CodexHome> {
    let main = crate::agentdirs::codex_home().map(|dir| CodexHome {
        id: MAIN_LOGIN.into(),
        dir: dir.to_path_buf(),
    });
    main.into_iter()
        .chain(accounts.into_iter().map(|a| CodexHome {
            dir: account_dir(&a.id),
            id: a.id,
        }))
        .collect()
}

/// The folder that holds conversation `session_id`; None while none does, and
/// when there is only the main login, without looking.
pub fn home_holding(session_id: &str) -> Option<CodexHome> {
    let accounts = registered();
    if accounts.is_empty() {
        return None;
    }
    holder(&homes_of(accounts), session_id)
}

/// The same folder, or the main one while none holds the conversation.
pub fn home_of_session(session_id: &str) -> PathBuf {
    home_holding(session_id)
        .map(|home| home.dir)
        .or_else(|| crate::agentdirs::codex_home().map(Path::to_path_buf))
        .unwrap_or_default()
}

enum Looked {
    Found(PathBuf),
    Nowhere(Instant),
}

/// The folder among `homes` that holds `session_id`. A conversation stays in
/// the folder it began in, so one found is remembered. Codex writes one only
/// once it has a prompt, and an open tab asks about its own every few seconds,
/// so after a look through everything only the newest are looked at again.
fn holder(homes: &[CodexHome], session_id: &str) -> Option<CodexHome> {
    static LOOKED: Mutex<BTreeMap<String, Looked>> = Mutex::new(BTreeMap::new());
    const KEEP: usize = 512;
    const LOOK_AGAIN: Duration = Duration::from_secs(300);
    if !crate::socketsrv::valid_session_id(session_id) {
        return None;
    }
    let mut looked_at = None;
    match LOOKED.lock().unwrap().get(session_id) {
        Some(Looked::Found(dir)) => {
            if let Some(home) = homes.iter().find(|h| h.dir == *dir) {
                return Some(home.clone());
            }
        }
        Some(Looked::Nowhere(at)) if at.elapsed() < LOOK_AGAIN => looked_at = Some(*at),
        _ => {}
    }
    let holds = match looked_at {
        Some(_) => crate::agent_last_answer_codex::codex_holds_lately,
        None => crate::agent_last_answer_codex::codex_holds,
    };
    let home = homes.iter().find(|h| holds(&h.dir, session_id)).cloned();
    let mut looked = LOOKED.lock().unwrap();
    if looked.len() >= KEEP {
        looked.clear();
    }
    let answer = match &home {
        Some(home) => Looked::Found(home.dir.clone()),
        None => Looked::Nowhere(looked_at.unwrap_or_else(Instant::now)),
    };
    looked.insert(session_id.to_string(), answer);
    home
}

/// Links the main folder's settings into account `id`'s, and makes the folder
/// its conversations go to so it can be watched before the first one. Repeated
/// on every start, so a file added to the main folder since reaches it too.
pub fn ensure_dir(id: &str) -> Result<PathBuf, String> {
    let dir = account_dir(id);
    let main = crate::agentdirs::codex_home().ok_or("no home folder")?;
    ensure_dir_at(main, &dir)?;
    Ok(dir)
}

fn ensure_dir_at(main: &Path, dir: &Path) -> Result<(), String> {
    for own in ["sessions", ".tmp", PLUGIN_CACHE] {
        std::fs::create_dir_all(dir.join(own)).map_err(|e| e.to_string())?;
    }
    let _ = crate::fsperm::set_mode(dir, 0o700);
    let ledger = dir.join(".lpm-copies");
    let link = |name: &str| {
        let _ = crate::fslink::mirror(&main.join(name), &dir.join(name), &ledger);
    };
    SHARED.into_iter().for_each(link);
    for name in names_in(main) {
        if name.ends_with(PROFILE_SUFFIX) {
            link(&name);
        }
    }
    for name in names_in(&main.join(PLUGIN_CACHE)) {
        if !ACCOUNT_MARKETPLACES.contains(&name.as_str()) {
            link(&format!("{PLUGIN_CACHE}/{name}"));
        }
    }
    Ok(())
}

fn names_in(dir: &Path) -> impl Iterator<Item = String> {
    std::fs::read_dir(dir)
        .into_iter()
        .flatten()
        .flatten()
        .filter_map(|entry| entry.file_name().into_string().ok())
}

/// The main login keeps its name unless `main_label` gives another.
fn save(accounts: Vec<CodexAccount>, main_label: Option<String>) -> Result<(), String> {
    let registry = Registry {
        accounts,
        main_label: main_label.map_or_else(self::main_label, |label| kept_main_label(&label)),
    };
    let data = serde_json::to_vec_pretty(&registry).map_err(|e| e.to_string())?;
    std::fs::create_dir_all(config::lpm_dir()).map_err(|e| e.to_string())?;
    crate::fsatomic::write(
        &registry_path(),
        &data,
        crate::fsatomic::Mode::Preserve(0o644),
    )
    .map_err(|e| e.to_string())
}

/// Adds the accounts of an exported list at `path` to this computer's, by id
/// and with the incoming name, so imported projects set to one find it here. It
/// arrives signed out: an export never holds a login.
pub fn import(path: &Path) -> Result<(), String> {
    let incoming = registered_at(path);
    if incoming.is_empty() {
        return Ok(());
    }
    save_codex_accounts(merged(registered(), incoming), None)
}

fn merged(mut ours: Vec<CodexAccount>, incoming: Vec<CodexAccount>) -> Vec<CodexAccount> {
    for account in incoming {
        match ours.iter_mut().find(|a| a.id == account.id) {
            Some(known) => known.label = account.label,
            None => ours.push(account),
        }
    }
    ours
}

fn checked(accounts: Vec<CodexAccount>) -> Result<Vec<CodexAccount>, String> {
    let mut out: Vec<CodexAccount> = Vec::new();
    for account in accounts {
        if !valid_id(&account.id) {
            return Err(format!("invalid account id {:?}", account.id));
        }
        let label = account.label.trim().to_string();
        if label.is_empty() {
            return Err("An account needs a name.".into());
        }
        if !out.iter().any(|a| a.id == account.id) {
            out.push(CodexAccount {
                id: account.id,
                label,
            });
        }
    }
    Ok(out)
}

/// Replaces the list, making the folder of each account on it. `main_label`
/// names the main login, "" taking its name away.
#[tauri::command(async)]
pub fn save_codex_accounts(
    accounts: Vec<CodexAccount>,
    main_label: Option<String>,
) -> Result<(), String> {
    let accounts = checked(accounts)?;
    let added = accounts.iter().any(|a| !is_registered(&a.id));
    save(accounts.clone(), main_label)?;
    if added {
        // The settings are shared by linking to them, so they have to be there:
        // Codex may never have run on this computer.
        if let Some(main) = crate::agentdirs::codex_home() {
            std::fs::create_dir_all(main).map_err(|e| e.to_string())?;
        }
        for account in &accounts {
            std::fs::create_dir_all(account_dir(&account.id)).map_err(|e| e.to_string())?;
        }
        crate::hooks::install_codex_hooks();
    }
    for account in &accounts {
        ensure_dir(&account.id)?;
    }
    crate::agent_limits_codex::watch_all();
    Ok(())
}

/// Signs account `id` out and deletes its folder, its conversations with it.
/// The folder goes before the list changes: one that can't be deleted leaves
/// the account there to try again.
#[tauri::command(async)]
pub fn remove_codex_account(id: String) -> Result<(), String> {
    if !valid_id(&id) {
        return Err(format!("invalid account id {id:?}"));
    }
    let dir = account_dir(&id);
    if dir.is_dir() {
        codex_login::sign_out(&dir);
        crate::hooks::forget_codex_account(&dir);
        config::remove_dir_all_retry(&dir)?;
    }
    let left: Vec<CodexAccount> = registered().into_iter().filter(|a| a.id != id).collect();
    save(left, None)?;
    crate::agent_limits_codex::watch_all();
    Ok(())
}

/// Everything Settings and the project menus show about the Codex accounts of
/// this computer, in one answer: `{ accounts, statuses, usage, profileHome }`.
/// `statuses` are the `logins`, `usage` names the projects set to each account,
/// and `profileHome` says the shell profile sets `CODEX_HOME`, which every
/// terminal follows whatever account lpm picks.
#[tauri::command(async)]
pub fn codex_accounts() -> Value {
    let registry = known_at(&registry_path());
    json!({
        "statuses": logins_of(&registry),
        "usage": crate::codex_choice::projects_by_account(&registry.accounts),
        "accounts": registry.accounts,
        "mainLabel": registry.main_label,
        "profileHome": crate::agentdirs::profile_codex_home().is_some(),
    })
}

/// Every login on this computer, the main one first, which has a `label` only
/// once it was named: `[{ id, label?, signedIn, email, plan, sameAs? }]`.
pub fn logins() -> Vec<Value> {
    logins_of(&known_at(&registry_path()))
}

fn logins_of(registry: &Registry) -> Vec<Value> {
    let homes = homes_of(registry.accounts.clone());
    // One in the keychain takes a run of Codex to read, so none waits for another.
    let logins: Vec<Login> = std::thread::scope(|scope| {
        let reads: Vec<_> = homes
            .iter()
            .map(|home| scope.spawn(|| codex_login::login_at(&home.dir)))
            .collect();
        reads
            .into_iter()
            .map(|read| read.join().unwrap_or_default())
            .collect()
    });
    statuses(
        &registry.accounts,
        &registry.main_label,
        homes.into_iter().map(|home| home.id).zip(logins).collect(),
    )
}

fn statuses(
    accounts: &[CodexAccount],
    main_label: &str,
    logins: BTreeMap<String, Login>,
) -> Vec<Value> {
    let order: Vec<String> = std::iter::once(MAIN_LOGIN.to_string())
        .chain(accounts.iter().map(|a| a.id.clone()))
        .collect();
    let same =
        crate::agent_limits_login::same_login_as(&order, |id| logins.get(id)?.identity.clone());
    order
        .iter()
        .filter_map(|id| {
            let login = logins.get(id)?;
            let mut v = json!({
                "id": id,
                "signedIn": login.signed_in,
                "email": login.email,
                "plan": login.plan,
            });
            if let Some(account) = accounts.iter().find(|a| a.id == *id) {
                v["label"] = json!(account.label);
            } else if id == MAIN_LOGIN && !main_label.is_empty() {
                v["label"] = json!(main_label);
            }
            if let Some(earlier) = same.get(id) {
                v["sameAs"] = json!(earlier);
            }
            Some(v)
        })
        .collect()
}

#[cfg(test)]
#[path = "codex_accounts_tests.rs"]
mod tests;
