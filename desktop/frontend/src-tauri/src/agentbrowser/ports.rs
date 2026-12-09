// The gateway port each project family last had, so LPM_BROWSER keeps its value
// across restarts and an MCP server set up with it keeps working.

use std::collections::BTreeMap;
use std::path::PathBuf;
use std::sync::Mutex;

static WRITING: Mutex<()> = Mutex::new(());

fn file() -> PathBuf {
    super::profiles_dir().join("ports.json")
}

fn read() -> BTreeMap<String, u16> {
    std::fs::read(file())
        .ok()
        .and_then(|bytes| serde_json::from_slice(&bytes).ok())
        .unwrap_or_default()
}

pub fn remembered(owner: &str) -> Option<u16> {
    read().get(owner).copied().filter(|port| *port != 0)
}

pub fn remember(owner: &str, port: u16) {
    update(|ports| ports.insert(owner.to_string(), port) != Some(port));
}

pub fn forget(owner: &str) {
    update(|ports| ports.remove(owner).is_some());
}

/// `change` says whether it changed anything worth writing.
fn update(change: impl FnOnce(&mut BTreeMap<String, u16>) -> bool) {
    let _writing = WRITING.lock().unwrap_or_else(|e| e.into_inner());
    let mut ports = read();
    if !change(&mut ports) {
        return;
    }
    let Ok(bytes) = serde_json::to_vec_pretty(&ports) else {
        return;
    };
    let path = file();
    if let Some(dir) = path.parent() {
        let _ = std::fs::create_dir_all(dir);
        let _ = crate::fsperm::set_mode(dir, 0o700);
    }
    let _ = crate::fsatomic::write(&path, &bytes, crate::fsatomic::Mode::Exact(0o600));
}
