// Signing in with another of a site's accounts than the one lpm used there last,
// picked on the card. The browser may still be signed in with that one, and a
// site that knows it shows no form: the site is forgotten first, in lpm's
// private browser, so the agents keep their sign-in until the new one is ready.
use super::fill::Failure;
use crate::agentbrowser::{evaluate, Tab};
use serde_json::json;

/// The page in `tab` again, as a site at `hosts` shows it to someone new.
pub(super) fn start_over(tab: &mut dyn Tab, hosts: [&str; 2]) -> Result<(), Failure> {
    let [site, provider] = hosts;
    if tab.lets_agents_in() {
        return Err(Failure::Reason(format!(
            "your Chrome is already signed in to {site}, and lpm doesn't sign it out: sign in \
             there with the other account yourself"
        )));
    }
    let page = evaluate(tab, "location.href")
        .ok()
        .and_then(|href| href.as_str().map(str::to_owned))
        .ok_or(Failure::Gone)?;
    forget(tab, site)
        .and_then(|()| match provider == site {
            true => Ok(()),
            false => forget(tab, provider),
        })
        // A blank page first: one with a # in its address wouldn't load again.
        .and_then(|()| tab.call("Page.navigate", json!({ "url": "about:blank" })))
        .and_then(|_| tab.call("Page.navigate", json!({ "url": page })))
        .map(|_| ())
        .map_err(Failure::Reason)
}

/// The site's cookies and storage leave the browser `tab` is in.
pub(super) fn forget(tab: &mut dyn Tab, site: &str) -> Result<(), String> {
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
