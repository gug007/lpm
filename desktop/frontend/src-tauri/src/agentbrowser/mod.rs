// A Chrome per project for its agents to drive. A project, its duplicates and
// its worktrees share one browser profile under ~/.lpm/browser/<original>/, so
// a site signed in once stays signed in for every agent in the family. Agents
// reach it through LPM_BROWSER, a loopback port that stays the same across
// restarts (ports.rs). The first connection starts Chrome (gateway.rs), and an
// agent-started browser closes after IDLE with nobody connected. Sign-ins stay
// in the profile either way. A project in My Chrome mode (mychrome/) uses the
// person's own Chrome profile instead, at the same address.

mod byport;
mod carry;
mod chrome;
#[cfg(unix)]
mod devtools;
mod forperson;
mod gateway;
mod lpmtab;
mod mychrome;
mod page;
#[cfg(unix)]
mod pipe;
#[cfg(unix)]
mod pipetab;
mod ports;
mod prefs;
mod raise;
mod reach;
mod signin;
mod socket;
#[cfg(test)]
pub(crate) mod testing;
#[cfg(test)]
mod tests;
mod wsio;

pub(crate) use chrome::open_everyday;
pub(crate) use forperson::{open as open_for_person, ForPerson};
pub(crate) use lpmtab::{evaluate, Closer, Tab};
pub(crate) use mychrome::{connected as chrome_connected, on_link as on_extension};
pub(crate) use page::{act, clear, info, open_families, stop_everything};
pub(crate) use signin::Signin;
pub(crate) use socket::cmd_agent_browser;

use reach::Reach;
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, Mutex, MutexGuard, OnceLock};
use std::time::{Duration, Instant};

pub const ENV: &str = "LPM_BROWSER";

const IDLE: Duration = Duration::from_secs(10 * 60);
const REAP_EVERY: Duration = Duration::from_secs(30);

static SLOTS: OnceLock<Mutex<HashMap<String, Arc<Slot>>>> = OnceLock::new();

fn slots() -> MutexGuard<'static, HashMap<String, Arc<Slot>>> {
    SLOTS
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(|e| e.into_inner())
}

/// LPM_BROWSER for a project's local terminals and runs. None for an SSH project,
/// whose agents run on a host where this loopback address means nothing.
pub fn endpoint(project: &str) -> Option<String> {
    if crate::config::spawn_info(project).is_ok_and(|info| info.is_remote) {
        return None;
    }
    slot_for(project).ok().map(|slot| slot.url())
}

/// Open `url` where the person signs in for a project's agents: the agent
/// browser, or their own Chrome in My Chrome mode. The tab comes back when lpm
/// can watch it, to offer to save the login they type.
pub fn show_for_signin(project: &str, url: &str) -> Result<Option<Box<dyn Tab>>, String> {
    forperson::open(project, url).map(|(_, tab)| tab)
}

#[cfg(test)]
pub(crate) use lpmtab::attach as attach_tab_for_tests;

/// A page at `url` to type a saved login in, where the project's agents can't
/// see it.
pub fn open_signin(project: &str, url: &str) -> Result<Signin, String> {
    signin::open(project, url)
}

/// A tab of lpm's own at `url` in the project's browser, behind the others.
pub fn open_tab(project: &str, url: &str) -> Result<Box<dyn Tab>, String> {
    lpmtab::open(project, url)
}

/// A web address an agent named, with https:// assumed: never a Chrome flag or
/// a file. Written the way Chrome reads it, so the site lpm names is the one
/// that opens: to Chrome "https://a.example\@b.example" is a.example.
pub fn web_address(url: &str) -> Result<String, String> {
    let url = socket::normalize(url)?.ok_or("name the site to sign in to")?;
    reqwest::Url::parse(&url)
        .map(String::from)
        .map_err(|_| format!("not a web address: {url:?}"))
}

/// Where a project's agents browse: "lpm" (the agent browser) or "my-chrome".
pub fn kind(project: &str) -> &'static str {
    mode_name(mychrome::uses(&crate::session_memory_scope::memory_owner(
        project,
    )))
}

/// "my-chrome" for the person's own Chrome, else "lpm".
pub fn mode_name(mine: bool) -> &'static str {
    if mine {
        "my-chrome"
    } else {
        "lpm"
    }
}

/// Whether the person can sign in here: a computer with no screen can't show
/// them the browser.
pub fn can_show() -> bool {
    !chrome::no_screen()
}

/// At launch, off the main thread.
pub fn resume() {
    mychrome::resume();
    signin::clear_old();
}

/// Close every agent browser, for quit. Sign-ins stay in their profiles.
pub fn stop_all() {
    let all: Vec<Arc<Slot>> = slots().values().cloned().collect();
    let closing: Vec<_> = all
        .into_iter()
        .map(|slot| std::thread::spawn(move || slot.stop()))
        .collect();
    for handle in closing {
        let _ = handle.join();
    }
}

/// A removed project takes its browser profile with it: the next project under
/// a reused name must not open already signed in to the old one's sites. A
/// removed duplicate owns no profile, so its family's browser stays.
pub fn forget(project: &str) {
    if !crate::session_memory_scope::is_valid_project(project) {
        return;
    }
    if let Some(slot) = slots().remove(project) {
        slot.stop();
    }
    ports::forget(project);
    mychrome::forget(project);
    let _ = crate::config::remove_dir_all_retry(&profiles_dir().join(project));
}

fn profiles_dir() -> PathBuf {
    crate::config::lpm_dir().join("browser")
}

fn slot_for(project: &str) -> Result<Arc<Slot>, String> {
    let owner = crate::session_memory_scope::memory_owner(project);
    if !crate::session_memory_scope::is_valid_project(&owner)
        || !crate::config::project_exists(&owner)
    {
        return Err(format!("no project named {project:?}"));
    }
    let mut all = slots();
    if let Some(slot) = all.get(&owner) {
        return Ok(slot.clone());
    }
    let listener =
        gateway::bind(ports::remembered(&owner)).map_err(|e| format!("agent browser port: {e}"))?;
    let port = listener
        .local_addr()
        .map_err(|e| format!("agent browser port: {e}"))?
        .port();
    ports::remember(&owner, port);
    let slot = Arc::new(Slot {
        dir: profiles_dir().join(&owner),
        owner: owner.clone(),
        port,
        launch: Mutex::new(()),
        state: Mutex::new(SlotState::default()),
    });
    gateway::serve(listener, slot.clone());
    all.insert(owner, slot.clone());
    drop(all);
    start_reaper();
    // A Chrome left running by an earlier lpm: off this thread, since a
    // terminal opening waits on it.
    let leftover = slot.clone();
    std::thread::spawn(move || leftover.adopt_leftover());
    Ok(slot)
}

fn start_reaper() {
    static STARTED: OnceLock<()> = OnceLock::new();
    STARTED.get_or_init(|| {
        std::thread::spawn(|| loop {
            std::thread::sleep(REAP_EVERY);
            let all: Vec<Arc<Slot>> = slots().values().cloned().collect();
            for slot in all {
                slot.reap_if_idle();
            }
        });
    });
}

/// One project family's browser: its profile folder, its gateway port, and the
/// Chrome running on that profile, if any.
pub(crate) struct Slot {
    owner: String,
    dir: PathBuf,
    port: u16,
    /// Held while Chrome starts or stops, so two first connections start one.
    launch: Mutex<()>,
    state: Mutex<SlotState>,
}

#[derive(Default)]
struct SlotState {
    chrome: Option<chrome::Running>,
    visitors: usize,
    quiet_since: Option<Instant>,
    /// Opened by the person (`lpm browser open`): it stays until they close it.
    kept_open: bool,
}

impl Slot {
    fn state(&self) -> MutexGuard<'_, SlotState> {
        self.state.lock().unwrap_or_else(|e| e.into_inner())
    }

    fn url(&self) -> String {
        format!("http://127.0.0.1:{}", self.port)
    }

    fn running(&self) -> bool {
        self.adopt_leftover();
        let mut state = self.state();
        state.chrome.as_mut().is_some_and(|chrome| chrome.alive())
    }

    /// Take over a Chrome still open on this profile from before lpm restarted,
    /// so it shows as running and closes when idle like one lpm started.
    fn adopt_leftover(&self) {
        let _launching = self.launch.lock().unwrap_or_else(|e| e.into_inner());
        if self.state().chrome.is_some() {
            return;
        }
        if let Some(running) = chrome::adopt(&self.dir) {
            let mut state = self.state();
            state.chrome = Some(running);
            state.quiet_since = Some(Instant::now());
        }
    }

    /// The way to the running Chrome, starting it first if it isn't running.
    /// `url` is opened only by a start; the bool says whether it was.
    fn ensure(&self, url: Option<&str>) -> Result<(Reach, bool), String> {
        let _launching = self.launch.lock().unwrap_or_else(|e| e.into_inner());
        {
            let mut state = self.state();
            if let Some(chrome) = state.chrome.as_mut() {
                if chrome.alive() {
                    return Ok((chrome.reach.clone(), false));
                }
            }
            state.chrome = None;
            state.kept_open = false;
        }
        std::fs::create_dir_all(&self.dir).map_err(|e| format!("browser profile: {e}"))?;
        let _ = crate::fsperm::set_mode(&self.dir, 0o700);
        let (running, opened) = match chrome::adopt(&self.dir) {
            Some(running) => (running, false),
            None => {
                let start = chrome::Start {
                    url,
                    ..Default::default()
                };
                (chrome::launch(&self.dir, start)?, url.is_some())
            }
        };
        let reach = running.reach.clone();
        let mut state = self.state();
        state.chrome = Some(running);
        state.quiet_since = Some(Instant::now());
        Ok((reach, opened))
    }

    fn pid(&self) -> Option<u32> {
        self.state().chrome.as_ref().and_then(chrome::Running::pid)
    }

    /// The way to Chrome if it's running.
    fn reach(&self) -> Option<Reach> {
        self.state().chrome.as_ref().map(|c| c.reach.clone())
    }

    /// For a person: show the browser, at `url` if given, and keep it open. A
    /// browser with no window to look at still closes when idle.
    fn open(&self, url: Option<&str>) -> Result<(), String> {
        let (reach, opened) = self.ensure(url)?;
        if !chrome::no_screen() {
            self.state().kept_open = true;
        }
        if opened {
            return Ok(());
        }
        chrome::show(&self.dir, &reach, url)
    }

    fn stop(&self) {
        let _launching = self.launch.lock().unwrap_or_else(|e| e.into_inner());
        let running = {
            let mut state = self.state();
            state.kept_open = false;
            state.chrome.take()
        };
        if let Some(running) = running {
            chrome::close(running);
        }
    }

    fn reap_if_idle(&self) {
        let idle = {
            let mut state = self.state();
            let Some(alive) = state.chrome.as_mut().map(|chrome| chrome.alive()) else {
                return;
            };
            if !alive {
                state.chrome = None;
                state.kept_open = false;
                return;
            }
            !state.kept_open
                && state.visitors == 0
                && state.quiet_since.is_some_and(|t| t.elapsed() >= IDLE)
        };
        if idle {
            self.stop();
        }
    }

    /// Counts a connection in until the returned guard drops.
    fn visit(self: &Arc<Self>) -> Visit {
        self.state().visitors += 1;
        Visit(self.clone())
    }
}

struct Visit(Arc<Slot>);

impl Drop for Visit {
    fn drop(&mut self) {
        let mut state = self.0.state();
        state.visitors = state.visitors.saturating_sub(1);
        state.quiet_since = Some(Instant::now());
    }
}
