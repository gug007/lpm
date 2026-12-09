// What Chrome reports about agent tabs, passed on to the agent using each:
// debugger events, a tab closing, a page opening another.

use super::super::bridge::Link;
use super::{add, agent, includes, offer, offer_free, registry, tab_target, Registry};
use serde_json::{json, Value};
use std::sync::Arc;

/// An event from the debugger on a tab, to the agent using it.
pub fn chrome_event(tab: i64, session: Option<String>, method: &str, params: Value) {
    let mut registry = registry();
    let Registry { tabs, agents } = &mut *registry;
    let Some(tab) = tabs.get_mut(&tab) else {
        return;
    };
    let child = params["sessionId"].as_str();
    match (method, child) {
        ("Target.attachedToTarget", Some(child)) => {
            tab.children.insert(child.to_string());
        }
        ("Target.detachedFromTarget", Some(child)) => {
            tab.children.remove(child);
        }
        ("Page.frameNavigated", _)
            if session.is_none() && params["frame"]["parentId"].is_null() =>
        {
            if let Some(url) = params["frame"]["url"].as_str() {
                tab.url = url.to_string();
            }
        }
        _ => {}
    }
    let Some((agent, _)) = tab.owner.and_then(|owner| agents.get(&owner)) else {
        return;
    };
    let Some(session) = session.or_else(|| tab.page_session.clone()) else {
        return;
    };
    let agent = Arc::clone(agent);
    drop(registry);
    agent.event(method, params, Some(&session));
}

/// The tab closed, or the person took it back with Cancel on Chrome's
/// debugging bar: it's no longer an agent tab.
pub fn closed(tab: i64) {
    let mut registry = registry();
    let Some(tab) = registry.tabs.remove(&tab) else {
        return;
    };
    for (agent, watch) in registry.agents.values() {
        if !tab.sees(agent) {
            continue;
        }
        if tab.owner == Some(agent.id) {
            if let Some(page) = &tab.page_session {
                let params = json!({ "sessionId": page, "targetId": tab.target_id });
                agent.event(
                    "Target.detachedFromTarget",
                    params,
                    tab.page_parent.as_deref(),
                );
            }
            if let Some(session) = &tab.tab_session {
                let params =
                    json!({ "sessionId": session, "targetId": tab_target(&tab.target_id) });
                agent.event("Target.detachedFromTarget", params, None);
            }
        }
        if let Some(filter) = &watch.discover {
            if includes(filter, "page") {
                agent.event(
                    "Target.targetDestroyed",
                    json!({ "targetId": tab.target_id }),
                    None,
                );
            }
            if includes(filter, "tab") {
                let params = json!({ "targetId": tab_target(&tab.target_id) });
                agent.event("Target.targetDestroyed", params, None);
            }
        }
    }
}

/// A page in an agent tab opened another tab: the same agent gets it.
pub fn popup(link: &Arc<Link>, message: &Value) {
    let opener = message["openerTabId"].as_i64().unwrap_or_default();
    let (project, owner, opener_target) = {
        let registry = registry();
        let Some(tab) = registry.tabs.get(&opener) else {
            return;
        };
        (tab.project.clone(), tab.owner, tab.target_id.clone())
    };
    let Some(tab) = add(&project, message, owner, Some(opener_target), false) else {
        return;
    };
    let link = link.clone();
    std::thread::spawn(move || match owner.and_then(agent) {
        Some(agent) => offer(&link, &agent, tab),
        None => offer_free(&link, &project, tab),
    });
}

/// Chrome went away: every agent's connection ends, as when a browser quits.
pub fn browser_gone() {
    let mut registry = registry();
    registry.tabs.clear();
    for (agent, _) in registry.agents.values() {
        agent.close();
    }
}
