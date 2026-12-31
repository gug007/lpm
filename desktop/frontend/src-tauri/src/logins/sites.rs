// The Sites list on a project's Browser & sign-ins page: the sites its agents
// can sign in to with a saved login, its own or shared, and those they were
// signed in to with none, with what lpm last saw of each. What lpm saw is kept
// in the family's folder as state.json, with no secret in it.
use super::{lock, own, shared, shares_with, Code, Login, Rule};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};

const STATE: &str = "state.json";
const IN: &str = "in";
const OUT: &str = "out";

#[derive(Serialize, Deserialize, Clone, Default, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Site {
    pub site: String,
    /// The page an agent last asked to sign in at: where the check looks.
    #[serde(default)]
    pub url: String,
    /// "in", "out", or "" before lpm has looked.
    #[serde(default)]
    pub status: String,
    #[serde(default)]
    pub checked: i64,
    /// When lpm found it signed out.
    #[serde(default)]
    pub out_since: i64,
    /// When lpm last signed an agent in with each login, by its id.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub used: BTreeMap<String, i64>,
    /// Agents may not ask to sign in here (logins/never.rs).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub never: bool,
}

#[derive(Serialize, Deserialize, Default)]
struct State {
    sites: Vec<Site>,
}

pub fn read(owner: &str) -> Vec<Site> {
    own(owner)
        .read_plain(STATE)
        .and_then(|bytes| serde_json::from_slice::<State>(&bytes).ok())
        .map(|state| state.sites)
        .unwrap_or_default()
}

fn write(owner: &str, sites: Vec<Site>) -> Result<(), String> {
    let bytes = serde_json::to_vec_pretty(&State { sites }).map_err(|e| e.to_string())?;
    own(owner).write_plain(STATE, &bytes)
}

/// The site before the change. One not on the list is added to it (`add`), or
/// left off.
pub(super) fn change(
    owner: &str,
    site: &str,
    add: bool,
    edit: impl FnOnce(&mut Site),
) -> Option<Site> {
    let _held = lock();
    let mut sites = read(owner);
    let at = match sites.iter().position(|s| s.site == site) {
        Some(at) => at,
        None if !add => return None,
        None => {
            sites.push(Site {
                site: site.to_string(),
                ..Site::default()
            });
            sites.len() - 1
        }
    };
    let before = sites[at].clone();
    edit(&mut sites[at]);
    let _ = write(owner, sites);
    Some(before)
}

/// After a sign-in for an agent: where it asked, and that it's signed in.
pub fn note(project: &str, site: &str, url: &str, signed_in: bool) {
    let Some(owner) = crate::session_memory_scope::valid_owner(project) else {
        return;
    };
    change(&owner, site, true, |s| {
        if !url.is_empty() {
            s.url = url.to_string();
        }
        if signed_in {
            s.status = IN.into();
            s.checked = now();
            s.out_since = 0;
        }
    });
}

/// Agents were just signed in to a site, or out of it.
pub fn mark(owner: &str, site: &str, signed_in: bool) {
    change(owner, site, true, |s| saw(s, signed_in));
}

/// What a check just saw of a site; the state it had before. None for one taken
/// off the list while the check looked, which stays off.
pub fn checked(owner: &str, site: &str, signed_in: bool) -> Option<Site> {
    change(owner, site, false, |s| saw(s, signed_in))
}

fn saw(s: &mut Site, signed_in: bool) {
    let was_out = s.status == OUT;
    s.status = if signed_in { IN } else { OUT }.into();
    s.checked = now();
    if signed_in {
        s.out_since = 0;
    } else if !was_out {
        s.out_since = now();
    }
}

/// The row "Remove from this list" takes away, None when it's gone already. A
/// site a saved login covers stays.
pub fn removable(project: &str, site: &str) -> Result<Option<Row>, String> {
    match list(project).into_iter().find(|row| row.site == site) {
        Some(row) if row.belongs != "none" => {
            Err("a saved login uses this site, so it stays on the list".into())
        }
        Some(row) if row.never => {
            Err("agents can never sign in there: let them ask again first".into())
        }
        row => Ok(row),
    }
}

/// lpm forgets a site, and stops checking it, until an agent signs in there again.
pub fn forget(project: &str, site: &str) -> Result<(), String> {
    let owner = crate::session_memory_scope::memory_owner(project);
    let _held = lock();
    let mut sites = read(&owner);
    let before = sites.len();
    sites.retain(|s| s.site != site);
    if sites.len() == before {
        return Ok(());
    }
    write(&owner, sites)
}

/// "Stop everything": every family's sites, signed out.
pub fn all_signed_out() {
    let Ok(dirs) = std::fs::read_dir(super::root()) else {
        return;
    };
    let owners: Vec<String> = dirs
        .flatten()
        .filter_map(|d| d.file_name().into_string().ok())
        .filter(|name| crate::session_memory_scope::is_valid_project(name))
        .collect();
    for owner in owners {
        for site in read(&owner).into_iter().filter(|s| s.status == IN) {
            mark(&owner, &site.site, false);
        }
    }
}

pub(super) fn now() -> i64 {
    chrono::Utc::now().timestamp()
}

/// One row of the Sites list.
#[derive(Serialize, Debug, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct Row {
    pub site: String,
    pub username: String,
    /// "" for a site signed in to with no login saved.
    pub login_id: String,
    /// "own", "shared" (by this project or another) or "none".
    pub belongs: &'static str,
    /// The project family that saved a shared login.
    pub owner: String,
    /// Who else may use a login this project shares; "*" for all projects.
    pub shared_with: Vec<String>,
    /// This project saved it, so it can change or remove it.
    pub mine: bool,
    pub rule: Option<Rule>,
    pub code: Option<Code>,
    /// The 1Password item it's read from, by name.
    pub item: String,
    pub url: String,
    pub status: String,
    pub checked: i64,
    pub out_since: i64,
    pub last_agent: String,
    pub last_used: i64,
    /// Agents may not ask to sign in here.
    pub never: bool,
}

/// The Sites list and the newest `limit` lines of activity, from one read of
/// the log.
pub fn page(project: &str, limit: usize) -> (Vec<Row>, Vec<Act>) {
    let mut acts = activity(project, usize::MAX);
    let rows = rows(project, &acts);
    acts.truncate(limit);
    (rows, acts)
}

/// Every site the project's agents can sign in to: its own logins first, then
/// shared ones, then sites signed in to with no login.
pub fn list(project: &str) -> Vec<Row> {
    rows(project, &activity(project, usize::MAX))
}

/// `acts` is the family's activity, newest first.
fn rows(project: &str, acts: &[Act]) -> Vec<Row> {
    let Some(owner) = crate::session_memory_scope::valid_owner(project) else {
        return Vec::new();
    };
    let (mine, others) = {
        let _held = lock();
        let others: Vec<Login> = shared()
            .logins()
            .into_iter()
            .filter(|l| shares_with(l, &owner))
            .collect();
        (own(&owner).logins(), others)
    };
    let seen = read(&owner);
    let used = last_used(acts);
    let mut rows = Vec::new();
    let (mut covered, mut named) = (Vec::<String>::new(), Vec::<String>::new());
    for (login, shared_login) in mine
        .into_iter()
        .map(|l| (l, false))
        .chain(others.into_iter().map(|l| (l, true)))
    {
        let hosts: Vec<&str> = std::iter::once(login.site.as_str())
            .chain(login.asks.iter().map(String::as_str))
            .collect();
        covered.extend(hosts.iter().map(|h| h.to_string()));
        named.push(login.site.clone());
        let site = seen
            .iter()
            .filter(|s| s.site == login.site || (!s.never && hosts.contains(&s.site.as_str())))
            .max_by_key(|s| s.checked)
            .cloned()
            .unwrap_or_default();
        let (last_agent, last_used) = hosts
            .iter()
            .filter_map(|h| used.get(*h))
            .max_by_key(|(_, ts)| *ts)
            .cloned()
            .unwrap_or_default();
        rows.push(Row {
            site: login.site.clone(),
            username: login.username.clone(),
            login_id: login.id.clone(),
            belongs: if shared_login { "shared" } else { "own" },
            owner: login.owner.clone(),
            shared_with: login.with.clone(),
            mine: !shared_login || login.owner == owner,
            rule: Some(login.rule),
            code: Some(login.code),
            item: login.item.clone(),
            url: site.url,
            status: site.status,
            checked: site.checked,
            out_since: site.out_since,
            last_agent,
            last_used,
            never: seen.iter().any(|s| s.site == login.site && s.never),
        });
    }
    // One lpm reaches through another site's login gets a row when it's Never.
    let alone = |s: &&Site| {
        let covered = if s.never { &named } else { &covered };
        !covered.contains(&s.site)
    };
    for site in seen.iter().filter(alone) {
        let (last_agent, last_used) = used.get(&site.site).cloned().unwrap_or_default();
        rows.push(Row {
            site: site.site.clone(),
            belongs: "none",
            mine: true,
            url: site.url.clone(),
            status: site.status.clone(),
            checked: site.checked,
            out_since: site.out_since,
            last_agent,
            last_used,
            never: site.never,
            ..Row::default()
        });
    }
    rows
}

/// One line of the activity log.
#[derive(Serialize, Deserialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Act {
    pub ts: i64,
    pub project: String,
    pub site: String,
    #[serde(default)]
    pub agent: String,
    pub result: String,
    #[serde(default)]
    pub how: String,
    #[serde(default)]
    pub login: String,
}

/// The project family's activity, newest first.
pub fn activity(project: &str, limit: usize) -> Vec<Act> {
    let owner = crate::session_memory_scope::memory_owner(project);
    let mut family: HashMap<String, bool> = HashMap::new();
    let mut ours = |name: &str| {
        *family
            .entry(name.to_string())
            .or_insert_with(|| crate::session_memory_scope::memory_owner(name) == owner)
    };
    let text = std::fs::read_to_string(super::root().join("activity.log")).unwrap_or_default();
    let mut acts: Vec<Act> = text
        .lines()
        .rev()
        .filter_map(|line| serde_json::from_str::<Act>(line).ok())
        .filter(|act| ours(&act.project))
        .take(limit)
        .collect();
    acts.sort_by(|a, b| b.ts.cmp(&a.ts));
    acts
}

/// Each site's last sign-in for the family: (agent, when).
fn last_used(acts: &[Act]) -> HashMap<String, (String, i64)> {
    let mut used = HashMap::new();
    for act in acts.iter().rev() {
        if act.result == "signed_in" {
            let who = match (act.agent.as_str(), act.how.as_str()) {
                ("", "you") => String::new(),
                ("", _) => "An agent".to_string(),
                (agent, _) => agent.to_string(),
            };
            used.insert(act.site.clone(), (who, act.ts));
        }
    }
    used
}
