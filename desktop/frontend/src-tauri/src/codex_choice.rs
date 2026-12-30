//! Which Codex account a project's sessions run on: the one its `codexAccount`
//! names (`''` is the main login), else its parent's for a copy, else the main
//! login. A conversation being carried on goes back to the account it began on,
//! whatever the project is set to now.
use crate::codex_accounts::{self, CodexAccount, MAIN_LOGIN};
use crate::config;
use crate::rt::AppHandle;
use serde_norway::Value as Yaml;
use std::collections::BTreeMap;
use std::process::Command;
use tauri::Emitter;

const KEY: &str = "codexAccount";

/// What a process that may run Codex is started with.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct CodexSpawn {
    /// The `CODEX_HOME` to set; None leaves it to the main login's folder.
    pub home: Option<String>,
    /// The account it runs as, `default` for the main login; None on an SSH
    /// project, whose host has a login of its own.
    pub account: Option<String>,
}

impl CodexSpawn {
    fn main() -> Self {
        CodexSpawn {
            home: None,
            account: Some(MAIN_LOGIN.into()),
        }
    }

    fn on(id: &str) -> Option<Self> {
        let dir = codex_accounts::ensure_dir(id).ok()?;
        Some(CodexSpawn {
            home: Some(dir.to_string_lossy().into_owned()),
            account: Some(id.to_string()),
        })
    }

    pub fn apply(&self, cmd: &mut Command) {
        if let Some(home) = &self.home {
            cmd.env(codex_accounts::CODEX_HOME_ENV, home);
        }
    }
}

/// The account among `accounts` that `project`'s new sessions run as; None for an
/// SSH project.
fn account_of(project: &str, accounts: &[CodexAccount]) -> Option<String> {
    if config::is_global_project(project) {
        return Some(MAIN_LOGIN.into());
    }
    let Some(keys) = config::codex_keys(project) else {
        return Some(MAIN_LOGIN.into());
    };
    if keys.remote {
        return None;
    }
    let chosen = keys.account.or_else(|| {
        (!keys.parent.is_empty())
            .then(|| config::codex_keys(&keys.parent)?.account)
            .flatten()
    });
    Some(
        chosen
            .filter(|id| accounts.iter().any(|a| a.id == *id))
            .unwrap_or_else(|| MAIN_LOGIN.into()),
    )
}

/// What a session of `project` is started with. `session` is the conversation it
/// carries on, when it carries one on.
pub fn spawn_for(project: &str, session: Option<&str>) -> CodexSpawn {
    let Some(account) = account_of(project, &codex_accounts::registered()) else {
        return CodexSpawn::default();
    };
    let account = session
        .and_then(codex_accounts::home_holding)
        .map_or(account, |home| home.id);
    if account == MAIN_LOGIN {
        return CodexSpawn::main();
    }
    CodexSpawn::on(&account).unwrap_or_else(CodexSpawn::main)
}

/// What a session is started with on the account picked for it alone: the main
/// login or one of this machine's accounts.
pub fn chosen_spawn(project: &str, id: &str) -> Result<CodexSpawn, String> {
    if account_of(project, &codex_accounts::registered()).is_none() {
        return Err("this project's sessions run under the remote host's login".into());
    }
    if id == MAIN_LOGIN {
        return Ok(CodexSpawn::main());
    }
    codex_accounts::is_registered(id)
        .then(|| CodexSpawn::on(id))
        .flatten()
        .ok_or_else(|| format!("unknown Codex account: {id}"))
}

/// The account `project`'s new sessions run as, as usage is filed.
#[tauri::command(async)]
pub fn codex_limits_account(project: String) -> String {
    account_of(&project, &codex_accounts::registered()).unwrap_or_else(|| MAIN_LOGIN.into())
}

/// The projects whose sessions run on each of the added `accounts`, by the name
/// each project shows.
pub fn projects_by_account(accounts: &[CodexAccount]) -> BTreeMap<String, Vec<String>> {
    let mut out: BTreeMap<String, Vec<String>> = BTreeMap::new();
    if accounts.is_empty() {
        return out;
    }
    for file in config::project_names() {
        if let Some(id) = account_of(&file, accounts).filter(|id| id != MAIN_LOGIN) {
            out.entry(id)
                .or_default()
                .push(config::project_display_name(&file));
        }
    }
    out
}

/// Writes `account` into a project's YAML; false when nothing changed. None
/// takes the key out, and so does the main login on a project with no parent to
/// say otherwise.
fn write_choice(doc: &mut Yaml, account: Option<&str>, has_parent: bool) -> Result<bool, String> {
    let map = doc.as_mapping_mut().ok_or("The config file isn't valid.")?;
    let next = account
        .filter(|id| has_parent || !id.is_empty())
        .map(Yaml::from);
    if map.get(KEY) == next.as_ref() {
        return Ok(false);
    }
    match next {
        Some(id) => map.insert(KEY.into(), id),
        None => map.shift_remove(KEY),
    };
    Ok(true)
}

/// Sets the Codex account a project's new sessions use: an added account's id,
/// `""` for the main login, or None to follow the project's parent.
#[tauri::command(async)]
pub fn set_codex_account(
    app: AppHandle,
    name: String,
    account: Option<String>,
) -> Result<(), String> {
    if let Some(id) = account.as_deref().filter(|id| !id.is_empty()) {
        if !codex_accounts::is_registered(id) {
            return Err("This computer doesn't have that Codex account.".into());
        }
    }
    let has_parent = config::peek_parent(&name).is_some();
    let wrote = config::edit_project_yaml(&name, |doc| {
        write_choice(doc, account.as_deref(), has_parent)
    })?;
    if wrote {
        let _ = app.emit("projects-changed", ());
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn written(yaml: &str, account: Option<&str>, has_parent: bool) -> (bool, Option<String>) {
        let mut doc: Yaml = serde_norway::from_str(yaml).unwrap();
        let changed = write_choice(&mut doc, account, has_parent).unwrap();
        assert_eq!(doc.get("root").and_then(Yaml::as_str), Some("/tmp/api"));
        let key = doc.get(KEY).map(|v| v.as_str().unwrap().to_string());
        (changed, key)
    }

    #[test]
    fn an_account_is_written_and_taken_out_again() {
        let plain = "root: /tmp/api\n";
        let set = "root: /tmp/api\ncodexAccount: work\n";
        assert_eq!(
            written(plain, Some("work"), false),
            (true, Some("work".into()))
        );
        assert_eq!(
            written(set, Some("work"), false),
            (false, Some("work".into()))
        );
        assert_eq!(written(set, None, false), (true, None));
        assert_eq!(written(plain, None, false), (false, None));
    }

    #[test]
    fn the_main_login_is_only_spelled_out_on_a_copy() {
        let set = "root: /tmp/api\ncodexAccount: work\n";
        assert_eq!(written(set, Some(""), false), (true, None));
        assert_eq!(written(set, Some(""), true), (true, Some(String::new())));
    }

    #[test]
    fn a_config_that_is_no_mapping_is_refused() {
        let mut doc: Yaml = serde_norway::from_str("[a]").unwrap();
        assert!(write_choice(&mut doc, Some("work"), false).is_err());
    }
}
