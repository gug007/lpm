// The mail accounts automations can listen to (mail_watch.rs): ~/.lpm/mail.json
// names them, and each one's app password is with the other secrets
// (secrets.rs), never in a file and never sent back to a renderer. The file
// stays on this computer: a password it needs is in this computer's Keychain.
use crate::fsatomic::{self, Mode};
use crate::jobs::mail_users::MailUsers;
use crate::mail_stopped::{Told, Why};
use crate::mail_watch::{self, Trouble};
use crate::{config, mail_imap, secrets};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::path::PathBuf;
use std::sync::Mutex;

const FILE: &str = "mail.json";

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub(crate) struct Account {
    pub(crate) id: String,
    pub(crate) name: String,
    pub(crate) address: String,
    /// When its app password was last saved, so a listener signed in with an
    /// older one starts over.
    #[serde(rename = "savedAt", default)]
    pub(crate) saved_at: u64,
    /// What the person was told since it stopped listening.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    told: Option<Told>,
}

#[derive(Serialize, Deserialize, Default)]
struct Accounts {
    #[serde(default)]
    accounts: Vec<Account>,
}

fn path() -> PathBuf {
    config::lpm_dir().join(FILE)
}

/// Keeps two changes from each reading the list before the other saved it.
static EDITING: Mutex<()> = Mutex::new(());

pub(crate) fn load() -> Vec<Account> {
    std::fs::read_to_string(path())
        .ok()
        .and_then(|text| serde_json::from_str::<Accounts>(&text).ok())
        .map(|file| file.accounts)
        .unwrap_or_default()
}

fn save(accounts: Vec<Account>) -> Result<(), String> {
    let text = serde_json::to_string_pretty(&Accounts { accounts }).map_err(|e| e.to_string())?;
    let path = path();
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    fsatomic::write(&path, text.as_bytes(), Mode::Exact(0o600)).map_err(|e| e.to_string())
}

pub(crate) fn told(id: &str) -> Option<Told> {
    load().into_iter().find(|a| a.id == id)?.told
}

/// Writes only what changed: this is asked on every connection.
pub(crate) fn set_told(id: &str, told: Option<Told>) {
    let _editing = EDITING.lock().unwrap_or_else(|e| e.into_inner());
    let mut accounts = load();
    match accounts.iter_mut().find(|a| a.id == id && a.told != told) {
        Some(account) => account.told = told,
        None => return,
    }
    let _ = save(accounts);
}

fn secret(id: &str) -> String {
    format!("mail-app-password-{id}")
}

impl Account {
    pub(crate) fn password(&self) -> Result<String, Trouble> {
        match secrets::get(&secret(&self.id)) {
            Ok(Some(password)) => Ok(password),
            Ok(None) => Err(Trouble {
                text: "The app password is gone. Make a new one and sign in again.".into(),
                why: Why::Gone,
            }),
            Err(text) => Err(Trouble {
                text,
                why: Why::Locked,
            }),
        }
    }

    /// Where a message of this account opens in Gmail on the web.
    pub(crate) fn link(&self, message_id: &str) -> String {
        format!(
            "https://mail.google.com/mail/u/{}/#search/rfc822msgid%3A{}",
            urlencoding::encode(&self.address),
            urlencoding::encode(message_id)
        )
    }
}

/// "qhtz wmvr kpej sxdl" as Google shows it, or pasted without the spaces.
fn app_password(text: &str) -> String {
    text.chars().filter(|c| !c.is_whitespace()).collect()
}

fn address_of(text: &str) -> Option<String> {
    let address = text.trim().to_lowercase();
    let (user, domain) = address.split_once('@')?;
    let fine = !user.is_empty()
        && domain.contains('.')
        && !address.contains(char::is_whitespace)
        && address.is_ascii();
    fine.then_some(address)
}

fn name_taken(accounts: &[Account], name: &str, address: &str) -> bool {
    accounts.iter().any(|a| {
        a.address != address
            && (a.name.eq_ignore_ascii_case(name) || a.address.eq_ignore_ascii_case(name))
    })
}

fn sign_in_problem(e: mail_imap::Error) -> String {
    match e {
        mail_imap::Error::WrongPassword => "Gmail didn't accept that. Use an app password, the 16 letters Google shows once, not your Google password.".into(),
        other => other.text(),
    }
}

fn now_secs() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn listed(account: &Account) -> Value {
    let (state, trouble) = mail_watch::state(&account.id);
    json!({
        "id": account.id,
        "name": account.name,
        "address": account.address,
        "state": state,
        "problem": trouble.as_ref().map(|t| &t.text),
        "signInAgain": trouble.is_some_and(|t| t.why.new_password_fixes()),
    })
}

#[tauri::command(async)]
pub fn mail_accounts() -> Vec<Value> {
    load().iter().map(listed).collect()
}

/// The automations that start from each account's mail, by its id, and how many
/// couldn't be read to tell.
#[tauri::command(async)]
pub fn mail_account_uses() -> Value {
    let users = MailUsers::load();
    let accounts: serde_json::Map<String, Value> = load()
        .into_iter()
        .map(|a| {
            let uses = json!(users.of_account(&a.name, &a.address));
            (a.id, uses)
        })
        .collect();
    json!({ "accounts": accounts, "unreadable": users.unreadable })
}

/// Signs in once with the app password before keeping it. The same address
/// again takes a new password and name.
#[tauri::command(async)]
pub fn mail_account_add(name: String, address: String, password: String) -> Result<Value, String> {
    let address = address_of(&address).ok_or("Type the Gmail address the app password is for.")?;
    let password = app_password(&password);
    if password.is_empty() {
        return Err("Paste the app password Google showed you.".into());
    }
    let name = match name.trim() {
        "" => address.clone(),
        named => named.to_string(),
    };
    if name_taken(&load(), &name, &address) {
        return Err(format!("Another account is already called {name}."));
    }
    let checked = {
        let (address, password) = (address.clone(), password.clone());
        std::thread::spawn(move || mail_imap::check(&address, &password))
            .join()
            .map_err(|_| "Checking the account stopped unexpectedly.".to_string())?
    };
    checked.map_err(sign_in_problem)?;
    let _editing = EDITING.lock().unwrap_or_else(|e| e.into_inner());
    let mut accounts = load();
    if name_taken(&accounts, &name, &address) {
        return Err(format!("Another account is already called {name}."));
    }
    let id = accounts
        .iter()
        .find(|a| a.address == address)
        .map(|a| a.id.clone())
        .unwrap_or_else(|| uuid::Uuid::new_v4().simple().to_string()[..12].to_string());
    secrets::set(&secret(&id), &password)?;
    let account = Account {
        id,
        name,
        address,
        saved_at: now_secs(),
        told: None,
    };
    match accounts.iter_mut().find(|a| a.id == account.id) {
        Some(kept) => *kept = account.clone(),
        None => accounts.push(account.clone()),
    }
    save(accounts)?;
    mail_watch::signed_in_again(&account.id);
    Ok(listed(&account))
}

#[tauri::command(async)]
pub fn mail_account_remove(id: String) -> Result<(), String> {
    let _editing = EDITING.lock().unwrap_or_else(|e| e.into_inner());
    let mut accounts = load();
    accounts.retain(|a| a.id != id);
    save(accounts)?;
    secrets::delete(&secret(&id))?;
    mail_watch::nudge();
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn account(name: &str, address: &str) -> Account {
        Account {
            id: "a".into(),
            name: name.into(),
            address: address.into(),
            saved_at: 0,
            told: None,
        }
    }

    #[test]
    fn an_app_password_is_taken_as_google_shows_it_or_without_spaces() {
        assert_eq!(app_password(" qhtz wmvr kpej sxdl\n"), "qhtzwmvrkpejsxdl");
    }

    #[test]
    fn an_address_is_kept_in_lower_case_and_needs_a_domain() {
        assert_eq!(
            address_of(" Me@Gmail.com ").as_deref(),
            Some("me@gmail.com")
        );
        assert_eq!(address_of("me"), None);
        assert_eq!(address_of("me@localhost"), None);
        assert_eq!(address_of("m e@gmail.com"), None);
    }

    #[test]
    fn a_name_is_taken_by_another_account_but_not_by_the_same_one() {
        let accounts = vec![account("Personal", "me@gmail.com")];
        assert!(name_taken(&accounts, "personal", "work@gmail.com"));
        assert!(name_taken(&accounts, "ME@gmail.com", "work@gmail.com"));
        assert!(!name_taken(&accounts, "Personal", "me@gmail.com"));
    }

    #[test]
    fn a_link_opens_the_message_in_its_own_account() {
        assert_eq!(
            account("Personal", "me@gmail.com").link("abc@mail.example"),
            "https://mail.google.com/mail/u/me%40gmail.com/#search/rfc822msgid%3Aabc%40mail.example"
        );
    }
}
