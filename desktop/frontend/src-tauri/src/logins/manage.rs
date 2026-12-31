// Changing and removing saved logins by hand, from a project's Browser &
// sign-ins page, and "Stop everything" putting every Always login back on Ask.
// A project changes only the logins it saved; one shared with it by another
// project it can only stop using.
use super::agreed::{agree_to_less, as_agreed};
use super::store::Place;
use super::totp::Totp;
use super::vaulted::Item;
use super::{lock, own, shared, sites_key, Code, Login, NewLogin, Rule, Share, EVERYONE};
use zeroize::Zeroizing;

/// A change to a saved login. A password or key left out stays as it was.
pub struct Change {
    pub site: String,
    pub username: String,
    pub password: Option<Zeroizing<String>>,
    /// The 1Password item to read it from, in place of a password.
    pub item: Option<Item>,
    pub totp: Option<Totp>,
    pub code: Code,
    pub rule: Rule,
    pub share: Share,
}

/// The login with `id` this project family saved, and where it lives.
fn saved_by(owner: &str, id: &str) -> Option<(Place, Login)> {
    let place = own(owner);
    if let Some(login) = place.logins().into_iter().find(|l| l.id == id) {
        return Some((place, login));
    }
    let place = shared();
    let login = place
        .logins()
        .into_iter()
        .find(|l| l.id == id && l.owner == owner)?;
    Some((place, login))
}

/// A new password for a login this project family keeps for `site` and
/// `username`, leaving its rule, code, key and sharing as they are. False when
/// it keeps none, or one it signs in to itself.
pub fn new_password(
    project: &str,
    site: &str,
    username: &str,
    password: &str,
) -> Result<bool, String> {
    let owner = crate::session_memory_scope::memory_owner(project);
    let sites_key = sites_key()?;
    let _held = lock();
    for (place, check_owner) in [(own(&owner), false), (shared(), true)] {
        let mut logins = as_agreed(&place);
        let Some(login) = logins.iter_mut().find(|l| {
            (!check_owner || l.owner == owner) && l.site == site && l.username == username
        }) else {
            continue;
        };
        if login.rule == Rule::Myself {
            return Ok(false);
        }
        let totp = place
            .secret(&sites_key, &login.id)?
            .and_then(|mut old| old.totp.take());
        // It made the codes from its 1Password item, which it leaves here.
        if login.code == Code::Key && totp.is_none() {
            login.code = Code::Ask;
        }
        login.item.clear();
        let secret = super::Secret {
            password: password.to_string(),
            totp,
            item: None,
        };
        place.put_secret(&sites_key, login, secret)?;
        login.saved = chrono::Utc::now().timestamp();
        place.write_logins(logins)?;
        return Ok(true);
    }
    Ok(false)
}

pub fn edit(project: &str, id: &str, change: Change) -> Result<Login, String> {
    let owner = crate::session_memory_scope::memory_owner(project);
    let (place, login) = {
        let _held = lock();
        saved_by(&owner, id).ok_or("lpm can only change a login this project saved")?
    };
    let fills = change.rule != Rule::Myself;
    let old = if fills && (change.password.is_none() || change.totp.is_none()) {
        let sites_key = sites_key()?;
        let _held = lock();
        place.secret(&sites_key, id).ok().flatten()
    } else {
        None
    };
    let item = match (change.item, &change.password, &old) {
        (Some(item), ..) => Some(item),
        (None, None, Some(old)) => old.item.clone(),
        _ => None,
    };
    let password = match (change.password, &old) {
        (Some(password), _) => password,
        (None, Some(old)) => Zeroizing::new(old.password.clone()),
        (None, None) => Zeroizing::new(String::new()),
    };
    if fills && password.is_empty() && item.is_none() {
        return Err("type the site's password".into());
    }
    let totp = match change.code {
        Code::Key => change
            .totp
            .or_else(|| old.as_ref().and_then(|o| o.totp.clone())),
        _ => None,
    };
    if change.code == Code::Key && totp.is_none() && item.is_none() {
        return Err("paste the site's authenticator setup key".into());
    }
    let saved = super::save(
        project,
        NewLogin {
            site: change.site,
            asks: login.asks.clone(),
            username: change.username,
            password,
            item,
            totp,
            code: change.code,
            rule: change.rule,
            share: change.share,
        },
    )?;
    if saved.id != id {
        let _held = lock();
        drop_login(&place, id)?;
    }
    Ok(saved)
}

/// Remove a login this project saved; one another project shares with it by
/// name, it stops using.
pub fn remove(project: &str, id: &str) -> Result<(), String> {
    let owner = crate::session_memory_scope::memory_owner(project);
    let _held = lock();
    if let Some((place, _)) = saved_by(&owner, id) {
        return drop_login(&place, id);
    }
    let place = shared();
    let mut logins = place.logins();
    let login = logins
        .iter_mut()
        .find(|l| l.id == id)
        .ok_or("that login is gone")?;
    if login.with.iter().any(|p| p == EVERYONE) {
        return Err(format!(
            "{} shares this login with all projects: change it there",
            login.owner
        ));
    }
    login.with.retain(|p| *p != owner);
    let login = login.clone();
    place.write_logins(logins)?;
    agree_to_less(&place, &[login]);
    Ok(())
}

fn drop_login(place: &Place, id: &str) -> Result<(), String> {
    let mut logins = place.logins();
    logins.retain(|l| l.id != id);
    place.write_logins(logins)?;
    place.drop_secret(id)
}

/// Every Always login, in every project, back on "Ask me each time". How many
/// changed.
pub fn always_back_to_ask() -> usize {
    let _held = lock();
    let Ok(dirs) = std::fs::read_dir(super::root()) else {
        return 0;
    };
    let mut changed = 0;
    for dir in dirs.flatten().filter(|d| d.path().is_dir()) {
        let place = Place { dir: dir.path() };
        let mut logins = place.logins();
        let mut asking = Vec::new();
        for login in logins.iter_mut().filter(|l| l.rule == Rule::Always) {
            login.rule = Rule::Ask;
            asking.push(login.clone());
        }
        if !asking.is_empty() {
            let _ = place.write_logins(logins);
            agree_to_less(&place, &asking);
            changed += asking.len();
        }
    }
    changed
}
