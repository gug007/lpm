// Chrome cuts an extension's debugger off a tab when another extension puts a
// frame of its own in the page, as a password manager's fill menu does, and the
// lpm extension attaches again at once. The new debugger session starts with
// nothing switched on, so lpm remembers what the tab's agent switched on in its
// page session and switches it on again.

use super::super::bridge::Link;
use super::{registry, Registry};
use serde_json::{json, Value};
use std::sync::Arc;

/// Settings switched on by name alone; Emulation's `set…` ones are too.
const SETTINGS: [&str; 10] = [
    "Page.setLifecycleEventsEnabled",
    "Page.setBypassCSP",
    "Page.setInterceptFileChooserDialog",
    "Network.setExtraHTTPHeaders",
    "Network.setUserAgentOverride",
    "Network.setCacheDisabled",
    "Network.setBypassServiceWorker",
    "Runtime.setAsyncCallStackDepth",
    "Security.setIgnoreCertificateErrors",
    "Target.setAutoAttach",
];

/// What an agent switched on in a tab's page session, oldest first, each under
/// the key that a later command replaces or switches off.
#[derive(Default)]
pub(super) struct Sticky(Vec<(String, String, Value)>);

enum Setting {
    On(String),
    Off(String),
}

fn setting(method: &str, params: &Value) -> Option<Setting> {
    let (domain, command) = method.split_once('.')?;
    match command {
        "enable" => return Some(Setting::On(method.into())),
        "disable" => return Some(Setting::Off(format!("{domain}.enable"))),
        _ => {}
    }
    if let Some(what) = command
        .strip_prefix("clear")
        .filter(|_| domain == "Emulation")
    {
        return Some(Setting::Off(format!("Emulation.set{what}")));
    }
    let name = &params["name"];
    match method {
        "Runtime.addBinding" => Some(Setting::On(format!("{method} {name}"))),
        "Runtime.removeBinding" => Some(Setting::Off(format!("Runtime.addBinding {name}"))),
        "Page.addScriptToEvaluateOnNewDocument" => Some(Setting::On(format!("{method} {params}"))),
        _ if (domain == "Emulation" && command.starts_with("set"))
            || SETTINGS.contains(&method) =>
        {
            Some(Setting::On(method.into()))
        }
        _ => None,
    }
}

/// Note a command an agent sent the page session of `tab`.
pub fn remember(tab: i64, method: &str, params: &Value) {
    let Some(setting) = setting(method, params) else {
        return;
    };
    let mut registry = registry();
    let Some(tab) = registry.tabs.get_mut(&tab) else {
        return;
    };
    let Sticky(on) = &mut tab.sticky;
    match setting {
        Setting::On(key) => {
            on.retain(|(k, ..)| *k != key);
            on.push((key, method.to_string(), params.clone()));
        }
        Setting::Off(key) => on.retain(|(k, ..)| *k != key),
    }
}

/// The extension attached to `tab` again: the frames and workers its agent had
/// sessions with went with the old debugger, and its settings come back.
pub fn reattached(link: &Arc<Link>, tab: i64) {
    let replay: Vec<(String, Value)> = {
        let mut registry = registry();
        let Registry { tabs, agents } = &mut *registry;
        let Some(tab) = tabs.get_mut(&tab) else {
            return;
        };
        let children: Vec<String> = tab.children.drain().collect();
        let Sticky(on) = &tab.sticky;
        let agent = tab.owner.and_then(|owner| agents.get(&owner));
        if let (Some((agent, _)), Some(page)) = (agent, tab.page_session.as_deref()) {
            for child in children {
                agent.event(
                    "Target.detachedFromTarget",
                    json!({ "sessionId": child }),
                    Some(page),
                );
            }
            if on.iter().any(|(key, ..)| key == "Runtime.enable") {
                agent.event("Runtime.executionContextsCleared", json!({}), Some(page));
            }
        }
        on.iter()
            .map(|(_, method, params)| (method.clone(), params.clone()))
            .collect()
    };
    if replay.is_empty() {
        return;
    }
    let link = link.clone();
    std::thread::spawn(move || {
        for (method, params) in replay {
            let ask = json!({ "tabId": tab, "method": method, "params": params });
            let _ = link.call("cdp", ask);
        }
    });
}

#[cfg(test)]
mod tests {
    use super::{setting, Setting};
    use serde_json::json;

    fn key(method: &str) -> Option<String> {
        match setting(method, &json!({ "name": "lpm" }))? {
            Setting::On(key) => Some(format!("on {key}")),
            Setting::Off(key) => Some(format!("off {key}")),
        }
    }

    #[test]
    fn knows_what_an_agent_switches_on_and_off() {
        assert_eq!(key("Page.enable").as_deref(), Some("on Page.enable"));
        assert_eq!(
            key("Network.disable").as_deref(),
            Some("off Network.enable")
        );
        assert_eq!(
            key("Emulation.clearDeviceMetricsOverride").as_deref(),
            Some("off Emulation.setDeviceMetricsOverride")
        );
        assert_eq!(
            key("Emulation.setTimezoneOverride").as_deref(),
            Some("on Emulation.setTimezoneOverride")
        );
        assert_eq!(
            key("Runtime.removeBinding").as_deref(),
            Some("off Runtime.addBinding \"lpm\"")
        );
        assert_eq!(
            key("Target.setAutoAttach").as_deref(),
            Some("on Target.setAutoAttach")
        );
        assert_eq!(key("Runtime.evaluate"), None);
        assert_eq!(key("Input.insertText"), None);
    }
}
