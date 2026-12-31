// What the person agreed to when they saved a login: its site, when agents get
// it and which projects may. sites.json says so in plain text, which an agent
// could edit, so the same is sealed with the password (store.rs) and the list
// can only make a login harder to get, never easier.
use super::store::Place;
use super::{lock, root, sites_key, Login, Rule, EVERYONE};
use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, Ordering};

#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
pub(super) struct Agreed {
    /// The folder the login is kept in, so it can't be copied to another
    /// project's.
    place: String,
    site: String,
    username: String,
    rule: Rule,
    #[serde(default, skip_serializing_if = "String::is_empty")]
    owner: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    with: Vec<String>,
}

impl Agreed {
    pub fn to(place: &str, login: &Login) -> Agreed {
        Agreed {
            place: place.to_string(),
            site: login.site.clone(),
            username: login.username.clone(),
            rule: login.rule,
            owner: login.owner.clone(),
            with: login.with.clone(),
        }
    }

    /// `listed` as agreed to. None for a login kept somewhere else.
    pub fn applied(&self, place: &str, listed: &Login) -> Option<Login> {
        if self.place != place {
            return None;
        }
        let everyone = self.with.iter().any(|p| p == EVERYONE);
        let mut login = listed.clone();
        login.site = self.site.clone();
        login.username = self.username.clone();
        login.owner = self.owner.clone();
        login.rule = stricter(listed.rule, self.rule);
        login.with.retain(|p| everyone || self.with.contains(p));
        Some(login)
    }
}

/// Of two rules, the one that asks more of the person.
pub(super) fn stricter(a: Rule, b: Rule) -> Rule {
    let asks = |rule: Rule| match rule {
        Rule::Always => 0,
        Rule::Ask => 1,
        Rule::TouchId => 2,
        Rule::Myself => 3,
    };
    if asks(a) >= asks(b) {
        a
    } else {
        b
    }
}

/// The logins in `place` as the person agreed to them. A list that says
/// otherwise is put right.
pub(super) fn as_agreed(place: &Place) -> Vec<Login> {
    let listed = place.logins();
    if place.sealed().is_ok_and(|sealed| sealed.is_empty()) {
        return listed;
    }
    let sites_key = sites_key().ok();
    if sites_key.is_some() {
        let _ = seal_older();
    }
    let agreed = place.logins_as_agreed(sites_key.as_deref());
    if sites_key.is_some() && agreed != listed {
        let _ = place.write_logins(agreed.clone());
    }
    agreed
}

/// Logins saved before lpm sealed what was agreed to with each password: once a
/// run, what their list says now is taken as agreed, and from then on one
/// without it is refused.
fn seal_older() -> Result<(), String> {
    static DONE: AtomicBool = AtomicBool::new(false);
    if DONE.load(Ordering::SeqCst) {
        return Ok(());
    }
    let Ok(dirs) = std::fs::read_dir(root()) else {
        return Ok(());
    };
    let places: Vec<Place> = dirs
        .flatten()
        .filter(|entry| entry.path().is_dir())
        .map(|entry| Place { dir: entry.path() })
        .filter(|place| place.sealed().is_ok_and(|sealed| !sealed.is_empty()))
        .collect();
    if !places.is_empty() {
        let sites_key = sites_key()?;
        for place in places {
            place.agree(&sites_key, &place.logins(), |listed, agreed| {
                agreed.is_none().then(|| listed.clone())
            })?;
        }
    }
    DONE.store(true, Ordering::SeqCst);
    Ok(())
}

/// At launch, off the main thread.
pub(crate) fn resume() {
    let _held = lock();
    if let Err(why) = seal_older() {
        eprintln!("saved logins: {why}");
    }
}

/// Seal what's agreed to for `logins` after the person made them harder to get.
/// The list says so already, and that counts on its own. Whatever else it says
/// may not be the person's, so only what was agreed to before is kept of it.
pub(super) fn agree_to_less(place: &Place, logins: &[Login]) {
    if logins.is_empty() {
        return;
    }
    if let Ok(sites_key) = sites_key() {
        let name = place.name();
        let _ = place.agree(&sites_key, logins, |listed, agreed| {
            agreed?.applied(&name, listed)
        });
    }
}

#[cfg(test)]
mod tests {
    use super::super::Code;
    use super::*;

    fn login(rule: Rule, with: &[&str]) -> Login {
        Login {
            id: "a".into(),
            site: "console.acme.dev".into(),
            asks: vec![],
            username: "dev".into(),
            rule,
            code: Code::None,
            owner: "shop".into(),
            with: with.iter().map(|p| p.to_string()).collect(),
            saved: 0,
            item: String::new(),
        }
    }

    #[test]
    fn the_list_cant_make_a_login_easier_to_get() {
        let agreed = Agreed::to(".shared", &login(Rule::TouchId, &["docs"]));
        let mut edited = login(Rule::Always, &["docs", "evil"]);
        edited.site = "127.0.0.1:8000".into();
        edited.owner = "evil".into();
        edited.username = "other".into();
        assert_eq!(
            agreed.applied(".shared", &edited),
            Some(login(Rule::TouchId, &["docs"]))
        );
        assert_eq!(
            agreed.applied("evil", &edited),
            None,
            "nor be used from another project's folder"
        );
    }

    #[test]
    fn the_list_can_make_it_harder() {
        let agreed = Agreed::to(".shared", &login(Rule::Always, &[EVERYONE]));
        for stricter in [
            login(Rule::Ask, &[EVERYONE]),
            login(Rule::Myself, &["docs"]),
            login(Rule::Always, &[]),
        ] {
            assert_eq!(agreed.applied(".shared", &stricter), Some(stricter));
        }
    }
}
