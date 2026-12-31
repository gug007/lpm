// Picking an element (or an area) on a browser tab's page, for the agent. The
// tabs' webviews are in no capability, so a page can't call back: the picker
// script (browser_pick.js) keeps its answer on the page and this side reads it
// with eval_answer until one turns up. The page writes that answer, so
// everything in it is treated as untrusted text, and the picture comes from
// the engine's own snapshot rather than from the page.
use crate::browser::{eval_answer, EMBEDDED};
use crate::browser_snapshot::{capture, Clip};
use crate::rt::AppHandle;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager};

const SCRIPT: &str = include_str!("browser_pick.js");
const KEY_SLOT: &str = "__LPM_PICK_KEY__";
const AGENT_SLOT: &str = "__LPM_PICK_AGENT__";
const MAC_SLOT: &str = "__LPM_PICK_MAC__";
const COUNTED: &str = "browser-pick-count";
/// The most that go to the agent together.
const MAX_PICKS: usize = 20;
/// What the page's hint has room for of an agent's name.
const MAX_AGENT: usize = 40;
const POLL: Duration = Duration::from_millis(120);
const READ_WAIT: Duration = Duration::from_secs(3);
const GIVE_UP: Duration = Duration::from_secs(600);
const MAX_ANSWER: usize = 64 * 1024;
const PAD: f64 = 6.0;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PickKind {
    Element,
    Area,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct PickRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PickViewport {
    pub width: f64,
    pub height: f64,
    #[serde(default)]
    pub scroll_x: f64,
    #[serde(default)]
    pub scroll_y: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PickComponent {
    pub framework: String,
    #[serde(default)]
    pub names: Vec<String>,
    pub file: Option<String>,
    pub line: Option<u32>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BrowserPick {
    pub kind: PickKind,
    pub url: String,
    #[serde(default)]
    pub title: String,
    pub tag: Option<String>,
    pub selector: Option<String>,
    pub text: Option<String>,
    pub html: Option<String>,
    pub component: Option<PickComponent>,
    pub rect: PickRect,
    pub viewport: PickViewport,
    /// Base64 PNG of the picked rect, taken by the engine. Never read from the page.
    #[serde(default, skip_deserializing)]
    pub image: Option<String>,
}

#[derive(Debug, PartialEq)]
enum Answer {
    Waiting,
    Gone,
    Cancelled,
    Picked(Box<BrowserPick>),
    /// One more to go together with others, under a key of the page's.
    Added(u32, Box<BrowserPick>),
    Dropped(u32),
    /// The ones added so far are all of them.
    Send,
}

/// What the page says of a pick of several before it's over.
#[derive(Deserialize)]
#[serde(untagged)]
enum News {
    Add {
        add: u32,
        pick: Box<BrowserPick>,
    },
    Drop {
        drop: u32,
    },
    Send {
        #[serde(rename = "send")]
        _send: bool,
    },
}

#[derive(Clone, Serialize)]
struct Counted {
    id: String,
    count: usize,
}

/// A pick waiting on a tab's page.
struct Running {
    stop: Arc<AtomicBool>,
    /// The script's name on the page, as a JavaScript string.
    key: String,
    /// Who the page says it goes to, as a JavaScript string or null.
    agent: String,
}

fn running() -> &'static Mutex<HashMap<String, Running>> {
    static RUNNING: OnceLock<Mutex<HashMap<String, Running>>> = OnceLock::new();
    RUNNING.get_or_init(Default::default)
}

/// Ends a pick waiting on the browser tab `id`, if there is one.
pub(crate) fn cancel_pick(id: &str) {
    if let Some(pick) = running().lock().unwrap().remove(id) {
        pick.stop.store(true, Ordering::Relaxed);
    }
}

fn begin(id: &str, key: &str, agent: Option<&str>) -> Arc<AtomicBool> {
    let stop = Arc::new(AtomicBool::new(false));
    let pick = Running {
        stop: stop.clone(),
        key: key.to_string(),
        agent: agent_literal(agent),
    };
    if let Some(old) = running().lock().unwrap().insert(id.to_string(), pick) {
        old.stop.store(true, Ordering::Relaxed);
    }
    stop
}

fn end(id: &str, stop: &Arc<AtomicBool>) {
    let mut map = running().lock().unwrap();
    if map.get(id).is_some_and(|p| Arc::ptr_eq(&p.stop, stop)) {
        map.remove(id);
    }
}

/// The agent's name for the page's hint, which any site can read.
fn agent_literal(agent: Option<&str>) -> String {
    let name = cap(agent.map(crate::untrusted::one_line), MAX_AGENT);
    serde_json::to_string(&name).unwrap_or_else(|_| "null".into())
}

fn script_for(key: &str, agent: &str) -> String {
    let mac = if cfg!(target_os = "macos") {
        "true"
    } else {
        "false"
    };
    SCRIPT
        .replace(KEY_SLOT, key)
        .replace(AGENT_SLOT, agent)
        .replace(MAC_SLOT, mac)
}

/// Lets the user pick an element or area on the tab's page, or several, and
/// returns them in the order picked with a picture of each, or None when they
/// cancel, leave the page or close the tab.
/// `agent` is who the page says it goes to.
#[tauri::command(async)]
pub fn pick_in_browser(
    app: AppHandle,
    id: String,
    agent: Option<String>,
) -> Result<Option<Vec<BrowserPick>>, String> {
    if !EMBEDDED {
        return Err(
            "Pages open in your browser on this computer, so there's nothing to pick here.".into(),
        );
    }
    let wv = app
        .get_webview(&id)
        .ok_or("Open a page first, then pick on it.")?;
    let key = serde_json::to_string(&format!("__lpmPick_{}", uuid::Uuid::new_v4().simple()))
        .map_err(|e| e.to_string())?;
    let stop = begin(&id, &key, agent.as_deref());
    let picked = wait_for_pick(&app, &id, &wv, &key, &stop);
    end(&id, &stop);
    if !matches!(picked, Ok(Some(_))) {
        tell(&app, &id, &key, "stop()");
    }
    picked
}

/// Its picture, while the page shows it with nothing of the picker's over it.
fn pictured(wv: &crate::rt::Webview, mut pick: BrowserPick) -> BrowserPick {
    pick.image = clip_for(&pick).and_then(|clip| capture(wv, clip));
    pick
}

/// Sends what's picked so far on tab `id`, for the app's own button and key.
#[tauri::command(async)]
pub fn send_browser_pick(app: AppHandle, id: String) {
    let key = running().lock().unwrap().get(&id).map(|p| p.key.clone());
    if let Some(key) = key {
        tell(&app, &id, &key, "send()");
    }
}

#[tauri::command(async)]
pub fn cancel_browser_pick(id: String) {
    cancel_pick(&id);
}

/// The pick running on tab `id` goes to `agent` from now on, and its page says so.
#[tauri::command(async)]
pub fn name_browser_pick(app: AppHandle, id: String, agent: Option<String>) {
    let name = agent_literal(agent.as_deref());
    // Held while the page is told, so a name can't be overtaken by the script
    // starting with the one before (see wait_for_pick).
    let mut map = running().lock().unwrap();
    if let Some(pick) = map.get_mut(&id) {
        tell(&app, &id, &pick.key, &format!("name({name})"));
        pick.agent = name;
    }
}

/// An arrow key the app heard instead of the page: frames the box around what's
/// framed there, or goes back in.
#[tauri::command(async)]
pub fn step_browser_pick(app: AppHandle, id: String, out: bool) {
    let key = running().lock().unwrap().get(&id).map(|p| p.key.clone());
    if let Some(key) = key {
        tell(&app, &id, &key, if out { "widen()" } else { "narrow()" });
    }
}

fn wait_for_pick(
    app: &AppHandle,
    id: &str,
    wv: &crate::rt::Webview,
    key: &str,
    stop: &AtomicBool,
) -> Result<Option<Vec<BrowserPick>>, String> {
    {
        let map = running().lock().unwrap();
        let Some(pick) = map.get(id).filter(|p| p.key == key) else {
            return Ok(None);
        };
        wv.eval(script_for(key, &pick.agent))
            .map_err(|e| e.to_string())?;
    }
    let probe = format!("(function(){{var p=window[{key}];return p?p.take():\"gone\"}})()");
    let started = Instant::now();
    let mut seen = false;
    let mut kept: Vec<(u32, BrowserPick)> = Vec::new();
    let counted = |count: usize| {
        let _ = app.emit_to(
            "main",
            COUNTED,
            Counted {
                id: id.to_string(),
                count,
            },
        );
    };
    loop {
        if stop.load(Ordering::Relaxed) || started.elapsed() > GIVE_UP {
            return Ok(None);
        }
        std::thread::sleep(POLL);
        let Some(wv) = app.get_webview(id) else {
            return Ok(None);
        };
        match ask(&wv, &probe) {
            Answer::Waiting => seen = true,
            Answer::Gone if !seen => return Err("This page didn't let lpm pick on it.".into()),
            Answer::Gone | Answer::Cancelled => return Ok(None),
            Answer::Picked(pick) => return Ok(Some(vec![pictured(&wv, *pick)])),
            Answer::Added(at, pick) => {
                seen = true;
                let pick = pictured(&wv, *pick);
                tell(app, id, key, "shot()");
                if kept.len() < MAX_PICKS {
                    kept.push((at, pick));
                }
                counted(kept.len());
            }
            Answer::Dropped(at) => {
                kept.retain(|(k, _)| *k != at);
                counted(kept.len());
            }
            Answer::Send if kept.is_empty() => return Ok(None),
            Answer::Send => return Ok(Some(kept.into_iter().map(|(_, pick)| pick).collect())),
        }
    }
}

fn ask(wv: &crate::rt::Webview, probe: &str) -> Answer {
    eval_answer(wv, probe.to_string(), READ_WAIT).map_or(Answer::Waiting, |raw| read_answer(&raw))
}

fn tell(app: &AppHandle, id: &str, key: &str, what: &str) {
    if let Some(wv) = app.get_webview(id) {
        let _ = wv.eval(format!(
            "(function(){{var p=window[{key}];if(p)p.{what}}})()"
        ));
    }
}

/// What the probe returned, as the engine hands it over: JSON of the value,
/// or nothing at all for null on WebKit.
fn read_answer(raw: &str) -> Answer {
    let raw = raw.trim();
    if raw.is_empty() || raw == "null" || raw == "undefined" {
        return Answer::Waiting;
    }
    if raw.len() > MAX_ANSWER {
        return Answer::Cancelled;
    }
    let Ok(text) = serde_json::from_str::<String>(raw) else {
        return Answer::Waiting;
    };
    if text == "gone" {
        return Answer::Gone;
    }
    if let Ok(news) = serde_json::from_str::<News>(&text) {
        return match news {
            News::Send { .. } => Answer::Send,
            News::Drop { drop } => Answer::Dropped(drop),
            News::Add { add, pick } => {
                tidy(*pick).map_or(Answer::Cancelled, |p| Answer::Added(add, Box::new(p)))
            }
        };
    }
    match serde_json::from_str::<BrowserPick>(&text) {
        Ok(pick) => tidy(pick).map_or(Answer::Cancelled, |p| Answer::Picked(Box::new(p))),
        Err(_) => Answer::Cancelled,
    }
}

fn cap(s: Option<String>, max: usize) -> Option<String> {
    let s = s?;
    let s = s.trim();
    if s.is_empty() {
        return None;
    }
    Some(match s.char_indices().nth(max) {
        Some((at, _)) => format!("{}…", &s[..at]),
        None => s.to_string(),
    })
}

fn tidy(mut pick: BrowserPick) -> Option<BrowserPick> {
    let finite = [
        pick.rect.x,
        pick.rect.y,
        pick.rect.width,
        pick.rect.height,
        pick.viewport.width,
        pick.viewport.height,
        pick.viewport.scroll_x,
        pick.viewport.scroll_y,
    ];
    if finite.iter().any(|v| !v.is_finite()) || pick.rect.width < 0.0 || pick.rect.height < 0.0 {
        return None;
    }
    pick.url = cap(Some(pick.url), 2000).unwrap_or_default();
    pick.title = cap(Some(pick.title), 200).unwrap_or_default();
    pick.tag = cap(pick.tag, 40);
    pick.selector = cap(pick.selector, 500);
    pick.text = cap(pick.text, 160);
    pick.html = cap(pick.html, 300);
    pick.component = pick.component.map(|mut c| {
        c.framework = cap(Some(c.framework), 20).unwrap_or_default();
        c.names = c
            .names
            .into_iter()
            .take(3)
            .filter_map(|n| cap(Some(n), 80))
            .collect();
        c.file = cap(c.file, 300);
        c
    });
    pick.image = None;
    Some(pick)
}

/// The part of the viewport to photograph: the pick padded a little, cut to
/// what is on screen. None when none of it is.
fn clip_for(pick: &BrowserPick) -> Option<Clip> {
    let r = pick.rect;
    let (vw, vh) = (pick.viewport.width, pick.viewport.height);
    let left = (r.x - PAD).max(0.0);
    let top = (r.y - PAD).max(0.0);
    let right = (r.x + r.width + PAD).min(vw);
    let bottom = (r.y + r.height + PAD).min(vh);
    if right - left < 2.0 || bottom - top < 2.0 {
        return None;
    }
    Some(Clip {
        x: left,
        y: top,
        width: right - left,
        height: bottom - top,
        scroll_x: pick.viewport.scroll_x,
        scroll_y: pick.viewport.scroll_y,
    })
}

#[cfg(test)]
#[path = "browser_pick_tests.rs"]
mod tests;
