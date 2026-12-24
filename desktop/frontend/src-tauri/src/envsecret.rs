// The secrets a config's `env` points at (envref.rs), read from 1Password or
// this computer's keychain when something starts. A value read is kept in memory
// while lpm runs, so bringing a crashed service back never asks for a fingerprint
// at 3 am; a start by hand reads it again.
use crate::config::{ServiceFull, SpawnInfo};
use crate::envhand::{self, Place};
use crate::envref::{self, EnvRef};
use crate::onepassword::{self, Miss};
use serde::Serialize;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};

pub(crate) type Env = BTreeMap<String, String>;

#[derive(Clone, Copy, PartialEq)]
pub(crate) enum Read {
    /// As it is now. One read moments ago counts, so services starting together
    /// ask once.
    Now,
    /// As it was last read, asking only for one that never was.
    Kept,
}

const JUST_READ: Duration = Duration::from_secs(60);

struct Kept {
    value: String,
    at: Instant,
}

fn kept() -> MutexGuard<'static, HashMap<EnvRef, Kept>> {
    static KEPT: OnceLock<Mutex<HashMap<EnvRef, Kept>>> = OnceLock::new();
    KEPT.get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

/// One reader at a time, so two starts at once show one sign-in between them.
fn reading() -> MutexGuard<'static, ()> {
    static READING: Mutex<()> = Mutex::new(());
    READING.lock().unwrap_or_else(|e| e.into_inner())
}

type Source = fn(&EnvRef) -> Result<String, Miss>;

fn from_its_store(secret: &EnvRef) -> Result<String, Miss> {
    match secret {
        EnvRef::OnePassword(reference) => onepassword::read(reference),
        EnvRef::Keychain(name) => crate::secrets::get(&envref::keychain_account(name))
            .map_err(Miss::Failed)?
            .ok_or(Miss::NotFound),
    }
}

fn known(secret: &EnvRef, how: Read) -> Option<String> {
    kept()
        .get(secret)
        .filter(|known| how == Read::Kept || known.at.elapsed() < JUST_READ)
        .map(|known| known.value.clone())
}

fn value_of(secret: &EnvRef, how: Read, source: Source) -> Result<String, Miss> {
    if let Some(value) = known(secret, how) {
        return Ok(value);
    }
    let value = source(secret)?;
    kept().insert(
        secret.clone(),
        Kept {
            value: value.clone(),
            at: Instant::now(),
        },
    );
    Ok(value)
}

/// `env` in two: what's written in the config, and what its references hold.
/// `owner` is what they're for, as an error is to name it.
fn split(owner: &str, env: &Env, how: Read, source: Source) -> Result<(Env, Env), String> {
    let mut plain = Env::new();
    let mut secret = Env::new();
    let _one = env
        .values()
        .any(|value| envref::parse(value).is_some())
        .then(reading);
    for (key, value) in env {
        match envref::parse(value) {
            None => {
                plain.insert(key.clone(), value.clone());
            }
            Some(found) => {
                let read = if found.unfinished() {
                    Err(Miss::Failed(unfinished(&found).into()))
                } else {
                    value_of(&found, how, source)
                };
                let value =
                    read.map_err(|miss| format!("{owner} needs {key}. {}", why(&found, &miss)))?;
                secret.insert(key.clone(), value);
            }
        }
    }
    Ok((plain, secret))
}

fn unfinished(secret: &EnvRef) -> &'static str {
    match secret {
        EnvRef::OnePassword(_) => "Its 1Password reference isn't complete.",
        EnvRef::Keychain(_) => "Its keychain:// reference isn't complete.",
    }
}

fn keychain_name() -> &'static str {
    if cfg!(target_os = "macos") {
        "The keychain on this Mac"
    } else if cfg!(windows) {
        "Credential Manager on this PC"
    } else {
        "lpm on this computer"
    }
}

/// What stopped a secret from being read, for the person starting the service.
fn why(secret: &EnvRef, miss: &Miss) -> String {
    match (secret, miss) {
        (EnvRef::OnePassword(_), Miss::NotFound) => {
            format!("1Password has no “{}”.", secret.place())
        }
        (EnvRef::Keychain(_), Miss::NotFound) => {
            format!("{} has no “{}”.", keychain_name(), secret.place())
        }
        (_, Miss::NoTool) => {
            "Install 1Password's command line tool, then turn on “Integrate with 1Password CLI” in 1Password › Settings › Developer.".into()
        }
        (_, Miss::SignedOut) => "Unlock 1Password and try again.".into(),
        (_, Miss::Failed(said)) => said.clone(),
    }
}

/// A terminal's `env` in two, as `split`, with the start of the line that hands
/// a shell away from this computer the second one.
pub(crate) struct ForTerminal {
    pub plain: Env,
    pub secret: Env,
    pub start: String,
}

pub(crate) fn for_terminal(env: &Env, place: Place) -> Result<ForTerminal, String> {
    let _ = read_ahead([env], Read::Now, from_its_store);
    let (plain, secret) = split("This terminal", env, Read::Now, from_its_store)?;
    let start = if secret.is_empty() || matches!(place, Place::Here) {
        String::new()
    } else {
        format!("{} && ", envhand::line(place, &secret)?)
    };
    Ok(ForTerminal {
        plain,
        secret,
        start,
    })
}

/// `env` for a tab lpm brings back: one whose secret can't be read opens
/// without it instead of not opening.
pub(crate) fn readable(env: Env) -> Env {
    readable_from(env, from_its_store)
}

fn readable_from(env: Env, source: Source) -> Env {
    let shut = |miss: &Miss| matches!(miss, Miss::SignedOut | Miss::NoTool);
    // Asked once: each further ask would wait on the same sign-in.
    let mut locked = read_ahead([&env], Read::Kept, source).is_err_and(|miss| shut(&miss));
    env.into_iter()
        .filter(|(_, value)| {
            let Some(found) = envref::parse(value) else {
                return true;
            };
            let in_1password = matches!(found, EnvRef::OnePassword(_));
            if found.unfinished() {
                return false;
            }
            if locked && in_1password {
                return known(&found, Read::Kept).is_some();
            }
            let _one = reading();
            let read = value_of(&found, Read::Kept, source);
            locked |= in_1password && read.as_ref().is_err_and(shut);
            read.is_ok()
        })
        .collect()
}

/// `env` and `cmd` as a shell line is to carry them: the references gone from
/// `env`, and `cmd` starting by reading their values (envhand.rs).
pub(crate) fn for_shell(
    owner: &str,
    env: &Env,
    cmd: &str,
    place: Place,
    how: Read,
) -> Result<(Env, String), String> {
    let _ = read_ahead([env], how, from_its_store);
    let (plain, secret) = split(owner, env, how, from_its_store)?;
    if secret.is_empty() {
        return Ok((plain, cmd.to_string()));
    }
    let start = envhand::line(place, &secret)?;
    let cmd = cmd.trim();
    let cmd = if cmd.is_empty() {
        start
    } else {
        format!("{start} && {cmd}")
    };
    Ok((plain, cmd))
}

/// A service's `env` and `cmd` as its pane's line is to carry them.
pub(crate) fn service_line(
    info: &SpawnInfo,
    name: &str,
    service: &ServiceFull,
    how: Read,
) -> Result<(Env, String), String> {
    let place = Place::of(&info.root, info.is_remote.then_some(&info.ssh));
    for_shell(name, &service.env, &service.cmd, place, how)
}

/// Reads what the named services need before anything of theirs starts or stops.
pub(crate) fn ready<'a>(
    services: impl IntoIterator<Item = (&'a str, &'a Env)>,
    how: Read,
) -> Result<(), String> {
    let services: Vec<(&str, &Env)> = services.into_iter().collect();
    let _ = read_ahead(services.iter().map(|(_, env)| *env), how, from_its_store);
    for (name, env) in services {
        split(name, env, how, from_its_store)?;
    }
    Ok(())
}

/// 1Password takes about a second for each, so the rest are read side by side
/// once the first has got past its sign-in. An error is the first one's: what
/// fails here is told by `split`.
fn read_ahead<'a>(
    envs: impl IntoIterator<Item = &'a Env>,
    how: Read,
    source: Source,
) -> Result<(), Miss> {
    let wanted: HashSet<EnvRef> = envs
        .into_iter()
        .flat_map(|env| env.values())
        .filter_map(|value| envref::parse(value))
        .filter(|found| matches!(found, EnvRef::OnePassword(_)) && !found.unfinished())
        .filter(|found| known(found, how).is_none())
        .collect();
    if wanted.len() < 2 {
        return Ok(());
    }
    let _one = reading();
    let mut wanted = wanted.into_iter();
    let first = wanted.next().expect("two or more");
    value_of(&first, how, source)?;
    std::thread::scope(|scope| {
        for secret in wanted {
            scope.spawn(move || {
                let _ = value_of(&secret, how, source);
            });
        }
    });
    Ok(())
}

/// `env` without its references, for what runs by itself every few seconds and
/// must never ask anyone to unlock anything.
pub(crate) fn without(env: &Env) -> Env {
    env.iter()
        .filter(|(_, value)| envref::parse(value).is_none())
        .map(|(key, value)| (key.clone(), value.clone()))
        .collect()
}

#[derive(Clone, Debug, PartialEq, Serialize)]
pub struct SecretState {
    /// "found", "missing", "locked", "noTool", "failed", or "unknown" for one in
    /// 1Password nobody asked about yet.
    pub state: &'static str,
    pub message: String,
}

impl SecretState {
    fn new(state: &'static str) -> Self {
        Self {
            state,
            message: String::new(),
        }
    }
}

fn state_of(secret: &EnvRef, ask: bool, source: Source) -> SecretState {
    if secret.unfinished() {
        return SecretState {
            state: "failed",
            message: unfinished(secret).into(),
        };
    }
    if !ask {
        return SecretState::new(match secret {
            EnvRef::Keychain(name) if crate::secrets::has(&envref::keychain_account(name)) => {
                "found"
            }
            EnvRef::Keychain(_) => "missing",
            EnvRef::OnePassword(_) if kept().contains_key(secret) => "found",
            EnvRef::OnePassword(_) => "unknown",
        });
    }
    let _one = reading();
    match value_of(secret, Read::Now, source) {
        Ok(_) => SecretState::new("found"),
        Err(miss) => SecretState {
            state: match miss {
                Miss::NotFound => "missing",
                Miss::SignedOut => "locked",
                Miss::NoTool => "noTool",
                Miss::Failed(_) => "failed",
            },
            message: why(secret, &miss),
        },
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SecretStores {
    /// Whose keychain it is: "macos", "windows" or "linux".
    keychain: &'static str,
    one_password: bool,
}

/// Where a project's computer can keep secrets.
#[tauri::command(async)]
pub fn env_secret_stores(project_name: String) -> SecretStores {
    let _ = project_name;
    SecretStores {
        keychain: std::env::consts::OS,
        one_password: onepassword::installed(),
    }
}

/// Whether what each value points at is there. With `ask` 1Password is asked,
/// which can show its sign-in; without, only what's known already is told.
#[tauri::command(async)]
pub fn env_secret_states(
    project_name: String,
    values: Vec<String>,
    ask: bool,
) -> HashMap<String, SecretState> {
    let _ = project_name;
    let distinct: HashSet<String> = values.into_iter().collect();
    distinct
        .into_iter()
        .filter_map(|value| {
            let secret = envref::parse(&value)?;
            Some((value, state_of(&secret, ask, from_its_store)))
        })
        .collect()
}

/// Keeps `secret` in this computer's keychain under the name `reference` gives.
#[tauri::command(async)]
pub fn save_env_secret(
    project_name: String,
    reference: String,
    secret: String,
) -> Result<(), String> {
    let _ = project_name;
    let named = envref::parse(&reference).filter(|found| !found.unfinished());
    let Some(EnvRef::Keychain(name)) = named else {
        return Err("Give the secret a name.".into());
    };
    if secret.trim().is_empty() {
        return Err("Type the value to keep.".into());
    }
    crate::secrets::set(&envref::keychain_account(&name), &secret)?;
    kept().remove(&EnvRef::Keychain(name));
    Ok(())
}

fn listed<T>(found: Result<T, Miss>) -> Result<T, String> {
    found.map_err(|miss| why(&EnvRef::OnePassword("op://".into()), &miss))
}

#[tauri::command(async)]
pub fn one_password_items(project_name: String) -> Result<Vec<onepassword::Item>, String> {
    let _ = project_name;
    listed(onepassword::items())
}

#[tauri::command(async)]
pub fn one_password_fields(
    project_name: String,
    item: String,
    vault: String,
) -> Result<Vec<onepassword::Field>, String> {
    let _ = project_name;
    listed(onepassword::fields(&item, &vault))
}

#[cfg(test)]
#[path = "envsecret_tests.rs"]
mod tests;
