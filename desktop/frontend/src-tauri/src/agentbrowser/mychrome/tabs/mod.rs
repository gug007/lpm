// The tabs lpm opened in the person's Chrome for each project's agents, and the
// agents connected to them. A tab belongs to one agent at a time: the one that
// opened it, or the first to attach once its last agent has gone, so two agents
// in a project never drive the same page. Each agent sees a tab as a page target
// (and, for Puppeteer, the tab target above it); Chrome's own sessions for
// frames and workers inside pass through under their own ids.

use super::bridge::Link;
use crate::agentbrowser::wsio::{Frame, Out};
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard};

mod attach;
mod events;
mod resume;

pub use attach::{announce, attach_page, attach_tab, detach, offer, offer_free};
pub use events::{browser_gone, chrome_event, closed, popup};
pub use resume::{reattached, remember};

/// The browser context every target reports: the profile's own.
const CONTEXT: &str = "LPM0MYCHROME0DEFAULT0CONTEXT0000";

pub struct Agent {
    pub id: u64,
    pub project: String,
    out: Out,
}

impl Agent {
    pub fn out(&self) -> Out {
        self.out.clone()
    }

    pub fn event(&self, method: &str, params: Value, session: Option<&str>) {
        let mut message = json!({ "method": method, "params": params });
        if let Some(session) = session {
            message["sessionId"] = session.into();
        }
        let _ = self.out.send(Frame::Text(message.to_string()));
    }

    fn close(&self) {
        let _ = self.out.send(Frame::Close);
    }
}

/// Target filters from Target.setDiscoverTargets and Target.setAutoAttach,
/// Some while each is on.
#[derive(Clone, Default)]
struct Watch {
    discover: Option<Value>,
    auto_attach: Option<Value>,
}

struct Tab {
    project: String,
    target_id: String,
    url: String,
    title: String,
    opener: Option<String>,
    owner: Option<u64>,
    attached: bool,
    page_session: Option<String>,
    /// The tab session the page session was attached under (Puppeteer).
    page_parent: Option<String>,
    tab_session: Option<String>,
    children: HashSet<String>,
    sticky: resume::Sticky,
}

#[derive(Clone, Copy)]
pub enum Session {
    Tab(i64),
    Page(i64),
    Child(i64),
}

#[derive(Default)]
struct Registry {
    tabs: HashMap<i64, Tab>,
    agents: HashMap<u64, (Arc<Agent>, Watch)>,
}

static REGISTRY: Mutex<Option<Registry>> = Mutex::new(None);
static NEXT_AGENT: AtomicU64 = AtomicU64::new(1);

struct Guard(MutexGuard<'static, Option<Registry>>);

impl std::ops::Deref for Guard {
    type Target = Registry;
    fn deref(&self) -> &Registry {
        self.0.as_ref().unwrap()
    }
}

impl std::ops::DerefMut for Guard {
    fn deref_mut(&mut self) -> &mut Registry {
        self.0.as_mut().unwrap()
    }
}

fn registry() -> Guard {
    let mut guard = REGISTRY.lock().unwrap_or_else(|e| e.into_inner());
    guard.get_or_insert_with(Registry::default);
    Guard(guard)
}

/// Whether a target of `kind` passes a CDP TargetFilter: the first entry that
/// matches decides, and no filter means everything but browser and tab targets.
pub fn includes(filter: &Value, kind: &str) -> bool {
    let fallback =
        json!([{ "type": "browser", "exclude": true }, { "type": "tab", "exclude": true }, {}]);
    let entries = filter.as_array().or(fallback.as_array()).unwrap();
    entries
        .iter()
        .find(|entry| entry["type"].as_str().is_none_or(|t| t == kind))
        .is_some_and(|entry| !entry["exclude"].as_bool().unwrap_or(false))
}

fn new_session() -> String {
    uuid::Uuid::new_v4().simple().to_string().to_uppercase()
}

fn tab_target(page_target: &str) -> String {
    format!("{page_target}0TAB")
}

impl Tab {
    fn page_info(&self) -> Value {
        let mut info = json!({
            "targetId": self.target_id,
            "type": "page",
            "title": self.title,
            "url": self.url,
            "attached": self.owner.is_some(),
            "canAccessOpener": false,
            "browserContextId": CONTEXT,
        });
        if let Some(opener) = &self.opener {
            info["openerId"] = opener.as_str().into();
        }
        info
    }

    fn tab_info(&self) -> Value {
        let mut info = self.page_info();
        info["targetId"] = tab_target(&self.target_id).into();
        info["type"] = "tab".into();
        info
    }

    fn sees(&self, agent: &Agent) -> bool {
        self.project == agent.project && self.owner.is_none_or(|owner| owner == agent.id)
    }
}

pub fn browser_info(link: &Link) -> Value {
    json!({
        "targetId": link.browser_id,
        "type": "browser",
        "title": "",
        "url": "",
        "attached": true,
        "canAccessOpener": false,
    })
}

pub fn join(project: &str, out: Out) -> Arc<Agent> {
    let agent = Arc::new(Agent {
        id: NEXT_AGENT.fetch_add(1, Ordering::Relaxed),
        project: project.to_string(),
        out,
    });
    registry()
        .agents
        .insert(agent.id, (agent.clone(), Watch::default()));
    agent
}

/// The agent is gone: its tabs stay open, free for the project's next agent,
/// with the debugger off them so the next one starts from a clean session.
pub fn leave(agent: &Agent, link: Option<&Link>) {
    let mut freed = Vec::new();
    {
        let mut registry = registry();
        registry.agents.remove(&agent.id);
        for (id, tab) in registry.tabs.iter_mut() {
            if tab.owner == Some(agent.id) {
                tab.owner = None;
                tab.page_session = None;
                tab.page_parent = None;
                tab.tab_session = None;
                tab.children.clear();
                if std::mem::take(&mut tab.attached) {
                    freed.push(*id);
                }
            }
        }
    }
    if let Some(link) = link {
        for tab in freed {
            link.notify("detach", json!({ "tabId": tab }));
        }
    }
}

pub fn set_discover(agent: &Agent, filter: Option<Value>) {
    if let Some((_, watch)) = registry().agents.get_mut(&agent.id) {
        watch.discover = filter;
    }
}

pub fn set_auto_attach(agent: &Agent, filter: Option<Value>) {
    if let Some((_, watch)) = registry().agents.get_mut(&agent.id) {
        watch.auto_attach = filter;
    }
}

/// Tabs this agent may use and hasn't attached to yet.
pub fn unattached(agent: &Agent) -> Vec<i64> {
    let registry = registry();
    let mut tabs: Vec<i64> = registry
        .tabs
        .iter()
        .filter(|(_, tab)| {
            tab.sees(agent) && tab.page_session.is_none() && tab.tab_session.is_none()
        })
        .map(|(id, _)| *id)
        .collect();
    tabs.sort_unstable();
    tabs
}

pub fn visible(agent: &Agent) -> Vec<i64> {
    let registry = registry();
    let mut tabs: Vec<i64> = registry
        .tabs
        .iter()
        .filter(|(_, tab)| tab.sees(agent))
        .map(|(id, _)| *id)
        .collect();
    tabs.sort_unstable();
    tabs
}

pub fn infos(agent: &Agent, filter: &Value) -> Vec<Value> {
    let registry = registry();
    let mut infos = Vec::new();
    for tab in registry.tabs.values().filter(|tab| tab.sees(agent)) {
        if includes(filter, "tab") {
            infos.push(tab.tab_info());
        }
        if includes(filter, "page") {
            infos.push(tab.page_info());
        }
    }
    infos
}

/// A target this agent may use, by id: its tab, and whether it's the tab target.
pub fn find(agent: &Agent, target_id: &str) -> Option<(i64, bool)> {
    let registry = registry();
    registry.tabs.iter().find_map(|(id, tab)| {
        if !tab.sees(agent) {
            return None;
        }
        if tab.target_id == target_id {
            Some((*id, false))
        } else {
            (tab_target(&tab.target_id) == target_id).then_some((*id, true))
        }
    })
}

pub fn info(tab: i64, as_tab: bool) -> Option<Value> {
    let registry = registry();
    let tab = registry.tabs.get(&tab)?;
    Some(if as_tab {
        tab.tab_info()
    } else {
        tab.page_info()
    })
}

/// What an agent's session id stands for.
pub fn session(agent: &Agent, session: &str) -> Option<Session> {
    let registry = registry();
    registry.tabs.iter().find_map(|(id, tab)| {
        if tab.owner != Some(agent.id) {
            None
        } else if tab.page_session.as_deref() == Some(session) {
            Some(Session::Page(*id))
        } else if tab.tab_session.as_deref() == Some(session) {
            Some(Session::Tab(*id))
        } else {
            tab.children
                .contains(session)
                .then_some(Session::Child(*id))
        }
    })
}

/// A tab of the agent's with the debugger on, for browser-wide commands
/// (cookies, storage) Chrome only takes through a tab.
pub fn any_attached(agent: &Agent) -> Option<i64> {
    let registry = registry();
    let mut tabs = registry
        .tabs
        .iter()
        .filter(|(_, tab)| tab.owner == Some(agent.id) && tab.attached);
    tabs.next().map(|(id, _)| *id)
}

/// A tab Chrome just opened for `project`: `info` is the extension's
/// `{ tabId, targetId, url, title }`.
pub fn add(
    project: &str,
    info: &Value,
    owner: Option<u64>,
    opener: Option<String>,
    attached: bool,
) -> Option<i64> {
    let id = info["tabId"].as_i64()?;
    let text = |key: &str| info[key].as_str().unwrap_or_default().to_string();
    registry().tabs.insert(
        id,
        Tab {
            project: project.to_string(),
            target_id: text("targetId"),
            url: text("url"),
            title: text("title"),
            opener,
            owner,
            attached,
            page_session: None,
            page_parent: None,
            tab_session: None,
            children: HashSet::new(),
            sticky: Default::default(),
        },
    );
    Some(id)
}

pub fn agent(id: u64) -> Option<Arc<Agent>> {
    registry().agents.get(&id).map(|(agent, _)| agent.clone())
}

/// End the project's agents' connections, as `lpm browser stop` or leaving My
/// Chrome mode does. Returns the project's tabs.
pub fn drop_project(project: &str) -> Vec<i64> {
    let registry = registry();
    for (agent, _) in registry.agents.values() {
        if agent.project == project {
            agent.close();
        }
    }
    registry
        .tabs
        .iter()
        .filter(|(_, tab)| tab.project == project)
        .map(|(id, _)| *id)
        .collect()
}

/// /json/list: the project's agent tabs.
pub fn listing(project: &str) -> Value {
    let registry = registry();
    let pages: Vec<Value> = registry
        .tabs
        .values()
        .filter(|tab| tab.project == project)
        .map(|tab| {
            json!({
                "description": "",
                "id": tab.target_id,
                "title": tab.title,
                "type": "page",
                "url": tab.url,
            })
        })
        .collect();
    Value::Array(pages)
}

#[cfg(test)]
mod tests {
    use super::includes;
    use serde_json::{json, Value};

    #[test]
    fn filters_targets_the_way_chrome_does() {
        assert!(includes(&Value::Null, "page"));
        assert!(!includes(&Value::Null, "tab"));
        assert!(!includes(&Value::Null, "browser"));
        let puppeteer_attach = json!([{ "type": "page", "exclude": true }, {}]);
        assert!(!includes(&puppeteer_attach, "page"));
        assert!(includes(&puppeteer_attach, "tab"));
        assert!(includes(&json!([{}]), "tab"));
        assert!(!includes(&json!([]), "page"));
    }
}
