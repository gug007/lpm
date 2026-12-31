// Saved logins: what lpm types into a site's sign-in form when a project's
// agent asks it to sign in (signin/). A project family's logins live in
// ~/.lpm/sites/<project>/ and only its agents can use them; a login shared with
// other projects lives in ~/.lpm/sites/.shared/, and a project's own login for a
// site comes first. The Sites key, in the OS keystore and never synced, locks
// them all. An agent never gets a password, a key or a code.
pub(crate) mod activity;
pub(crate) mod afar;
mod agreed;
mod another;
pub(crate) mod capture;
pub(crate) mod choices;
pub(crate) mod chrome_import;
pub(crate) mod commands;
pub(crate) mod fill;
pub(crate) mod health;
pub(crate) mod linked;
mod manage;
mod myself;
pub(crate) mod never;
pub(crate) mod sites;
mod store;
pub(crate) mod totp;
pub(crate) mod touchid;
pub(crate) mod vaulted;

pub(crate) use agreed::resume;

use crate::vault::KeyItem;
pub(crate) use manage::new_password;

use agreed::{agree_to_less, as_agreed};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::Mutex;
use store::Place;
use totp::Totp;
use zeroize::{Zeroize, Zeroizing};

pub const SITES_KEY: KeyItem = KeyItem {
    account: "sites",
    label: "lpm sites key",
    file: "sites-key",
    synced: false,
};

const NO_ADDRESS: &str = "Name the site by its address, such as console.acme.dev.";

const SHARED: &str = ".shared";
const EVERYONE: &str = "*";

/// When an agent needs the login.
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Rule {
    /// A card on the Mac and the phone: Allow or Deny.
    Ask,
    /// The same, confirmed with Touch ID on the Mac or Face ID on the phone.
    TouchId,
    /// lpm signs in with no card.
    Always,
    /// lpm keeps no password: the person signs in themselves.
    #[serde(rename = "self")]
    Myself,
}

impl Rule {
    /// The rule a person picked: "ask", "touchId", "always" or "self".
    pub fn chosen(word: &str) -> Result<Rule, String> {
        Ok(match word {
            "touchId" if touch_id_here() => Rule::TouchId,
            "touchId" => return Err("this computer can't confirm with Touch ID".into()),
            "always" => Rule::Always,
            "self" => Rule::Myself,
            _ => Rule::Ask,
        })
    }
}

/// What lpm does when the site asks for a code after the password.
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Code {
    None,
    /// lpm makes it from the saved authenticator key.
    Key,
    /// The person types it, on the Mac or the phone.
    Ask,
}

impl Code {
    /// The code a person picked: "none", "key" or "ask".
    pub fn chosen(word: &str) -> Code {
        match word {
            "key" => Code::Key,
            "ask" => Code::Ask,
            _ => Code::None,
        }
    }
}

/// A saved login, with no secret in it.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Login {
    pub id: String,
    /// The host whose sign-in form lpm fills, and no other.
    pub site: String,
    /// Other hosts agents ask for it by: the site an agent was on when it was
    /// sent to sign in at `site`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub asks: Vec<String>,
    pub username: String,
    pub rule: Rule,
    pub code: Code,
    /// A shared login: the project that saved it.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub owner: String,
    /// A shared login: the projects that may use it, "*" for all.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub with: Vec<String>,
    /// Unix seconds.
    pub saved: i64,
    /// The 1Password item it's read from, by name; empty when lpm keeps its
    /// password.
    #[serde(default, skip_serializing_if = "String::is_empty")]
    pub item: String,
}

impl Login {
    fn serves(&self, host: &str) -> bool {
        self.site == host || self.asks.iter().any(|h| h == host)
    }

    pub fn for_everyone(&self) -> bool {
        self.with.iter().any(|p| p == EVERYONE)
    }
}

/// A login's password and authenticator key, held only while lpm fills it.
#[derive(Serialize, Deserialize)]
pub struct Secret {
    /// Empty as saved for one kept in 1Password.
    pub password: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub totp: Option<Totp>,
    /// Where 1Password keeps it, in place of a password here.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub item: Option<vaulted::Item>,
}

impl Drop for Secret {
    fn drop(&mut self) {
        self.password.zeroize();
    }
}

pub struct Found {
    pub login: Login,
    pub shared: bool,
    /// The project family whose agents asked.
    pub owner: String,
}

impl Found {
    /// The asking project family's own login, kept for it alone or shared by
    /// it: only it changes when agents get the login.
    pub fn mine(&self) -> bool {
        !self.shared || self.login.owner == self.owner
    }

    fn place(&self) -> Place {
        if self.shared {
            shared()
        } else {
            own(&self.owner)
        }
    }
}

/// Which projects may use a login being saved.
pub enum Share {
    Only,
    With(Vec<String>),
    All,
}

impl Share {
    /// Who a person picked: "only", "pick" (with `projects`) or "all".
    pub fn chosen(word: &str, projects: Vec<String>) -> Result<Share, String> {
        Ok(match word {
            "all" => Share::All,
            "pick" if projects.is_empty() => return Err("pick the projects that can use it".into()),
            "pick" => Share::With(projects),
            _ => Share::Only,
        })
    }
}

pub struct NewLogin {
    pub site: String,
    pub asks: Vec<String>,
    pub username: String,
    pub password: Zeroizing<String>,
    /// Read from here instead of `password`, and its code when `totp` is None.
    pub item: Option<vaulted::Item>,
    pub totp: Option<Totp>,
    pub code: Code,
    pub rule: Rule,
    pub share: Share,
}

fn lock() -> std::sync::MutexGuard<'static, ()> {
    static LOCK: Mutex<()> = Mutex::new(());
    LOCK.lock().unwrap_or_else(|e| e.into_inner())
}

fn root() -> PathBuf {
    crate::config::lpm_dir().join("sites")
}

fn own(owner: &str) -> Place {
    Place {
        dir: root().join(owner),
    }
}

fn shared() -> Place {
    Place {
        dir: root().join(SHARED),
    }
}

/// The login a project's agents may use for `host`: the project family's own,
/// else one shared with it, the host's own login before one it's linked to.
pub fn find(project: &str, host: &str) -> Option<Found> {
    let Some(owner) = crate::session_memory_scope::valid_owner(project) else {
        return None;
    };
    let _held = lock();
    if let Some(login) = best(as_agreed(&own(&owner)), host, |_| true) {
        return Some(Found {
            login,
            shared: false,
            owner,
        });
    }
    best(as_agreed(&shared()), host, |l| shares_with(l, &owner)).map(|login| Found {
        login,
        shared: true,
        owner,
    })
}

fn best(logins: Vec<Login>, host: &str, ok: impl Fn(&Login) -> bool) -> Option<Login> {
    serving(logins, host, ok).next()
}

/// The logins that sign in to `host`, its own before the ones it's linked to.
fn serving(
    logins: Vec<Login>,
    host: &str,
    ok: impl Fn(&Login) -> bool,
) -> impl Iterator<Item = Login> {
    let (own, linked): (Vec<Login>, Vec<Login>) = logins
        .into_iter()
        .filter(|l| l.serves(host) && ok(l))
        .partition(|l| l.site == host);
    own.into_iter().chain(linked)
}

fn shares_with(login: &Login, owner: &str) -> bool {
    login.owner == owner
        || login
            .with
            .iter()
            .any(|p| p == owner || (p == EVERYONE && !afar::from_afar(owner)))
}

/// Opens the login's password and key, which the caller drops once it's filled,
/// only for what the person agreed to. One kept in 1Password is read there now.
pub fn secret(found: &Found) -> Result<Secret, vaulted::Unopened> {
    let mut kept = kept(found)?;
    match kept.item.take() {
        Some(item) => vaulted::open(&found.login, &item, kept.totp.take()),
        None => Ok(kept),
    }
}

/// The password and key as lpm keeps them.
fn kept(found: &Found) -> Result<Secret, String> {
    const CHANGED: &str = "its settings were changed outside lpm, so lpm didn't use it. Save it \
                           again in Browser & Sign-ins";
    let sites_key = sites_key()?;
    let _held = lock();
    let place = found.place();
    let kept = place
        .kept(&sites_key, &found.login.id)?
        .ok_or("lpm keeps no password for this login")?;
    let login = &found.login;
    let as_agreed = kept
        .agreed
        .is_some_and(|agreed| agreed.applied(&place.name(), login).as_ref() == Some(login));
    if as_agreed && (!found.shared || shares_with(login, &found.owner)) {
        Ok(kept.secret)
    } else {
        Err(CHANGED.into())
    }
}

fn sites_key() -> Result<Zeroizing<[u8; 32]>, String> {
    crate::vault::key_of(&SITES_KEY)
        .map(Zeroizing::new)
        .map_err(|e| e.to_string())
}

/// Save a login for a project's agents, replacing the one for the same site and
/// username wherever this project family kept it.
pub fn save(project: &str, new: NewLogin) -> Result<Login, String> {
    let Some(owner) = crate::session_memory_scope::valid_owner(project) else {
        return Err(format!("no project named {project:?}"));
    };
    let site = new.site.trim().to_ascii_lowercase();
    if site.is_empty() || site.contains(['/', ' ']) {
        return Err(NO_ADDRESS.into());
    }
    let keeps_secret = new.rule != Rule::Myself;
    if keeps_secret && new.password.is_empty() && new.item.is_none() {
        return Err("type the password lpm should sign in with".into());
    }
    let sites_key = if keeps_secret {
        Some(sites_key()?)
    } else {
        None
    };
    let username = new.username.trim().to_string();
    let (place, with) = match new.share {
        Share::Only => (own(&owner), vec![]),
        Share::With(projects) if projects.is_empty() => (own(&owner), vec![]),
        Share::All => (shared(), vec![EVERYONE.to_string()]),
        Share::With(projects) => (shared(), projects),
    };
    let is_shared = !with.is_empty();
    let _held = lock();
    let same = |l: &Login| l.site == site && l.username == username;
    let mut id = None;
    for (other, check_owner) in [(own(&owner), false), (shared(), true)] {
        let mut logins = other.logins();
        let before = logins.len();
        logins.retain(|l| {
            let mine = !check_owner || l.owner == owner;
            if mine && same(l) {
                id.get_or_insert(l.id.clone());
                let _ = other.drop_secret(&l.id);
                false
            } else {
                true
            }
        });
        if logins.len() != before {
            other.write_logins(logins)?;
        }
    }
    let mut asks: Vec<String> = new
        .asks
        .iter()
        .map(|h| h.trim().to_ascii_lowercase())
        .filter(|h| !h.is_empty() && *h != site)
        .collect();
    asks.dedup();
    let login = Login {
        id: id.unwrap_or_else(|| uuid::Uuid::new_v4().to_string()),
        site,
        asks,
        username,
        rule: new.rule,
        code: if keeps_secret { new.code } else { Code::None },
        owner: if is_shared { owner } else { String::new() },
        with,
        saved: chrono::Utc::now().timestamp(),
        item: match &new.item {
            Some(item) if keeps_secret => item.title.clone(),
            _ => String::new(),
        },
    };
    if let Some(sites_key) = sites_key {
        let secret = Secret {
            password: match new.item {
                Some(_) => String::new(),
                None => new.password.to_string(),
            },
            item: new.item,
            totp: if new.code == Code::Key {
                new.totp
            } else {
                None
            },
        };
        place.put_secret(&sites_key, &login, secret)?;
    }
    let mut logins = place.logins();
    logins.push(login.clone());
    place.write_logins(logins)?;
    Ok(login)
}

/// Change when agents get a login, as from the card's "Always" box.
pub fn set_rule(found: &Found, rule: Rule) -> Result<(), String> {
    let place = found.place();
    let _held = lock();
    let mut logins = as_agreed(&place);
    let login = logins
        .iter_mut()
        .find(|l| l.id == found.login.id)
        .ok_or("that login is gone")?;
    login.rule = rule;
    let now = std::slice::from_ref(&*login);
    place.agree(&*sites_key()?, now, |login, _| Some(login.clone()))?;
    place.write_logins(logins)
}

/// A removed project takes its logins with it, those it shared included, and
/// a project under the same name later doesn't inherit what was shared with
/// this one.
pub fn forget(project: &str) {
    if !crate::session_memory_scope::is_valid_project(project) {
        return;
    }
    let _held = lock();
    let _ = crate::config::remove_dir_all_retry(&own(project).dir);
    let place = shared();
    let before = place.logins();
    let mut logins = Vec::new();
    let mut fewer = Vec::new();
    for mut login in before.iter().cloned() {
        if login.owner == project {
            let _ = place.drop_secret(&login.id);
            continue;
        }
        if login.with.iter().any(|p| p == project) {
            login.with.retain(|p| p != project);
            fewer.push(login.clone());
        }
        logins.push(login);
    }
    if logins != before {
        let _ = place.write_logins(logins);
    }
    agree_to_less(&place, &fewer);
}

/// Sites lpm suggests Touch ID for and warns before Always on: email, banking,
/// payments, and the big accounts that unlock everything else.
pub fn sensitive(host: &str) -> bool {
    const ACCOUNTS: &[&str] = &[
        "google.com",
        "gmail.com",
        "outlook.com",
        "live.com",
        "microsoftonline.com",
        "icloud.com",
        "apple.com",
        "yahoo.com",
        "proton.me",
        "protonmail.com",
        "fastmail.com",
        "paypal.com",
        "stripe.com",
        "wise.com",
        "revolut.com",
        "coinbase.com",
        "amazon.com",
        "aws.amazon.com",
        "github.com",
    ];
    let host = host.split(':').next().unwrap_or(host).to_ascii_lowercase();
    let money_or_mail = |label: &str| {
        ["bank", "billing"].iter().any(|w| label.contains(w))
            || ["pay", "mail", "wallet"]
                .iter()
                .any(|w| label.starts_with(w))
    };
    ACCOUNTS
        .iter()
        .any(|a| host == *a || host.ends_with(&format!(".{a}")))
        || host.split('.').any(money_or_mail)
}

/// Whether this computer can confirm "Ask with Touch ID" logins.
/// A project family's duplicates and worktrees, which share its browser and
/// logins, and the other projects a login it saves can be shared with.
pub(crate) fn relatives(owner: &str) -> (Vec<String>, Vec<String>) {
    let (mut family, mut others) = (Vec::new(), Vec::new());
    for name in crate::config::project_names() {
        if name == owner {
            continue;
        }
        let theirs = crate::session_memory_scope::memory_owner(&name);
        if theirs == owner {
            family.push(name);
        } else if theirs == name {
            others.push(name);
        }
    }
    (family, others)
}

pub fn touch_id_here() -> bool {
    cfg!(target_os = "macos")
}

#[cfg(test)]
mod tests;
