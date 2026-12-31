// A paired server's projects. The server keeps no logins, so this Mac keeps
// them, under the name its sidebar gives the project family:
// `peer-{slug}-{project}` (signin/relay.rs). They get only logins of their
// own, never one shared with every project here, and their agent browser is
// the server's.
use super::commands::SitesPage;
use crate::peerclient::{parse_prefixed, PeerClientHub};
use crate::rt::AppHandle;
use serde_json::{json, Value};
use std::time::Duration;
use tauri::Manager;

const SERVER_WAIT: Duration = Duration::from_secs(20);

/// Whether `owner` is a paired server's project family.
pub fn from_afar(owner: &str) -> bool {
    parse_prefixed(owner).is_some()
}

/// The Browser & sign-ins page of `peer-{slug}-{raw}`: its logins, sites and
/// activity from here, its browser and copies from the server.
pub fn page(app: &AppHandle, slug: &str, raw: &str, activity: usize) -> SitesPage {
    let hub = app.try_state::<PeerClientHub>();
    let machine = hub
        .as_ref()
        .map_or_else(|| slug.to_string(), |h| h.peer_alias(slug));
    let there = hub
        .ok_or_else(|| "this Mac isn't connected to it".to_string())
        .and_then(|h| h.invoke_within(slug, "sites_page", json!({ "project": raw }), SERVER_WAIT));
    let (mut browser, family) = match there {
        Ok(page) => (page["browser"].clone(), page["family"].clone()),
        Err(error) => (json!({ "ok": false, "error": error }), Value::Null),
    };
    let owner = browser["project"].as_str().unwrap_or(raw).to_string();
    let key = crate::projectnotify::peer_name(slug, &owner);
    if let Some(info) = browser.as_object_mut() {
        info.insert("project".into(), key.clone().into());
    }
    let (sites, activity) = super::sites::page(&key, activity);
    SitesPage {
        sites,
        activity,
        browser,
        family: family
            .as_array()
            .into_iter()
            .flatten()
            .filter_map(Value::as_str)
            .map(|name| crate::projectnotify::peer_name(slug, name))
            .collect(),
        projects: Vec::new(),
        touch_id: super::touch_id_here(),
        one_password: crate::onepassword::installed(),
        machine,
    }
}

/// "Remove from this list" on a paired server's site: the server signs its
/// agents out and stops checking it, then the list here forgets it.
pub fn remove_site(app: &AppHandle, slug: &str, raw: &str, site: &str) -> Result<(), String> {
    let key = crate::projectnotify::peer_name(slug, raw);
    super::sites::removable(&key, site)?;
    app.try_state::<PeerClientHub>()
        .ok_or("this computer isn't connected to it")?
        .invoke_within(
            slug,
            "site_remove",
            json!({ "project": raw, "site": site }),
            SERVER_WAIT,
        )?;
    super::sites::forget(&key, site)?;
    super::commands::changed(app, &key);
    Ok(())
}

/// "Stop everything" reaches the paired servers as well: their agent browsers
/// close and sign out of every site. Each on its own, so one that's slow to
/// answer holds up none of the rest.
pub fn stop_servers(app: &AppHandle) {
    let Some(hub) = app.try_state::<PeerClientHub>() else {
        return;
    };
    let state = hub.peers_state();
    let servers = state
        .as_array()
        .into_iter()
        .flatten()
        .filter(|p| p["connected"] == true && p["headless"] == true);
    for slug in servers.filter_map(|p| p["slug"].as_str()) {
        let (app, slug) = (app.clone(), slug.to_string());
        std::thread::spawn(move || {
            if let Some(hub) = app.try_state::<PeerClientHub>() {
                let _ = hub.invoke_within(&slug, "signins_stop_everything", json!({}), SERVER_WAIT);
            }
        });
    }
}
