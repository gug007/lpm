// The site as lpm opens it for the person to sign in on themselves: a tab in
// the agent browser, or an ordinary one in their own Chrome in My Chrome mode.
// Either is a window lpm's own soon hides, so it can be brought forward again.
use super::mychrome;
use super::reach::{Reach, ANSWER_WAIT};
use super::{raise, Slot, Tab};
use serde_json::json;
use std::sync::Arc;
use std::time::{Duration, Instant};

const APPEARS: Duration = Duration::from_secs(5);

pub struct ForPerson {
    slot: Arc<Slot>,
    url: String,
    /// The tab, when lpm could tell which one it is.
    at: Option<At>,
}

enum At {
    Agents(String),
    MyChrome(i64),
}

/// Open `url` for the person. The tab comes back as well when lpm can watch it:
/// in the agent browser, not in the person's own Chrome.
pub fn open(project: &str, url: &str) -> Result<(ForPerson, Option<Box<dyn Tab>>), String> {
    open_in(super::slot_for(project)?, url)
}

pub(super) fn open_in(
    slot: Arc<Slot>,
    url: &str,
) -> Result<(ForPerson, Option<Box<dyn Tab>>), String> {
    let mut page = ForPerson {
        slot,
        url: url.to_string(),
        at: None,
    };
    let tab = page.open()?;
    Ok((page, tab))
}

impl ForPerson {
    /// Bring the tab forward, opening the site again when it was closed: then
    /// the new tab comes back, when lpm can watch it.
    pub fn show(&mut self) -> Result<Option<Box<dyn Tab>>, String> {
        raise::allow();
        let there = match &self.at {
            Some(At::Agents(id)) => self.bring(id),
            Some(At::MyChrome(tab)) => mychrome::front(*tab),
            None => false,
        };
        if there {
            return Ok(None);
        }
        self.open()
    }

    fn bring(&self, id: &str) -> bool {
        let open = self.slot.running();
        let Some(reach) = self.slot.reach().filter(|_| open) else {
            return false;
        };
        let listed = reach
            .pages()
            .is_some_and(|pages| pages.iter().any(|page| page == id));
        if !listed || activate(&reach, id).is_err() {
            return false;
        }
        if let Some(pid) = self.slot.pid() {
            crate::quicktermwin::activate_app(pid as i32);
        }
        true
    }

    fn open(&mut self) -> Result<Option<Box<dyn Tab>>, String> {
        self.at = None;
        if mychrome::uses(&self.slot.owner) {
            self.at = mychrome::show(&self.url)?.map(At::MyChrome);
            return Ok(None);
        }
        let before = match self.slot.running() {
            true => self.pages(),
            false => Vec::new(),
        };
        self.slot.open(Some(&self.url))?;
        let deadline = Instant::now() + APPEARS;
        while Instant::now() < deadline {
            let fresh = self.pages().into_iter().find(|page| !before.contains(page));
            if let (Some(page), Some(reach)) = (fresh, self.slot.reach()) {
                let tab = reach.tab(&page, Some(self.slot.visit()));
                self.at = Some(At::Agents(page));
                return tab.map(Some);
            }
            std::thread::sleep(Duration::from_millis(150));
        }
        Ok(None)
    }

    fn pages(&self) -> Vec<String> {
        self.slot
            .reach()
            .and_then(|reach| reach.pages())
            .unwrap_or_default()
    }
}

/// The tab in front of its window's others, and the window out of the Dock or
/// taskbar when it was minimized there.
fn activate(reach: &Reach, id: &str) -> Result<(), String> {
    let target = json!({ "targetId": id });
    if let Ok(window) = reach.call("Browser.getWindowForTarget", target.clone(), ANSWER_WAIT) {
        if window["bounds"]["windowState"] == "minimized" {
            let _ = reach.call(
                "Browser.setWindowBounds",
                json!({ "windowId": window["windowId"], "bounds": { "windowState": "normal" } }),
                ANSWER_WAIT,
            );
        }
    }
    reach
        .call("Target.activateTarget", target, ANSWER_WAIT)
        .map(|_| ())
}

#[cfg(test)]
#[path = "forperson_tests.rs"]
mod tests;
