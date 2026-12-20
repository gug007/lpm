// One agent's DevTools Protocol connection in My Chrome mode. Chrome's
// extension debugger works per tab, so the browser-wide part (Browser.*,
// Target.*) is answered here, in the shape Playwright and Puppeteer expect from
// a real browser endpoint. Page commands go to the extension unchanged, and
// each answer goes straight back to the agent, so a page waiting on a dialog
// never holds up the command that closes it.

use super::bridge::{Link, ReplyTo};
use super::tabs::{self, Agent, Session};
use crate::agentbrowser::wsio::{self, Frame};
use serde_json::{json, Value};
use std::net::TcpStream;
use std::sync::Arc;

enum Step {
    Answer(Result<Value, String>),
    Forward(i64),
}

pub fn run(stream: TcpStream, head: &str, project: &str, link: Arc<Link>) {
    let Ok((mut reader, out)) = wsio::accept(stream, head) else {
        return;
    };
    let agent = tabs::join(project, out.clone());
    while let Some(text) = reader.next() {
        if let Ok(message) = serde_json::from_str::<Value>(&text) {
            handle(&link, &agent, message);
        }
    }
    tabs::leave(&agent, Some(&link));
    let _ = out.send(Frame::Close);
}

fn handle(link: &Link, agent: &Agent, mut message: Value) {
    let method = message["method"].as_str().unwrap_or_default().to_string();
    let params = message["params"].take();
    let session = message["sessionId"].as_str().map(str::to_owned);
    let reply = ReplyTo {
        out: agent.out(),
        id: message["id"].take(),
        session: session.clone(),
    };
    let (tab, child) = match session.as_deref() {
        None => match browser(link, agent, &method, &params) {
            Step::Answer(answer) => return reply.send(answer.map_err(error)),
            Step::Forward(tab) => (tab, None),
        },
        Some(id) => match tabs::session(agent, id) {
            Some(Session::Tab(tab)) => {
                return reply
                    .send(tab_session(link, agent, tab, id, &method, &params).map_err(error));
            }
            Some(Session::Page(tab)) => {
                tabs::remember(tab, &method, &params);
                (tab, None)
            }
            Some(Session::Child(tab)) => (tab, Some(id)),
            None => {
                let missing =
                    json!({ "code": -32001, "message": "Session with given id not found." });
                return reply.send(Err(missing));
            }
        },
    };
    link.forward(tab, child, &method, params, reply);
}

fn error(message: String) -> Value {
    json!({ "code": -32000, "message": message })
}

fn browser(link: &Link, agent: &Agent, method: &str, params: &Value) -> Step {
    let answer = match method {
        "Browser.getVersion" => Ok(json!({
            "protocolVersion": "1.3",
            "product": link.product,
            "revision": "",
            "userAgent": link.user_agent,
            "jsVersion": "",
        })),
        // The person's Chrome stays open; its downloads go where they always do.
        "Browser.close" | "Browser.setDownloadBehavior" | "Target.setRemoteLocations" => Ok(json!({})),
        "Target.getBrowserContexts" => Ok(json!({ "browserContextIds": [] })),
        "Target.setDiscoverTargets" => Ok(discover(link, agent, params)),
        "Target.setAutoAttach" => auto_attach(link, agent, params),
        "Target.getTargets" => Ok(json!({ "targetInfos": tabs::infos(agent, &params["filter"]) })),
        "Target.getTargetInfo" => target_info(link, agent, params),
        "Target.createTarget" => create(link, agent, params),
        "Target.closeTarget" => on_tab(link, agent, params, "close").map(|_| json!({ "success": true })),
        "Target.activateTarget" => on_tab(link, agent, params, "activate").map(|_| json!({})),
        "Target.attachToTarget" => attach(link, agent, params),
        "Target.detachFromTarget" => {
            let session = params["sessionId"].as_str().unwrap_or_default();
            tabs::detach(link, agent, session).map(|_| json!({}))
        }
        "Target.createBrowserContext" | "Target.disposeBrowserContext" => Err(
            "agents use this Chrome profile as it is, signed in as you; they can't open a separate context in it"
                .to_string(),
        ),
        _ => {
            return match tabs::any_attached(agent) {
                Some(tab) => Step::Forward(tab),
                None => Step::Answer(Err(format!("{method} needs a page: open one first"))),
            }
        }
    };
    Step::Answer(answer)
}

/// Commands on a tab target's session, which only exists here (Puppeteer
/// attaches to a tab, then to the page inside it).
fn tab_session(
    link: &Link,
    agent: &Agent,
    tab: i64,
    session: &str,
    method: &str,
    params: &Value,
) -> Result<Value, String> {
    match method {
        "Target.setAutoAttach" => {
            if params["autoAttach"].as_bool() == Some(true) {
                tabs::attach_page(link, agent, tab, Some(session))?;
            }
            Ok(json!({}))
        }
        "Runtime.runIfWaitingForDebugger" => Ok(json!({})),
        "Target.detachFromTarget" => {
            let child = params["sessionId"].as_str().unwrap_or_default();
            tabs::detach(link, agent, child).map(|_| json!({}))
        }
        "Target.getTargetInfo" => tabs::info(tab, true)
            .map(|info| json!({ "targetInfo": info }))
            .ok_or_else(|| "the tab closed".to_string()),
        _ => Err(format!("'{method}' wasn't found")),
    }
}

fn discover(link: &Link, agent: &Agent, params: &Value) -> Value {
    let on = params["discover"].as_bool().unwrap_or(false);
    let filter = params.get("filter").cloned().unwrap_or(Value::Null);
    tabs::set_discover(agent, on.then(|| filter.clone()));
    if on {
        if tabs::includes(&filter, "browser") {
            agent.event(
                "Target.targetCreated",
                json!({ "targetInfo": tabs::browser_info(link) }),
                None,
            );
        }
        for tab in tabs::visible(agent) {
            tabs::announce(agent, tab, &filter);
        }
    }
    json!({})
}

/// The browser attaches the targets already there before it answers.
fn auto_attach(link: &Link, agent: &Agent, params: &Value) -> Result<Value, String> {
    let on = params["autoAttach"].as_bool().unwrap_or(false);
    if on && params["flatten"].as_bool() != Some(true) {
        return Err("lpm's agent browser supports flat sessions only (flatten: true)".into());
    }
    let filter = params.get("filter").cloned().unwrap_or(Value::Null);
    tabs::set_auto_attach(agent, on.then(|| filter.clone()));
    if on {
        for tab in tabs::unattached(agent) {
            if tabs::includes(&filter, "tab") {
                let _ = tabs::attach_tab(agent, tab);
            } else if tabs::includes(&filter, "page") {
                let _ = tabs::attach_page(link, agent, tab, None);
            }
        }
    }
    Ok(json!({}))
}

fn target_info(link: &Link, agent: &Agent, params: &Value) -> Result<Value, String> {
    let Some(target) = params["targetId"].as_str() else {
        return Ok(json!({ "targetInfo": tabs::browser_info(link) }));
    };
    if target == link.browser_id {
        return Ok(json!({ "targetInfo": tabs::browser_info(link) }));
    }
    let (tab, as_tab) = tabs::find(agent, target).ok_or("No target with given id found")?;
    let info = tabs::info(tab, as_tab).ok_or("No target with given id found")?;
    Ok(json!({ "targetInfo": info }))
}

/// A new tab in the project's window, with the debugger on and belonging to
/// this agent from the start.
fn create(link: &Link, agent: &Agent, params: &Value) -> Result<Value, String> {
    let url = params["url"]
        .as_str()
        .filter(|url| !url.is_empty())
        .unwrap_or("about:blank");
    let lower = url.to_ascii_lowercase();
    if !(lower == "about:blank" || lower.starts_with("http://") || lower.starts_with("https://")) {
        return Err(format!("agents open web pages only, not {url}"));
    }
    let request = json!({ "url": url, "group": super::group(&agent.project), "attach": true, "focus": false });
    let info = link.call("open", request)?;
    let tab = tabs::add(&agent.project, &info, Some(agent.id), None, true)
        .ok_or("Chrome didn't open the tab")?;
    tabs::offer(link, agent, tab);
    Ok(json!({ "targetId": info["targetId"] }))
}

fn on_tab(link: &Link, agent: &Agent, params: &Value, action: &str) -> Result<Value, String> {
    let target = params["targetId"].as_str().unwrap_or_default();
    let (tab, _) = tabs::find(agent, target).ok_or("No target with given id found")?;
    link.call(action, json!({ "tabId": tab }))
}

fn attach(link: &Link, agent: &Agent, params: &Value) -> Result<Value, String> {
    if params["flatten"].as_bool() != Some(true) {
        return Err("lpm's agent browser supports flat sessions only (flatten: true)".into());
    }
    let target = params["targetId"].as_str().unwrap_or_default();
    let (tab, as_tab) = tabs::find(agent, target).ok_or("No target with given id found")?;
    let session = if as_tab {
        tabs::attach_tab(agent, tab)?
    } else {
        tabs::attach_page(link, agent, tab, None)?
    };
    Ok(json!({ "sessionId": session }))
}
