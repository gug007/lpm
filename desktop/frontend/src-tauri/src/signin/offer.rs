// "Save this login for agents": offered on this Mac after the person signed in
// themselves in the agent browser. What they typed stays in memory only, for a
// while, until they save it or say not now.
use super::approval::Request;
use crate::logins::{self, capture::Seen, totp::Totp, Code, NewLogin, Rule, Share};
use crate::rt::AppHandle;
use serde::Serialize;
use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::Emitter;
use zeroize::Zeroizing;

pub(crate) const OFFER_EVENT: &str = "signin-offer";
const KEEP: Duration = Duration::from_secs(15 * 60);

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Offer {
    pub id: String,
    pub project: String,
    pub agent: String,
    /// Where the person signed in: the host lpm will type the login into.
    pub site: String,
    /// The site the agent asked for, when it was another.
    pub asked: String,
    pub username: String,
    /// lpm already keeps a login for this site and username: saving replaces it.
    pub update: bool,
    /// The rule the card starts on.
    pub rule: Rule,
    /// What the card starts on for an update: who shares the login ("only",
    /// "pick" with `shared_with`, or "all") and its code.
    pub share: &'static str,
    pub shared_with: Vec<String>,
    pub code: Code,
    /// lpm keeps an authenticator key for it, used again unless a new one is pasted.
    pub has_key: bool,
    /// Email, banking and the like: the card suggests Touch ID, and warns
    /// before Always.
    pub sensitive: bool,
    /// This computer can confirm "Ask with Touch ID".
    pub touch_id: bool,
    /// The other projects it can be shared with.
    pub projects: Vec<String>,
}

struct Held {
    offer: Offer,
    password: Zeroizing<String>,
    /// From the login an update replaces, kept unless the person changes them.
    key: Option<Totp>,
    asks: Vec<String>,
    made: Instant,
}

fn offers() -> std::sync::MutexGuard<'static, Vec<Held>> {
    static OFFERS: Mutex<Vec<Held>> = Mutex::new(Vec::new());
    let mut all = OFFERS.lock().unwrap_or_else(|e| e.into_inner());
    all.retain(|h| h.made.elapsed() < KEEP);
    all
}

/// Offer to save what the person signed in with, unless lpm already keeps
/// exactly that. A sign-in through Google and the like, with a login lpm
/// keeps for it, links the site to that login instead.
pub(crate) fn make(app: &AppHandle, req: &Request, seen: Seen) {
    if seen.password.is_empty() || seen.host.is_empty() {
        logins::linked::round_trip(&req.project, &req.site, &seen.went);
        return;
    }
    let owner = crate::session_memory_scope::memory_owner(&req.project);
    let existing = logins::find(&req.project, &seen.host)
        .filter(|f| f.login.username == seen.username && (!f.shared || f.login.owner == owner));
    // One read from 1Password is changed there, not here.
    if let Some(existing) = existing.as_ref().filter(|f| !f.login.item.is_empty()) {
        logins::linked::link(&req.project, &req.site, existing);
        return;
    }
    let kept = existing.as_ref().and_then(|f| logins::secret(f).ok());
    if kept.as_ref().is_some_and(|s| s.password == *seen.password) {
        if let Some(existing) = &existing {
            logins::linked::link(&req.project, &req.site, existing);
        }
        return;
    }
    let (_, projects) = logins::relatives(&owner);
    let sensitive = logins::sensitive(&seen.host);
    let rule = match &existing {
        Some(found) => found.login.rule,
        None if sensitive && logins::touch_id_here() => Rule::TouchId,
        None => Rule::Ask,
    };
    let offer = Offer {
        id: uuid::Uuid::new_v4().to_string(),
        project: req.project.clone(),
        agent: req.agent.clone(),
        site: seen.host.clone(),
        asked: if req.site == seen.host {
            String::new()
        } else {
            req.site.clone()
        },
        username: seen.username.clone(),
        update: existing.is_some(),
        rule,
        share: match &existing {
            Some(f) if f.login.for_everyone() => "all",
            Some(f) if f.shared => "pick",
            _ => "only",
        },
        shared_with: existing
            .as_ref()
            .filter(|f| f.shared && !f.login.for_everyone())
            .map(|f| f.login.with.clone())
            .unwrap_or_default(),
        code: existing.as_ref().map_or(Code::None, |f| f.login.code),
        has_key: kept.as_ref().is_some_and(|s| s.totp.is_some()),
        sensitive,
        touch_id: logins::touch_id_here(),
        projects,
    };
    offers().push(Held {
        offer: offer.clone(),
        password: seen.password,
        key: kept.and_then(|s| s.totp.clone()),
        asks: existing.map(|f| f.login.asks).unwrap_or_default(),
        made: Instant::now(),
    });
    let _ = app.emit(OFFER_EVENT, &offer);
}

#[tauri::command]
pub fn signin_offers() -> Vec<Offer> {
    offers().iter().map(|h| h.offer.clone()).collect()
}

/// Save offer `id`. `share` is "only", "pick" (with `projects`) or "all";
/// `code` is "none", "key" (with the authenticator `key`) or "ask"; `rule` is
/// "ask", "touchId", "always" or "self".
#[tauri::command(async)]
#[allow(clippy::too_many_arguments)]
pub fn signin_save(
    app: AppHandle,
    id: String,
    username: String,
    share: String,
    projects: Vec<String>,
    code: String,
    key: Option<String>,
    rule: String,
) -> Result<(), String> {
    let rule = Rule::chosen(&rule)?;
    let code = Code::chosen(&code);
    let key = key.unwrap_or_default();
    let share = Share::chosen(&share, projects)?;
    let held = {
        let mut all = offers();
        let i = all
            .iter()
            .position(|h| h.offer.id == id)
            .ok_or("that sign-in is too old to save now")?;
        all.remove(i)
    };
    let totp = match code {
        Code::Key if key.trim().is_empty() && held.key.is_some() => held.key.clone(),
        Code::Key => match Totp::parse(&key) {
            Ok(totp) => Some(totp),
            Err(e) => {
                offers().push(held);
                return Err(e);
            }
        },
        _ => None,
    };
    let mut asks = held.asks.clone();
    if !held.offer.asked.is_empty() && !asks.contains(&held.offer.asked) {
        asks.push(held.offer.asked.clone());
    }
    let new = NewLogin {
        site: held.offer.site.clone(),
        asks,
        username,
        password: held.password.clone(),
        item: None,
        totp,
        code,
        rule,
        share,
    };
    let saved = logins::save(&held.offer.project, new);
    if saved.is_err() {
        offers().push(held);
    }
    let _ = app.emit(OFFER_EVENT, ());
    saved.map(|_| ())
}

#[tauri::command]
pub fn signin_dismiss(app: AppHandle, id: String) {
    offers().retain(|h| h.offer.id != id);
    let _ = app.emit(OFFER_EVENT, ());
}
