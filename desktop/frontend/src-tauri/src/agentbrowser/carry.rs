// What a sign-in leaves in a browser, moved from lpm's private browser to the
// agents': the cookies that changed, and what the page it ended on keeps in
// local storage and IndexedDB, where some sites hold their session instead.

use super::lpmtab::{evaluate, settled, Tab};
use super::reach::{Reach, ANSWER_WAIT};
use base64::engine::general_purpose::STANDARD as B64;
use base64::Engine;
use serde_json::{json, Map, Value};
use std::time::{Duration, Instant};

const PAGE_WAIT: Duration = Duration::from_secs(10);
const READ: &str = include_str!("carry_read.js");
const WRITE: &str = include_str!("carry_write.js");
/// What tells one cookie from another.
const NAMED_BY: [&str; 4] = ["name", "domain", "path", "partitionKey"];
/// The parts of a cookie Chrome takes back as it gave them.
const KEPT: [&str; 11] = [
    "name",
    "value",
    "domain",
    "path",
    "secure",
    "httpOnly",
    "sameSite",
    "priority",
    "sourceScheme",
    "sourcePort",
    "partitionKey",
];
/// Long past, which is how a cookie is taken away.
const EXPIRED: i64 = 1;

pub struct Cookies(Vec<Value>);

pub fn cookies(browser: &Reach) -> Result<Cookies, String> {
    let mut all = browser.call("Storage.getCookies", json!({}), ANSWER_WAIT)?;
    Ok(Cookies(match all["cookies"].take() {
        Value::Array(all) => all.iter().map(settable).collect(),
        _ => Vec::new(),
    }))
}

/// A cookie as Chrome sets one, from a cookie as it lists one.
fn settable(cookie: &Value) -> Value {
    let mut kept: Map<String, Value> = KEPT
        .iter()
        .filter_map(|key| Some((key.to_string(), cookie.get(*key)?.clone())))
        .collect();
    if cookie["session"] != true {
        kept.insert("expires".into(), cookie["expires"].clone());
    }
    kept.into()
}

impl Cookies {
    /// The cookies that are new or different since `before`, and the ones gone
    /// since, as already expired.
    pub fn since(self, before: &Cookies) -> Cookies {
        let same = |a: &Value, b: &Value| NAMED_BY.iter().all(|key| a.get(key) == b.get(key));
        let gone: Vec<Value> = before
            .0
            .iter()
            .filter(|old| !self.0.iter().any(|now| same(old, now)))
            .map(|old| {
                let mut old = old.clone();
                old["expires"] = json!(EXPIRED);
                old
            })
            .collect();
        let changed = self.0.into_iter().filter(|now| !before.0.contains(now));
        Cookies(changed.chain(gone).collect())
    }
}

/// Chrome refuses the lot when it doesn't like one, and then each goes alone.
pub fn put_cookies(browser: &Reach, cookies: &Cookies) -> Result<(), String> {
    if cookies.0.is_empty() {
        return Ok(());
    }
    let set = |cookies: &[Value]| {
        browser.call(
            "Storage.setCookies",
            json!({ "cookies": cookies }),
            ANSWER_WAIT,
        )
    };
    if set(&cookies.0).is_ok() {
        return Ok(());
    }
    let taken = cookies
        .0
        .iter()
        .filter(|cookie| set(std::slice::from_ref(*cookie)).is_ok())
        .count();
    if taken == 0 {
        return Err("the browser didn't take the site's cookies".into());
    }
    Ok(())
}

/// The web address of the page in `tab`.
pub fn address(tab: &mut dyn Tab) -> Option<String> {
    let href = evaluate(tab, "location.href").ok()?.as_str()?.to_string();
    let web = href.starts_with("https://") || href.starts_with("http://");
    web.then_some(href)
}

/// What a page keeps on the computer besides cookies.
pub struct Storage {
    origin: String,
    kept: Value,
}

pub fn storage(tab: &mut dyn Tab) -> Storage {
    let origin = evaluate(tab, "location.origin")
        .ok()
        .and_then(|o| o.as_str().map(str::to_owned))
        .unwrap_or_default();
    let kept = settled(tab, &format!("({})()", READ.trim())).unwrap_or_default();
    Storage { origin, kept }
}

impl Storage {
    fn is_empty(&self) -> bool {
        let none = |key: &str| {
            self.kept[key]
                .as_array()
                .is_none_or(|entries| entries.is_empty())
        };
        none("local") && none("databases")
    }
}

/// Empty what the site of `storage` keeps in the browser of `tab`, cookies aside.
pub fn clear_storage(tab: &mut dyn Tab, storage: &Storage) {
    let _ = tab.call(
        "Storage.clearDataForOrigin",
        json!({
            "origin": storage.origin,
            "storageTypes": "local_storage,indexeddb,cache_storage,service_workers",
        }),
    );
}

/// Keep `storage` for its site in the browser of `tab`, from a blank page of
/// that site's that Chrome is handed instead of asking the site for it. What
/// doesn't take shows when the site is opened next.
pub fn put_storage(tab: &mut dyn Tab, storage: &Storage) {
    if storage.is_empty() || blank_page(tab, &storage.origin).is_none() {
        return;
    }
    let _ = settled(tab, &format!("({})({})", WRITE.trim(), storage.kept));
}

fn blank_page(tab: &mut dyn Tab, origin: &str) -> Option<()> {
    tab.call("Network.enable", json!({})).ok()?;
    tab.call("Network.setBypassServiceWorker", json!({ "bypass": true }))
        .ok()?;
    tab.call(
        "Fetch.enable",
        json!({ "patterns": [{ "urlPattern": "*", "resourceType": "Document" }] }),
    )
    .ok()?;
    let _ = evaluate(tab, &format!("void (location.href = {})", json!(origin)));
    let deadline = Instant::now() + PAGE_WAIT;
    let mut arrived = None;
    while arrived.is_none() && Instant::now() < deadline {
        for event in tab.events(Duration::from_millis(50)) {
            if event["method"] == "Fetch.requestPaused" {
                let _ = tab.call(
                    "Fetch.fulfillRequest",
                    json!({
                        "requestId": event["params"]["requestId"],
                        "responseCode": 200,
                        "responseHeaders": [{ "name": "Content-Type", "value": "text/html" }],
                        "body": B64.encode("<!doctype html><title>Signing in</title>"),
                    }),
                );
            }
        }
        let here = evaluate(tab, "document.readyState === 'complete' && location.origin");
        arrived = here.is_ok_and(|here| here == origin).then_some(());
    }
    tab.call("Fetch.disable", json!({})).ok()?;
    arrived
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cookie(name: &str, value: &str) -> Value {
        json!({ "name": name, "value": value, "domain": "acme.dev", "path": "/", "expires": -1,
            "size": 9, "httpOnly": true, "secure": true, "session": true, "sameSite": "Lax" })
    }

    fn kept(all: &[Value]) -> Cookies {
        Cookies(all.iter().map(settable).collect())
    }

    #[test]
    fn a_session_cookie_stays_one() {
        let mut lasting = cookie("id", "1");
        lasting["session"] = json!(false);
        lasting["expires"] = json!(2_000_000_000.5);
        assert_eq!(settable(&lasting)["expires"], 2_000_000_000.5);
        let session = settable(&cookie("id", "1"));
        assert!(session.get("expires").is_none());
        assert!(session.get("size").is_none(), "Chrome doesn't take it back");
        assert_eq!(session["httpOnly"], true);
    }

    #[test]
    fn only_what_the_sign_in_changed_goes_back() {
        let before = kept(&[
            cookie("theme", "dark"),
            cookie("sid", "out"),
            cookie("pre", "x"),
        ]);
        let after = kept(&[
            cookie("theme", "dark"),
            cookie("sid", "in"),
            cookie("new", "y"),
        ]);
        let changed: Vec<(String, String, bool)> = after
            .since(&before)
            .0
            .iter()
            .map(|c| {
                let text = |key: &str| c[key].as_str().unwrap().to_string();
                (text("name"), text("value"), c["expires"] == EXPIRED)
            })
            .collect();
        let row = |name: &str, value: &str, gone| (name.to_string(), value.to_string(), gone);
        assert_eq!(
            changed,
            [
                row("sid", "in", false),
                row("new", "y", false),
                row("pre", "x", true)
            ]
        );
    }
}
