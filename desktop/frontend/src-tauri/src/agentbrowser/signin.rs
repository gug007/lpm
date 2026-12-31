// Where lpm types a saved password. Agents drive the agent browser and could
// read a password typed there, so lpm signs in somewhere they can't reach: a
// Chrome of its own with no window, on a profile made for this one sign-in. It
// starts with the agent browser's cookies, so the site knows the browser, and
// what the sign-in left behind (carry.rs) goes back before the profile is
// deleted. In My Chrome mode lpm's tab is never offered to agents, so it's used
// as it is.
use super::carry::{self, Cookies};
use super::chrome::{self, Running, Start};
use super::lpmtab::Tab;
use super::reach::{Reach, ANSWER_WAIT};
use super::{Slot, Visit};
use serde_json::json;
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};

pub struct Signin {
    tab: Box<dyn Tab>,
    /// None in My Chrome mode.
    apart: Option<Apart>,
}

/// lpm's own browser for the sign-in, and the agent browser it's for.
struct Apart {
    browser: Browser,
    agents: Reach,
    slot: Arc<Slot>,
    /// What the private browser started with.
    before: Cookies,
    _visit: Visit,
}

/// A private Chrome and its profile, which go together.
struct Browser {
    running: Option<Running>,
    dir: PathBuf,
}

/// A page to sign in on, at `url`.
pub fn open(project: &str, url: &str) -> Result<Signin, String> {
    let slot = super::slot_for(project)?;
    if super::mychrome::uses(&slot.owner) {
        return Ok(Signin {
            tab: super::mychrome::lpm_tab(&slot.owner, url)?,
            apart: None,
        });
    }
    apart(&slot, url, &super::profiles_dir().join(FOLDER))
}

pub(super) fn apart(slot: &Arc<Slot>, url: &str, root: &Path) -> Result<Signin, String> {
    let visit = slot.visit();
    let (agents, _) = slot.ensure(None)?;
    let name = agents.call("Browser.getVersion", json!({}), ANSWER_WAIT)?["userAgent"]
        .as_str()
        .map(str::to_owned);
    let browser = Browser::start(root, name.as_deref())?;
    let reach = browser.reach()?;
    carry::put_cookies(&reach, &carry::cookies(&agents)?)?;
    let before = carry::cookies(&reach)?;
    let id = reach.open(url, false)?;
    let tab = reach.tab(&id, None)?;
    Ok(Signin {
        tab,
        apart: Some(Apart {
            browser,
            agents,
            slot: slot.clone(),
            before,
            _visit: visit,
        }),
    })
}

impl Signin {
    pub fn tab(&mut self) -> &mut dyn Tab {
        self.tab.as_mut()
    }

    /// Closes the page from another thread, whatever this one is waiting on in it.
    pub fn closer(&self) -> Option<super::Closer> {
        let Some(apart) = &self.apart else {
            return self.tab.closer();
        };
        let reach = apart.browser.reach().ok()?;
        Some(Box::new(move || {
            let _ = reach.call("Browser.close", json!({}), ANSWER_WAIT);
        }))
    }

    /// lpm signed in: give the sign-in to the agent browser. The tab that comes
    /// back is there, on the page the sign-in ended on, to see that it took.
    /// `another` account's sign-in takes the place of what the page kept there.
    pub fn finish(self, another: bool) -> Result<Option<Box<dyn Tab>>, String> {
        let Signin { mut tab, apart } = self;
        let Some(apart) = apart else {
            tab.close();
            return Ok(None);
        };
        let (moved, page) = apart.hand_back(tab.as_mut())?;
        let id = apart.agents.open("about:blank", true)?;
        let mut there = apart.agents.tab(&id, Some(apart.slot.visit()))?;
        if another {
            carry::clear_storage(there.as_mut(), &moved);
        }
        carry::put_storage(there.as_mut(), &moved);
        there.call("Page.navigate", json!({ "url": page }))?;
        Ok(Some(there))
    }

    /// The site wants the person now: show them the page as far as lpm got.
    pub fn hand_over(self) -> Result<(), String> {
        let Signin { mut tab, apart } = self;
        let Some(apart) = apart else {
            let _ = tab.call("Page.bringToFront", json!({}));
            return Ok(());
        };
        let (_, page) = apart.hand_back(tab.as_mut())?;
        apart.slot.open(Some(&page))
    }

    /// Nothing came of it.
    pub fn discard(self) {
        self.tab.close();
    }
}

impl Apart {
    /// The sign-in's cookies to the agent browser; what the page keeps and its
    /// address to the caller.
    fn hand_back(&self, tab: &mut dyn Tab) -> Result<(carry::Storage, String), String> {
        let changed = carry::cookies(&self.browser.reach()?)?.since(&self.before);
        carry::put_cookies(&self.agents, &changed)?;
        let page = carry::address(tab).ok_or("the page went away after lpm signed in")?;
        Ok((carry::storage(tab), page))
    }
}

const FOLDER: &str = ".signin";

impl Browser {
    fn start(root: &Path, name: Option<&str>) -> Result<Browser, String> {
        clear(root);
        let dir = root.join(uuid::Uuid::new_v4().to_string());
        in_use().insert(dir.clone());
        let mut browser = Browser { running: None, dir };
        std::fs::create_dir_all(&browser.dir).map_err(|e| format!("sign-in browser: {e}"))?;
        for private in [root, &browser.dir] {
            let _ = crate::fsperm::set_mode(private, 0o700);
        }
        let start = Start {
            hidden: true,
            user_agent: name,
            ..Default::default()
        };
        browser.running = Some(chrome::launch(&browser.dir, start)?);
        Ok(browser)
    }

    fn reach(&self) -> Result<Reach, String> {
        self.running
            .as_ref()
            .map(|running| running.reach.clone())
            .ok_or_else(|| "the sign-in browser closed".into())
    }
}

impl Drop for Browser {
    fn drop(&mut self) {
        if let Some(running) = self.running.take() {
            chrome::close(running);
        }
        let _ = crate::config::remove_dir_all_retry(&self.dir);
        in_use().remove(&self.dir);
    }
}

fn in_use() -> MutexGuard<'static, HashSet<PathBuf>> {
    static IN_USE: OnceLock<Mutex<HashSet<PathBuf>>> = OnceLock::new();
    IN_USE
        .get_or_init(Mutex::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

/// Delete the profiles of sign-ins lpm didn't see to the end, as when it quit.
pub fn clear_old() {
    clear(&super::profiles_dir().join(FOLDER));
}

fn clear(root: &Path) {
    let Ok(old) = std::fs::read_dir(root) else {
        return;
    };
    for dir in old.flatten().map(|entry| entry.path()) {
        if in_use().contains(&dir) {
            continue;
        }
        if let Some(running) = chrome::left_running(&dir) {
            chrome::close(running);
        }
        let _ = crate::config::remove_dir_all_retry(&dir);
    }
}

#[cfg(test)]
#[path = "signin_tests.rs"]
mod tests;
