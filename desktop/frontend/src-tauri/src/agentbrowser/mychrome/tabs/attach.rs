// Attaching an agent to a tab: its page session (with the debugger started on
// the tab when nobody had it), Puppeteer's tab session above that, and letting go.

use super::super::bridge::Link;
use super::{includes, new_session, registry, tab_target, Agent};
use serde_json::{json, Value};
use std::sync::Arc;

/// Attach the agent to the tab's page, starting the debugger on it if needed.
/// `parent` is the tab session it's attached under, if any.
pub fn attach_page(
    link: &Link,
    agent: &Agent,
    tab: i64,
    parent: Option<&str>,
) -> Result<String, String> {
    let needs_debugger = {
        let mut registry = registry();
        let tab = registry
            .tabs
            .get_mut(&tab)
            .filter(|tab| tab.sees(agent))
            .ok_or("No target with given id found")?;
        if let Some(session) = &tab.page_session {
            return Ok(session.clone());
        }
        tab.owner = Some(agent.id);
        !tab.attached
    };
    if needs_debugger {
        let info = link.call("attach", json!({ "tabId": tab }))?;
        let mut registry = registry();
        if let Some(tab) = registry.tabs.get_mut(&tab) {
            tab.attached = true;
            tab.url = info["url"].as_str().unwrap_or(&tab.url).to_string();
            tab.title = info["title"].as_str().unwrap_or(&tab.title).to_string();
        }
    }
    let mut registry = registry();
    let tab = registry
        .tabs
        .get_mut(&tab)
        .filter(|tab| tab.owner == Some(agent.id))
        .ok_or("the tab closed")?;
    let session = new_session();
    tab.page_session = Some(session.clone());
    tab.page_parent = parent.map(str::to_owned);
    let params =
        json!({ "sessionId": session, "targetInfo": tab.page_info(), "waitingForDebugger": false });
    agent.event("Target.attachedToTarget", params, parent);
    Ok(session)
}

pub fn attach_tab(agent: &Agent, tab: i64) -> Result<String, String> {
    let mut registry = registry();
    let tab = registry
        .tabs
        .get_mut(&tab)
        .filter(|tab| tab.sees(agent))
        .ok_or("No target with given id found")?;
    if let Some(session) = &tab.tab_session {
        return Ok(session.clone());
    }
    tab.owner = Some(agent.id);
    let session = new_session();
    tab.tab_session = Some(session.clone());
    let params =
        json!({ "sessionId": session, "targetInfo": tab.tab_info(), "waitingForDebugger": false });
    agent.event("Target.attachedToTarget", params, None);
    Ok(session)
}

/// Target.detachFromTarget: the agent lets go of a page or tab session, and of
/// the tab once it holds nothing on it.
pub fn detach(link: &Link, agent: &Agent, session: &str) -> Result<(), String> {
    let free_tab = {
        let mut registry = registry();
        let (id, tab) = registry
            .tabs
            .iter_mut()
            .find(|(_, tab)| {
                tab.owner == Some(agent.id)
                    && (tab.page_session.as_deref() == Some(session)
                        || tab.tab_session.as_deref() == Some(session))
            })
            .ok_or("No session with given id")?;
        let whole_tab = tab.tab_session.as_deref() == Some(session);
        if whole_tab || tab.page_session.as_deref() == Some(session) {
            if let Some(page) = tab.page_session.take() {
                let params = json!({ "sessionId": page, "targetId": tab.target_id });
                agent.event(
                    "Target.detachedFromTarget",
                    params,
                    tab.page_parent.take().as_deref(),
                );
            }
        }
        if whole_tab {
            tab.tab_session = None;
            let params = json!({ "sessionId": session, "targetId": tab_target(&tab.target_id) });
            agent.event("Target.detachedFromTarget", params, None);
        }
        if tab.page_session.is_none() && tab.tab_session.is_none() {
            tab.owner = None;
            tab.children.clear();
            std::mem::take(&mut tab.attached).then_some(*id)
        } else {
            None
        }
    };
    if let Some(tab) = free_tab {
        link.notify("detach", json!({ "tabId": tab }));
    }
    Ok(())
}

/// Tell the agent about a tab it can now see, and attach it if it asked to be
/// attached to new targets.
pub fn offer(link: &Link, agent: &Agent, tab: i64) {
    let watch = {
        let registry = registry();
        registry
            .agents
            .get(&agent.id)
            .map(|(_, watch)| watch.clone())
    };
    let Some(watch) = watch else {
        return;
    };
    if let Some(filter) = &watch.discover {
        announce(agent, tab, filter);
    }
    let Some(filter) = watch.auto_attach else {
        return;
    };
    if includes(&filter, "tab") {
        let _ = attach_tab(agent, tab);
    } else if includes(&filter, "page") {
        let _ = attach_page(link, agent, tab, None);
    }
}

/// A tab no agent has yet: the first of the project's agents watching for new
/// targets gets it.
pub fn offer_free(link: &Link, project: &str, tab: i64) {
    let agents: Vec<Arc<Agent>> = {
        let registry = registry();
        let mut agents: Vec<_> = registry
            .agents
            .values()
            .filter(|(agent, watch)| agent.project == project && watch.auto_attach.is_some())
            .map(|(agent, _)| agent.clone())
            .collect();
        agents.sort_by_key(|agent| agent.id);
        agents
    };
    if let Some(agent) = agents.first() {
        offer(link, agent, tab);
    }
}

pub fn announce(agent: &Agent, tab: i64, filter: &Value) {
    let registry = registry();
    let Some(tab) = registry.tabs.get(&tab) else {
        return;
    };
    if includes(filter, "tab") {
        agent.event(
            "Target.targetCreated",
            json!({ "targetInfo": tab.tab_info() }),
            None,
        );
    }
    if includes(filter, "page") {
        agent.event(
            "Target.targetCreated",
            json!({ "targetInfo": tab.page_info() }),
            None,
        );
    }
}
