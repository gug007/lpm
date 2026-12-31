// A login kept in 1Password: lpm keeps which item it is, sealed as a password is,
// and reads the password and one-time code from it as it signs an agent in, so
// one changed there is the one used.
use super::totp::Totp;
use super::{Code, Login, Secret};
use crate::onepassword::logins::{self as vault, LoginItem};
use crate::onepassword::Miss;
use serde::{Deserialize, Serialize};

const NO_TOOL: &str = "1Password's command line tool isn't on this computer.";

/// The 1Password item a login is read from.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Item {
    pub id: String,
    pub vault_id: String,
    /// Its name there, shown in place of a password.
    pub title: String,
}

/// Why a login didn't open.
#[derive(Debug, PartialEq)]
pub enum Unopened {
    /// Its 1Password item isn't to be had right now, in a whole sentence: the
    /// person can put that right and try again.
    Vault(String),
    Failed(String),
}

impl Unopened {
    pub fn why(self) -> String {
        match self {
            Unopened::Vault(why) | Unopened::Failed(why) => why,
        }
    }
}

impl From<String> for Unopened {
    fn from(why: String) -> Unopened {
        Unopened::Failed(why)
    }
}

/// What `item` holds now for `login`. A key pasted into lpm for it (`own_key`)
/// comes before the item's.
pub(super) fn open(login: &Login, item: &Item, own_key: Option<Totp>) -> Result<Secret, Unopened> {
    let opened = vault::open(&item.id, &item.vault_id).map_err(|miss| missed(&miss, item))?;
    let totp = match login.code {
        Code::Key if own_key.is_none() => Some(key_of(&opened.key, item)?),
        _ => own_key,
    };
    if opened.password.is_empty() {
        return Err(Unopened::Vault(format!(
            "“{}” in 1Password has no password.",
            item.title
        )));
    }
    Ok(Secret {
        password: opened.password.to_string(),
        totp,
        item: None,
    })
}

fn key_of(key: &str, item: &Item) -> Result<Totp, Unopened> {
    let none = format!("“{}” in 1Password has no one-time password.", item.title);
    if key.is_empty() {
        return Err(Unopened::Vault(none));
    }
    Totp::parse(key).map_err(|_| {
        Unopened::Vault(format!(
            "lpm can't make the one-time password of “{}” in 1Password.",
            item.title
        ))
    })
}

fn missed(miss: &Miss, item: &Item) -> Unopened {
    Unopened::Vault(match miss {
        Miss::NoTool => NO_TOOL.into(),
        Miss::SignedOut => "1Password is locked. Unlock it, then try again.".into(),
        Miss::NotFound => format!("“{}” isn't in 1Password any more.", item.title),
        Miss::Failed(why) => format!("1Password: {}.", why.trim_end_matches('.')),
    })
}

/// Why the picker has nothing to show.
fn told(miss: Miss) -> String {
    match miss {
        Miss::NoTool => NO_TOOL.into(),
        Miss::SignedOut => {
            "1Password is locked, or its command line tool isn't allowed to use it: see Settings \
             → Developer in 1Password."
                .into()
        }
        Miss::NotFound => "That isn't in 1Password any more.".into(),
        Miss::Failed(why) => why,
    }
}

/// The logins to pick from, on the computer that keeps `project`'s. 1Password
/// may ask to be unlocked first.
#[tauri::command(async)]
pub fn login_vault_items(project: String) -> Result<Vec<LoginItem>, String> {
    let _ = project;
    vault::list().map_err(told)
}

/// What a picked login has, without any of it but its username.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ItemHas {
    username: String,
    password: bool,
    /// lpm can make its one-time password.
    code: bool,
}

#[tauri::command(async)]
pub fn login_vault_item(project: String, item: String, vault: String) -> Result<ItemHas, String> {
    let _ = project;
    let opened = vault::open(&item, &vault).map_err(told)?;
    Ok(ItemHas {
        username: opened.username.clone(),
        password: !opened.password.is_empty(),
        code: !opened.key.is_empty() && Totp::parse(&opened.key).is_ok(),
    })
}

#[cfg(test)]
#[path = "vaulted_tests.rs"]
mod tests;
