// My Chrome: a project's agents work in the person's own Chrome profile, signed
// in as they are there, through the lpm extension, instead of in a Chrome lpm
// starts. Chrome refuses its debugging port on an everyday profile, so the
// extension drives the tabs with chrome.debugger and lpm turns that into the
// browser endpoint agents' tools expect. LPM_BROWSER keeps its address: the
// gateway hands a My Chrome project's connections to `serve`.
//
// Which projects use it: browser/my-chrome.json. The extension lpm writes into
// ~/.lpm/chrome-extension, for the person to load once with Load unpacked; its
// lpm.json there holds the bridge's port and secret.

mod agent;
mod bridge;
mod http;
mod tabs;

pub use http::serve;

use serde_json::{json, Value};
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::Duration;

const SETTINGS: &str = "my-chrome.json";
const FOLDER: &str = "chrome-extension";
/// From the public key in the manifest, so it never changes.
pub const EXTENSION_ID: &str = "hpmjdbecegofamombjhnmejlhihgolae";
const MANIFEST: &str = include_str!("../../../chrome-extension/manifest.json");
const FILES: [(&str, &[u8]); 3] = [
    ("manifest.json", MANIFEST.as_bytes()),
    (
        "background.js",
        include_bytes!("../../../chrome-extension/background.js"),
    ),
    (
        "icon.png",
        include_bytes!("../../../chrome-extension/icon.png"),
    ),
];

static WRITING: Mutex<()> = Mutex::new(());
/// The settings file as last read or written: only `update` writes it.
static PROJECTS: Mutex<Option<BTreeSet<String>>> = Mutex::new(None);

pub fn uses(owner: &str) -> bool {
    projects().contains(owner)
}

/// Every project family in My Chrome mode.
pub fn owners() -> Vec<String> {
    projects().into_iter().collect()
}

/// Switch a project family to My Chrome (`on`) or back to lpm's own browser.
pub fn set(owner: &str, on: bool) -> Result<(), String> {
    update(|projects| {
        if on {
            projects.insert(owner.to_string())
        } else {
            projects.remove(owner)
        }
    })?;
    if on {
        bridge::ensure()
    } else {
        tabs::drop_project(owner);
        Ok(())
    }
}

static ON_LINK: OnceLock<Box<dyn Fn() + Send + Sync>> = OnceLock::new();

/// Call `tell` whenever the extension connects or goes.
pub fn on_link(tell: impl Fn() + Send + Sync + 'static) {
    let _ = ON_LINK.set(Box::new(tell));
}

fn link_changed() {
    if let Some(tell) = ON_LINK.get() {
        tell();
    }
}

/// The project is gone.
pub fn forget(owner: &str) {
    let _ = update(|projects| projects.remove(owner));
    tabs::drop_project(owner);
}

/// At launch: be there for the extension when a project uses it.
pub fn resume() {
    if !projects().is_empty() {
        let _ = bridge::ensure();
    }
}

/// Start the bridge and write the extension's folder for `lpm browser extension`.
pub fn prepare() -> Result<(), String> {
    bridge::ensure()
}

/// How long an extension that was added before may take to come back.
const COMES_BACK: Duration = Duration::from_secs(2);

/// Whether the person's Chrome is there through the extension. Asking starts
/// the bridge, so one added before finds its way back.
pub fn connected() -> Result<bool, String> {
    bridge::ensure()?;
    Ok(bridge::wait_for_link(COMES_BACK).is_some())
}

pub fn status() -> Value {
    let link = bridge::link();
    json!({
        "connected": link.is_some(),
        "browser": link.as_ref().map(|link| link.product.clone()),
        "extension": extension_dir().to_string_lossy(),
        "extensionId": EXTENSION_ID,
    })
}

/// Open `url` in the project's agent window, for the person to see (`focus`)
/// or for /json/new. The tab is free for the project's agents.
pub fn open(owner: &str, url: Option<&str>, focus: bool) -> Result<Value, String> {
    bridge::ensure()?;
    let link = bridge::wait_for_link(http::LINK_WAIT).ok_or(http::NOT_CONNECTED)?;
    let request = json!({ "url": url.unwrap_or("about:blank"), "group": group(owner), "attach": true, "focus": focus });
    let info = link.call("open", request)?;
    let tab = tabs::add(owner, &info, None, None, true).ok_or("Chrome didn't open the tab")?;
    tabs::offer_free(&link, owner, tab);
    Ok(json!({
        "description": "",
        "id": info["targetId"],
        "title": info["title"],
        "type": "page",
        "url": info["url"],
    }))
}

/// Open `url` for the person in the window they last used, as an ordinary tab
/// agents can't use: where they sign in themselves. Chrome's id for the tab.
pub fn show(url: &str) -> Result<Option<i64>, String> {
    bridge::ensure()?;
    let link = bridge::wait_for_link(http::LINK_WAIT).ok_or(http::NOT_CONNECTED)?;
    let shown = link.call("show", json!({ "url": url }))?;
    Ok(shown["tabId"].as_i64())
}

/// Bring a tab `show` opened forward again: false once it's closed.
pub fn front(tab: i64) -> bool {
    bridge::link()
        .and_then(|link| link.call("front", json!({ "tabId": tab })).ok())
        .is_some_and(|answer| answer["shown"] == true)
}

/// A tab lpm drives itself through the extension, to type a saved login in.
/// It isn't offered to agents.
pub fn lpm_tab(owner: &str, url: &str) -> Result<Box<dyn super::Tab>, String> {
    bridge::ensure()?;
    let link = bridge::wait_for_link(http::LINK_WAIT).ok_or(http::NOT_CONNECTED)?;
    let request = json!({ "url": url, "group": group(owner), "attach": true, "focus": false });
    let info = link.call("open", request)?;
    let tab = info["tabId"].as_i64().ok_or("Chrome didn't open the tab")?;
    Ok(Box::new(ExtensionTab { link, tab }))
}

struct ExtensionTab {
    link: std::sync::Arc<bridge::Link>,
    tab: i64,
}

impl super::Tab for ExtensionTab {
    fn call(&mut self, method: &str, params: Value) -> Result<Value, String> {
        self.link.call(
            "cdp",
            json!({ "tabId": self.tab, "method": method, "params": params }),
        )
    }

    fn events(&mut self, wait: std::time::Duration) -> Vec<Value> {
        std::thread::sleep(wait);
        Vec::new()
    }

    fn close(self: Box<Self>) {
        let _ = self.link.call("close", json!({ "tabId": self.tab }));
    }

    fn lets_agents_in(&self) -> bool {
        true
    }

    fn closer(&self) -> Option<super::Closer> {
        let (link, tab) = (self.link.clone(), self.tab);
        Some(Box::new(move || {
            let _ = link.call("close", json!({ "tabId": tab }));
        }))
    }
}

/// End the project's agents' connections and close the tabs lpm opened for them.
pub fn stop(owner: &str) {
    let tabs = tabs::drop_project(owner);
    if let Some(link) = bridge::link() {
        for tab in tabs {
            link.notify("close", json!({ "tabId": tab }));
        }
    }
}

pub fn extension_dir() -> PathBuf {
    crate::config::lpm_dir().join(FOLDER)
}

pub(super) fn extension_version() -> String {
    serde_json::from_str::<Value>(MANIFEST)
        .ok()
        .and_then(|manifest| manifest["version"].as_str().map(str::to_owned))
        .unwrap_or_default()
}

/// The tab group, and window, a project's agent tabs open in.
fn group(owner: &str) -> String {
    format!("lpm · {owner}")
}

/// The extension's files, rewritten when lpm brings a newer one (the extension
/// reloads itself when lpm says so), and lpm.json with the bridge's address.
fn write_extension(port: u16, token: &str) -> Result<(), String> {
    let dir = extension_dir();
    private_dir(&dir)?;
    let settings = json!({ "port": port, "token": token }).to_string();
    let files = FILES
        .iter()
        .map(|(name, bytes)| (*name, *bytes))
        .chain([("lpm.json", settings.as_bytes())]);
    for (name, bytes) in files {
        let path = dir.join(name);
        if std::fs::read(&path).is_ok_and(|current| current == bytes) {
            continue;
        }
        crate::fsatomic::write(&path, bytes, crate::fsatomic::Mode::Exact(0o600))
            .map_err(|e| format!("write {}: {e}", path.display()))?;
    }
    Ok(())
}

fn private_dir(dir: &Path) -> Result<(), String> {
    std::fs::create_dir_all(dir).map_err(|e| format!("create {}: {e}", dir.display()))?;
    crate::fsperm::set_mode(dir, 0o700).map_err(|e| e.to_string())
}

fn settings_file() -> PathBuf {
    super::profiles_dir().join(SETTINGS)
}

fn projects() -> BTreeSet<String> {
    let mut cached = PROJECTS.lock().unwrap_or_else(|e| e.into_inner());
    cached
        .get_or_insert_with(|| {
            std::fs::read(settings_file())
                .ok()
                .and_then(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
                .and_then(|settings| serde_json::from_value(settings["projects"].clone()).ok())
                .unwrap_or_default()
        })
        .clone()
}

/// `change` says whether it changed anything worth writing.
fn update(change: impl FnOnce(&mut BTreeSet<String>) -> bool) -> Result<(), String> {
    let _writing = WRITING.lock().unwrap_or_else(|e| e.into_inner());
    let mut projects = projects();
    if !change(&mut projects) {
        return Ok(());
    }
    let path = settings_file();
    if let Some(dir) = path.parent() {
        private_dir(dir)?;
    }
    let body = json!({ "projects": projects }).to_string();
    crate::fsatomic::write(&path, body.as_bytes(), crate::fsatomic::Mode::Exact(0o600))
        .map_err(|e| e.to_string())?;
    *PROJECTS.lock().unwrap_or_else(|e| e.into_inner()) = Some(projects);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::{EXTENSION_ID, MANIFEST};
    use base64::Engine;
    use sha2::{Digest, Sha256};

    /// Chrome names an extension after the SHA-256 of its public key, in a–p.
    #[test]
    fn the_extension_id_matches_its_key() {
        let manifest: serde_json::Value = serde_json::from_str(MANIFEST).unwrap();
        let key = base64::engine::general_purpose::STANDARD
            .decode(manifest["key"].as_str().unwrap())
            .unwrap();
        let id: String = Sha256::digest(&key)[..16]
            .iter()
            .flat_map(|b| [b >> 4, b & 15])
            .map(|n| (b'a' + n) as char)
            .collect();
        assert_eq!(id, EXTENSION_ID);
    }
}
