// While the person signs in themselves in the agent browser, lpm notes the
// username and password they send, so it can offer to save them for agents
// afterwards, and the sites the tab goes through, to see a sign-in through
// Google and the like. Nothing is kept unless they choose to save it.
use crate::agentbrowser::Tab;
use serde_json::{json, Value};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::thread::JoinHandle;
use std::time::Duration;
use zeroize::Zeroizing;

const BINDING: &str = "__lpmSaw";
const LISTEN: Duration = Duration::from_millis(400);
const MOST_SITES: usize = 64;

const WATCH: &str = r#"(() => {
  if (window.__lpmWatching) return;
  window.__lpmWatching = true;
  const tell = (kind, value) => {
    try { window.__lpmSaw(JSON.stringify({ kind, value, host: location.host })); } catch (e) {}
  };
  const auto = (el) => (el.getAttribute("autocomplete") || "").toLowerCase();
  const words = (el) => [el.name, el.id, el.getAttribute("aria-label"), el.placeholder].join(" ");
  const user = (el) =>
    ["text", "email", "tel", ""].includes(el.type) &&
    (/username|email/.test(auto(el)) || el.type === "email" || /user|email|e-mail|login|account|identifier/i.test(words(el)));
  const note = (from) => {
    const root = (from && from.closest && from.closest("form")) || document;
    for (const el of root.querySelectorAll("input")) {
      if (!el.value) continue;
      if (el.type === "password" && !auto(el).includes("new-password")) tell("pass", el.value);
      else if (user(el)) tell("user", el.value);
    }
  };
  document.addEventListener("submit", (e) => note(e.target), true);
  document.addEventListener("keydown", (e) => { if (e.key === "Enter") note(e.target); }, true);
  document.addEventListener("click", (e) => {
    const button = e.target.closest && e.target.closest('button, input[type="submit"], [role="button"]');
    if (button) note(button);
  }, true);
})()"#;

/// What the person signed in with: the host of the form, and what they typed.
#[derive(Default)]
pub struct Seen {
    pub host: String,
    pub username: String,
    pub password: Zeroizing<String>,
    /// The sites the tab went through, in order.
    pub went: Vec<String>,
}

pub struct Watch {
    stop: Arc<AtomicBool>,
    seen: Arc<Mutex<Seen>>,
    thread: Option<JoinHandle<()>>,
}

/// Start noting what the person sends from `tab`.
pub fn watch(mut tab: Box<dyn Tab>) -> Watch {
    let stop = Arc::new(AtomicBool::new(false));
    let seen = Arc::new(Mutex::new(Seen::default()));
    let ready = tab.call("Page.enable", json!({})).is_ok()
        && tab.call("Runtime.enable", json!({})).is_ok()
        && tab
            .call("Runtime.addBinding", json!({ "name": BINDING }))
            .is_ok()
        && tab
            .call(
                "Page.addScriptToEvaluateOnNewDocument",
                json!({ "source": WATCH }),
            )
            .is_ok();
    let _ = tab.call("Runtime.evaluate", json!({ "expression": WATCH }));
    let thread = ready.then(|| {
        let (stop, seen) = (stop.clone(), seen.clone());
        std::thread::spawn(move || {
            while !stop.load(Ordering::Relaxed) {
                for event in tab.events(LISTEN) {
                    note(&seen, &event);
                }
            }
        })
    });
    Watch { stop, seen, thread }
}

fn note(seen: &Mutex<Seen>, event: &Value) {
    if event["method"] == "Page.frameNavigated" {
        went_to(seen, &event["params"]["frame"]);
        return;
    }
    if event["method"] != "Runtime.bindingCalled" || event["params"]["name"] != BINDING {
        return;
    }
    let Ok(said) =
        serde_json::from_str::<Value>(event["params"]["payload"].as_str().unwrap_or_default())
    else {
        return;
    };
    let value = said["value"].as_str().unwrap_or_default();
    if value.is_empty() || value.len() > 512 {
        return;
    }
    let mut seen = seen.lock().unwrap_or_else(|e| e.into_inner());
    let host = said["host"]
        .as_str()
        .unwrap_or_default()
        .to_ascii_lowercase();
    match said["kind"].as_str() {
        Some("pass") => {
            seen.password = Zeroizing::new(value.to_string());
            seen.host = host;
        }
        Some("user") => {
            seen.username = value.trim().to_string();
            if seen.host.is_empty() {
                seen.host = host;
            }
        }
        _ => {}
    }
}

fn went_to(seen: &Mutex<Seen>, frame: &Value) {
    let url = frame["url"].as_str().unwrap_or_default();
    let web = url.starts_with("https://") || url.starts_with("http://");
    if frame.get("parentId").is_some() || !web {
        return;
    }
    let host = crate::signin::site_of(url);
    let mut seen = seen.lock().unwrap_or_else(|e| e.into_inner());
    if seen.went.last() != Some(&host) && seen.went.len() < MOST_SITES {
        seen.went.push(host);
    }
}

impl Watch {
    /// Stop watching, leaving the tab open, and hand over what was seen.
    pub fn finish(mut self) -> Seen {
        self.stop.store(true, Ordering::Relaxed);
        if let Some(thread) = self.thread.take() {
            let _ = thread.join();
        }
        std::mem::take(&mut *self.seen.lock().unwrap_or_else(|e| e.into_inner()))
    }
}

impl Drop for Watch {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::Relaxed);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn called(payload: Value) -> Value {
        json!({ "method": "Runtime.bindingCalled", "params": { "name": BINDING, "payload": payload.to_string() } })
    }

    #[test]
    fn keeps_the_last_username_and_password_sent() {
        let seen = Mutex::new(Seen::default());
        note(
            &seen,
            &called(json!({ "kind": "user", "value": " dev@acme.dev ", "host": "Auth.acme.dev" })),
        );
        note(
            &seen,
            &called(json!({ "kind": "pass", "value": "wrong", "host": "auth.acme.dev" })),
        );
        note(
            &seen,
            &called(json!({ "kind": "pass", "value": "right-one", "host": "auth.acme.dev" })),
        );
        note(
            &seen,
            &json!({ "method": "Runtime.bindingCalled", "params": { "name": "other", "payload": "{}" } }),
        );
        let seen = seen.into_inner().unwrap();
        assert_eq!(seen.username, "dev@acme.dev");
        assert_eq!(seen.password.as_str(), "right-one");
        assert_eq!(seen.host, "auth.acme.dev");
    }

    #[test]
    fn notes_the_sites_the_tab_went_through() {
        let seen = Mutex::new(Seen::default());
        let went = |url: &str, parent: Option<&str>| {
            let mut frame = json!({ "url": url });
            if let Some(parent) = parent {
                frame["parentId"] = parent.into();
            }
            json!({ "method": "Page.frameNavigated", "params": { "frame": frame } })
        };
        for event in [
            went("https://app.acme.dev/login", None),
            went("https://accounts.google.com/o/oauth2/v2/auth?x=1", None),
            went("https://accounts.google.com/signin/v2", None),
            went("https://ads.example/frame", Some("main")),
            went("about:blank", None),
            went("https://app.acme.dev/home", None),
        ] {
            note(&seen, &event);
        }
        assert_eq!(
            seen.into_inner().unwrap().went,
            ["app.acme.dev", "accounts.google.com", "app.acme.dev"]
        );
    }
}
