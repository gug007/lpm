// Which account a usage reading belongs to. A profile is a folder that
// holds one Claude login, but `/login` inside it swaps that login for another,
// and two profiles can end up holding the same account. Readings are taken
// under the login a profile holds at the time, so after a swap its old ones are
// another account's, and a reply on either of two same-login profiles is news
// for both: they share one plan.
use crate::agent_limits::{AgentLimitsStore, LimitWindow};
use crate::agent_limits_codex as codex;
use crate::claude_pool_pick::Win;
use crate::claude_pool_store::Block;
use std::collections::HashMap;
use std::sync::Mutex;

/// Longer than a weekly limit: until it resets, a tab left open can still
/// repeat the numbers of the login that hit it.
const SESSION_LOGIN_TTL_SECS: i64 = 8 * 24 * 3600;

/// The Claude account `id` is signed in as now, or None when it isn't.
pub fn identity_of(id: &str) -> Option<String> {
    crate::claude_pool_members::ident_of(id).identity
}

/// Whether a reading taken as `stored` belongs to another account than
/// `current`. A side that doesn't know its account says nothing.
pub fn switched(stored: Option<&str>, current: Option<&str>) -> bool {
    matches!((stored, current), (Some(a), Some(b)) if a != b)
}

/// The login each Claude session's numbers were read under. A session keeps
/// repeating its last reading while idle, also after its profile signs in as
/// another account, and that reading is still the earlier account's.
#[derive(Default)]
pub struct SessionLogins(Mutex<HashMap<String, SessionLogin>>);

struct SessionLogin {
    login: Option<String>,
    seen: i64,
}

impl SessionLogins {
    /// Whether `session` is repeating numbers it read under another login than
    /// `current`. A `fresh` report is the current login's own. Tabs outlive
    /// lpm, so `first` says whose numbers a session not seen since it started
    /// shows, when that is known.
    pub fn repeats_another(
        &self,
        session: &str,
        fresh: bool,
        current: Option<&str>,
        first: impl FnOnce() -> Option<String>,
        now: i64,
    ) -> bool {
        let mut m = self.0.lock().unwrap();
        m.retain(|_, s| now - s.seen < SESSION_LOGIN_TTL_SECS);
        let known = m.remove(session).map_or_else(first, |s| s.login);
        let another = !fresh && switched(known.as_deref(), current);
        let login = if fresh {
            current.map(str::to_string)
        } else {
            known.or_else(|| current.map(str::to_string))
        };
        m.insert(session.to_string(), SessionLogin { login, seen: now });
        another
    }
}

/// The login that hit the limit saved as `stop`, when `windows` (5-hour, weekly)
/// show that same limit full.
pub fn hit_by(stop: &Block, windows: &[Option<LimitWindow>; 2]) -> Option<String> {
    let [five_hour, weekly] = windows;
    let shown = match stop.window? {
        Win::FiveHour => five_hour,
        Win::Weekly => weekly,
    };
    shown
        .as_ref()
        .filter(|w| w.used_percent >= 100.0 && w.resets_at == stop.until)
        .and(stop.identity.clone())
}

/// Every profile here other than `id` signed in as `identity`.
pub fn other_profiles_like(id: &str, identity: Option<&str>) -> Vec<String> {
    let Some(identity) = identity else {
        return Vec::new();
    };
    crate::agent_limits_share::local_identities()
        .into_iter()
        .filter(|(other, theirs)| other != id && theirs == identity)
        .map(|(other, _)| other)
        .collect()
}

/// Drops the readings of an account their profile no longer holds; true when
/// any were dropped.
pub fn drop_switched(store: &AgentLimitsStore) -> bool {
    let stale = switched_keys(&store.snapshot(), identity_of, codex::identity_of);
    store.remove(&stale)
}

fn switched_keys(
    snapshot: &HashMap<String, crate::agent_limits::ProviderLimits>,
    claude: impl Fn(&str) -> Option<String>,
    codex: impl Fn(&str) -> Option<String>,
) -> Vec<String> {
    snapshot
        .iter()
        .filter_map(|(key, reading)| {
            let taken_as = reading.identity.as_deref()?;
            let current = match key.strip_prefix("claude:") {
                Some(id) => claude(id),
                None => codex(codex::id_of(key)?),
            };
            switched(Some(taken_as), current.as_deref()).then(|| key.clone())
        })
        .collect()
}

/// The main login, then each account added in Settings.
pub fn login_ids() -> impl Iterator<Item = String> {
    std::iter::once(crate::claude_dirs::MAIN_LOGIN.to_string())
        .chain(crate::config::registered_claude_account_ids())
}

/// `same_login_as` over this computer's logins as they are signed in now.
pub fn same_logins() -> HashMap<String, String> {
    same_login_as(&login_ids().collect::<Vec<_>>(), identity_of)
}

/// For each profile signed in as the same Claude account as one before it in
/// `order`, that earlier profile: the one whose card speaks for the account.
pub fn same_login_as(
    order: &[String],
    current: impl Fn(&str) -> Option<String>,
) -> HashMap<String, String> {
    let mut first: HashMap<String, String> = HashMap::new();
    let mut out = HashMap::new();
    for id in order {
        let Some(identity) = current(id) else {
            continue;
        };
        match first.get(&identity) {
            Some(earlier) => {
                out.insert(id.clone(), earlier.clone());
            }
            None => {
                first.insert(identity, id.clone());
            }
        }
    }
    out
}

#[cfg(test)]
#[path = "agent_limits_login_tests.rs"]
mod tests;
