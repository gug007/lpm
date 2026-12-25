// The hourly check, and signing in and out from the Sites list. While a
// project's agent browser is open, lpm looks at each site its agents signed in
// to, in a tab of its own behind the others, and notes whether the site still
// lets them in; when one has signed them out, it tells the person.
use super::{activity, fill, sites, Rule};
use crate::agentbrowser;
use crate::rt::AppHandle;
use serde_json::json;
use std::sync::OnceLock;
use std::time::Duration;
use tauri::Emitter;

pub const SITES_EVENT: &str = "sites-changed";

/// The Browser & sign-ins page of the project family `owner` reads it again.
pub(crate) fn sites_changed(app: &AppHandle, owner: &str) {
    let _ = app.emit(SITES_EVENT, json!({ "project": owner }));
}
const POLL: Duration = Duration::from_secs(5 * 60);
const STALE: i64 = 60 * 60;

/// At launch: check each open agent browser's sites once an hour.
pub fn start(app: &AppHandle) {
    static STARTED: OnceLock<()> = OnceLock::new();
    let app = app.clone();
    STARTED.get_or_init(move || {
        let page = app.clone();
        agentbrowser::on_extension(move || {
            let _ = page.emit(SITES_EVENT, json!({}));
        });
        std::thread::spawn(move || loop {
            std::thread::sleep(POLL);
            for owner in agentbrowser::open_families() {
                check(&app, &owner, false);
            }
        });
    });
}

/// Look at the family's sites: all of them `now`, else those not seen for an
/// hour.
pub fn check(app: &AppHandle, project: &str, now: bool) {
    let owner = crate::session_memory_scope::memory_owner(project);
    let due = sites::read(&owner).into_iter().filter(|s| {
        !s.url.is_empty() && (now || chrono::Utc::now().timestamp() - s.checked >= STALE)
    });
    let mut looked = now;
    for site in due {
        let Ok(mut tab) = agentbrowser::open_tab(&owner, &site.url) else {
            continue;
        };
        let asks = fill::asks_to_sign_in(tab.as_mut(), &site.site);
        tab.close();
        let Some(asks) = asks else {
            continue;
        };
        let Some(before) = sites::checked(&owner, &site.site, !asks) else {
            continue;
        };
        looked = true;
        if asks && before.status == "in" {
            signed_out(app, &owner, &site.site, "check");
        }
    }
    if looked {
        sites_changed(app, &owner);
    }
}

fn signed_out(app: &AppHandle, owner: &str, site: &str, how: &str) {
    activity::record(activity::Entry {
        project: owner,
        site,
        agent: "",
        result: "signed_out",
        how,
        login: "",
    });
    if how == "check" && !crate::statusnotify::window_attended(app) {
        crate::statusnotify::notify(
            app,
            &format!("Signed out of {site}"),
            &format!(
                "{}'s agents can't use it until you sign in again in lpm.",
                crate::config::project_display_name(owner)
            ),
        );
    }
}

/// What "Sign in" on a row did.
pub enum SignedIn {
    /// lpm typed the saved login in.
    Done,
    /// The site asked for a code or for the person to approve the sign-in: its
    /// tab is in front for them.
    Finish,
    /// The site is open for the person: lpm had no login to type, or (with
    /// why) couldn't sign in with it.
    Opened(String),
}

/// "Sign in" on a row: type the saved login in, after Touch ID when it asks
/// for it, or open the site for the person when lpm has no login to type.
pub fn sign_in(app: &AppHandle, project: &str, site: &str) -> Result<SignedIn, String> {
    let owner = crate::session_memory_scope::memory_owner(project);
    let url = sites::read(&owner)
        .into_iter()
        .find(|s| s.site == site && !s.url.is_empty())
        .map_or_else(|| format!("https://{site}/"), |s| s.url);
    let url = agentbrowser::web_address(&url)?;
    let found = super::find(project, site).filter(|f| f.login.rule != Rule::Myself);
    let Some(found) = found else {
        super::myself::start(project, site, &url)?;
        return Ok(SignedIn::Opened(String::new()));
    };
    if found.login.rule == Rule::TouchId {
        super::touchid::confirm(&format!("sign in to {site}"))?;
    }
    let secret = super::secret(&found)?;
    let done = match fill::sign_in_or_show(project, &url, &found.login, &secret) {
        Ok(done) => done,
        Err(why) => {
            super::myself::start(project, site, &url)?;
            return Ok(SignedIn::Opened(format!(
                "lpm couldn't sign in by itself: {why}"
            )));
        }
    };
    if !done {
        return Ok(SignedIn::Finish);
    }
    sites::mark(&owner, site, true);
    activity::record(activity::Entry {
        project,
        site,
        agent: "",
        result: "signed_in",
        how: "you",
        login: if found.shared { "shared" } else { "own" },
    });
    sites_changed(app, &owner);
    Ok(SignedIn::Done)
}

/// "Sign out" on a row: the site's cookies and storage leave the agent browser.
pub fn sign_out(app: &AppHandle, project: &str, site: &str) -> Result<(), String> {
    if agentbrowser::kind(project) == "my-chrome" {
        return Err("in My Chrome mode lpm doesn't sign your own Chrome out of sites".into());
    }
    let owner = crate::session_memory_scope::memory_owner(project);
    let mut tab = agentbrowser::open_tab(project, "about:blank")?;
    let result = forget_site(tab.as_mut(), site);
    tab.close();
    result?;
    sites::mark(&owner, site, false);
    signed_out(app, &owner, site, "you");
    sites_changed(app, &owner);
    Ok(())
}

/// "Remove from this list" on a site with no saved login: agents still signed
/// in there are signed out first. In My Chrome mode the sign-in is the person's
/// own, and stays.
pub fn remove(app: &AppHandle, project: &str, site: &str) -> Result<(), String> {
    if let Some(row) = sites::removable(project, site)? {
        super::myself::finish(app, project, site, false);
        if row.status == "in" && agentbrowser::kind(project) != "my-chrome" {
            sign_out(app, project, site)?;
        }
        sites::forget(project, site)?;
    }
    sites_changed(app, &crate::session_memory_scope::memory_owner(project));
    Ok(())
}

fn forget_site(tab: &mut dyn agentbrowser::Tab, site: &str) -> Result<(), String> {
    let host = site.split(':').next().unwrap_or(site);
    let cookies = tab.call("Network.getAllCookies", json!({}))?;
    for cookie in cookies["cookies"].as_array().into_iter().flatten() {
        let domain = cookie["domain"].as_str().unwrap_or_default();
        let bare = domain.trim_start_matches('.');
        if host == bare || host.ends_with(&format!(".{bare}")) {
            tab.call(
                "Network.deleteCookies",
                json!({ "name": cookie["name"], "domain": domain, "path": cookie["path"] }),
            )?;
        }
    }
    for scheme in ["https", "http"] {
        let _ = tab.call(
            "Storage.clearDataForOrigin",
            json!({ "origin": format!("{scheme}://{site}"), "storageTypes": "all" }),
        );
    }
    Ok(())
}
