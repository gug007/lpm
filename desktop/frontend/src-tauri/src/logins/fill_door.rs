// A page with no sign-in form that leads to one: a site's home page, or the
// page it shows a signed-out visitor, with "Log in" in its header. lpm follows
// it as a person would, and types only once the form is on the login's host.
use super::{provider, script, Page};
use crate::agentbrowser::Tab;
use serde_json::json;

/// What fill.js calls the page's "Log in" link or button.
const DOOR: &str = "door:";

/// The page has a "Log in" link or button.
pub(super) fn offered(tab: &mut dyn Tab) -> bool {
    script(tab, "find", DOOR).is_ok_and(|found| found == true)
}

/// Follow the page's "Log in" link, or press its button: false when it has
/// none.
pub(super) fn follow(tab: &mut dyn Tab, page: &Page) -> bool {
    let Ok(door) = script(tab, "spot", DOOR) else {
        return false;
    };
    if let Some(href) = door["href"].as_str().filter(|h| h.starts_with("http")) {
        return tab.call("Page.navigate", json!({ "url": href })).is_ok();
    }
    !door.is_null() && provider::press(tab, DOOR, page).unwrap_or(false)
}
