// The Chromium-family browser an agent browser runs in: the person's installed
// Chrome (or Chromium, Edge, Brave) on a profile folder of lpm's own, with its
// debugging port on loopback. Chrome refuses that port on its default profile,
// and a separate profile keeps the person's everyday browsing out of reach.

use std::io::{Read, Write};
use std::net::{Ipv4Addr, SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::process::{Child, Stdio};
use std::time::{Duration, Instant};

/// A Chromium-family binary to use instead of the ones lpm looks for.
const BIN_ENV: &str = "LPM_BROWSER_BIN";
/// Chrome writes its debugging port and browser path here once it listens.
const PORT_FILE: &str = "DevToolsActivePort";
const START_LIMIT: Duration = Duration::from_secs(20);
const CLOSE_LIMIT: Duration = Duration::from_secs(5);
const POLL: Duration = Duration::from_millis(100);

pub struct Running {
    pub port: u16,
    /// `/devtools/browser/<id>`, unique to this Chrome: a port another browser
    /// took over since answers with a different one.
    path: String,
    /// None for a Chrome an earlier run of lpm left open, adopted by its port.
    child: Option<Child>,
}

impl Running {
    pub fn alive(&mut self) -> bool {
        match &mut self.child {
            Some(child) => matches!(child.try_wait(), Ok(None)),
            None => is_ours(self.port, &self.path),
        }
    }
}

/// The Chrome already running on `dir`, as when lpm quit without closing it.
pub fn adopt(dir: &Path) -> Option<Running> {
    let (port, path) = active_port(dir).filter(|(port, path)| is_ours(*port, path))?;
    Some(Running {
        port,
        path,
        child: None,
    })
}

pub fn launch(dir: &Path, url: Option<&str>) -> Result<Running, String> {
    let bin = find().ok_or(
        "no Chrome found: install Google Chrome (or Chromium, Microsoft Edge or Brave) for agents to use",
    )?;
    let _ = std::fs::remove_file(dir.join(PORT_FILE));
    super::prefs::no_saved_passwords(dir);
    let mut command = crate::osproc::command(&bin);
    command
        .arg(format!("--user-data-dir={}", dir.display()))
        .args([
            "--remote-debugging-port=0",
            "--no-first-run",
            "--no-default-browser-check",
        ]);
    if no_screen() {
        command.arg("--headless=new");
    }
    if as_root() {
        command.arg("--no-sandbox");
    }
    command.args(url);
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    let mut child = command
        .spawn()
        .map_err(|e| format!("start {}: {e}", bin.display()))?;
    let started = Instant::now();
    while started.elapsed() < START_LIMIT {
        if let Ok(Some(status)) = child.try_wait() {
            return Err(format!("Chrome quit as it started ({status})"));
        }
        if let Some((port, path)) = active_port(dir).filter(|(port, path)| is_ours(*port, path)) {
            return Ok(Running {
                port,
                path,
                child: Some(child),
            });
        }
        std::thread::sleep(POLL);
    }
    let _ = child.kill();
    let _ = child.wait();
    Err("Chrome didn't open its debugging port in time".into())
}

/// Open `url` in the person's everyday Chrome: with no profile folder the
/// binary hands it to the Chrome already running there, or starts it.
pub fn open_everyday(url: &str) -> Result<(), String> {
    let bin = find().ok_or("no Chrome found: install Google Chrome")?;
    let mut command = crate::osproc::command(&bin);
    crate::osproc::detach(&mut command)
        .arg(url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    let mut child = command
        .spawn()
        .map_err(|e| format!("start {}: {e}", bin.display()))?;
    std::thread::spawn(move || child.wait());
    Ok(())
}

/// Bring a running browser forward, at `url` in a new tab if given. Starting
/// the binary again on the same profile hands the request to the running one,
/// which raises its window; a browser without a window only gets the tab.
pub fn show(dir: &Path, port: u16, url: Option<&str>) -> Result<(), String> {
    if no_screen() {
        return match url {
            Some(url) => new_tab(port, url),
            None => Ok(()),
        };
    }
    let bin = find().ok_or("no Chrome found")?;
    let mut command = crate::osproc::command(&bin);
    command
        .arg(format!("--user-data-dir={}", dir.display()))
        .args(url)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    let mut handoff = command
        .spawn()
        .map_err(|e| format!("start {}: {e}", bin.display()))?;
    std::thread::spawn(move || handoff.wait());
    Ok(())
}

/// Ask Chrome to close, so it saves its cookies, and end it if it doesn't.
pub fn close(mut running: Running) {
    let _ = browser_close(running.port, &running.path);
    let deadline = Instant::now() + CLOSE_LIMIT;
    while Instant::now() < deadline && running.alive() {
        std::thread::sleep(POLL);
    }
    if let Some(child) = running.child.as_mut() {
        if matches!(child.try_wait(), Ok(None)) {
            let _ = child.kill();
        }
        let _ = child.wait();
    }
}

fn browser_close(port: u16, path: &str) -> Result<(), String> {
    let stream = connect(port, Duration::from_secs(3)).ok_or("Chrome isn't listening")?;
    let url = format!("ws://127.0.0.1:{port}{path}");
    let (mut socket, _) = tungstenite::client(url, stream).map_err(|e| e.to_string())?;
    socket
        .send(tungstenite::Message::text(
            r#"{"id":1,"method":"Browser.close"}"#,
        ))
        .map_err(|e| e.to_string())?;
    let _ = socket.read();
    Ok(())
}

fn new_tab(port: u16, url: &str) -> Result<(), String> {
    let target = format!("/json/new?{}", urlencoding::encode(url));
    http(port, "PUT", &target)
        .map(|_| ())
        .ok_or_else(|| "Chrome didn't open the tab".into())
}

fn active_port(dir: &Path) -> Option<(u16, String)> {
    let text = std::fs::read_to_string(dir.join(PORT_FILE)).ok()?;
    let mut lines = text.lines();
    let port = lines.next()?.trim().parse().ok()?;
    let path = lines.next()?.trim().to_string();
    path.starts_with("/devtools/browser/")
        .then_some((port, path))
}

/// Whether the Chrome answering on `port` is the one whose browser path is `path`.
fn is_ours(port: u16, path: &str) -> bool {
    let Some(body) = http(port, "GET", "/json/version") else {
        return false;
    };
    serde_json::from_str::<serde_json::Value>(&body)
        .ok()
        .and_then(|v| {
            v["webSocketDebuggerUrl"]
                .as_str()
                .map(|u| u.ends_with(path))
        })
        .unwrap_or(false)
}

pub(super) fn connect(port: u16, wait: Duration) -> Option<TcpStream> {
    let addr = SocketAddr::from((Ipv4Addr::LOCALHOST, port));
    let stream = TcpStream::connect_timeout(&addr, Duration::from_millis(500)).ok()?;
    stream.set_read_timeout(Some(wait)).ok()?;
    stream.set_write_timeout(Some(wait)).ok()?;
    Some(stream)
}

fn http(port: u16, method: &str, target: &str) -> Option<String> {
    http_within(port, method, target, Duration::from_secs(3))
}

/// A 200 reply's body from Chrome's debugging HTTP server. It keeps the
/// connection open whatever the request says, so the body ends at its length.
pub(super) fn http_within(port: u16, method: &str, target: &str, wait: Duration) -> Option<String> {
    let mut stream = connect(port, wait)?;
    write!(
        stream,
        "{method} {target} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
    )
    .ok()?;
    let mut raw = Vec::new();
    let mut buf = [0u8; 8192];
    loop {
        if let Some(end) = raw.windows(4).position(|w| w == b"\r\n\r\n") {
            let head = String::from_utf8_lossy(&raw[..end]).into_owned();
            let length: usize = super::gateway::header(&head, "content-length")?
                .parse()
                .ok()?;
            if raw.len() >= end + 4 + length {
                let body = &raw[end + 4..end + 4 + length];
                return head
                    .starts_with("HTTP/1.1 200")
                    .then(|| String::from_utf8_lossy(body).into_owned());
            }
        }
        match stream.read(&mut buf) {
            Ok(0) | Err(_) => return None,
            Ok(n) => raw.extend_from_slice(&buf[..n]),
        }
    }
}

fn find() -> Option<PathBuf> {
    std::env::var_os(BIN_ENV)
        .map(PathBuf::from)
        .into_iter()
        .chain(candidates())
        .find(|p| p.is_file())
}

#[cfg(target_os = "macos")]
fn candidates() -> Vec<PathBuf> {
    const APPS: [&str; 4] = [
        "Google Chrome.app/Contents/MacOS/Google Chrome",
        "Chromium.app/Contents/MacOS/Chromium",
        "Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        "Brave Browser.app/Contents/MacOS/Brave Browser",
    ];
    let mut roots = vec![PathBuf::from("/Applications")];
    if let Some(home) = std::env::var_os("HOME") {
        roots.push(PathBuf::from(home).join("Applications"));
    }
    APPS.iter()
        .flat_map(|app| roots.iter().map(move |root| root.join(app)))
        .collect()
}

#[cfg(windows)]
fn candidates() -> Vec<PathBuf> {
    const EXES: [&str; 4] = [
        r"Google\Chrome\Application\chrome.exe",
        r"Microsoft\Edge\Application\msedge.exe",
        r"BraveSoftware\Brave-Browser\Application\brave.exe",
        r"Chromium\Application\chrome.exe",
    ];
    let roots: Vec<PathBuf> = [
        "LOCALAPPDATA",
        "ProgramW6432",
        "ProgramFiles",
        "ProgramFiles(x86)",
    ]
    .iter()
    .filter_map(std::env::var_os)
    .filter(|v| !v.is_empty())
    .map(PathBuf::from)
    .collect();
    EXES.iter()
        .flat_map(|exe| roots.iter().map(move |root| root.join(exe)))
        .collect()
}

#[cfg(all(unix, not(target_os = "macos")))]
fn candidates() -> Vec<PathBuf> {
    [
        "google-chrome-stable",
        "google-chrome",
        "chromium",
        "chromium-browser",
        "microsoft-edge",
        "brave-browser",
    ]
    .iter()
    .filter_map(|bin| crate::sys::find_on_path(bin))
    .collect()
}

/// A server, or a Linux session with no display to put a window on.
pub fn no_screen() -> bool {
    crate::sys::headless()
        || (cfg!(target_os = "linux")
            && std::env::var_os("DISPLAY").is_none()
            && std::env::var_os("WAYLAND_DISPLAY").is_none())
}

/// Chrome's sandbox refuses to start as root, as on a server set up that way.
fn as_root() -> bool {
    #[cfg(unix)]
    return unsafe { libc::geteuid() } == 0;
    #[cfg(not(unix))]
    false
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_port_file_chrome_writes() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(
            dir.path().join(PORT_FILE),
            "65192\n/devtools/browser/ea06aafb-357b-4ae3-9d74-02ad32a5d913",
        )
        .unwrap();
        assert_eq!(
            active_port(dir.path()),
            Some((
                65192,
                "/devtools/browser/ea06aafb-357b-4ae3-9d74-02ad32a5d913".to_string()
            ))
        );
    }

    #[test]
    fn ignores_a_port_file_that_isnt_chromes() {
        let dir = tempfile::tempdir().unwrap();
        std::fs::write(dir.path().join(PORT_FILE), "65192\n/somewhere/else").unwrap();
        assert_eq!(active_port(dir.path()), None);
        std::fs::write(
            dir.path().join(PORT_FILE),
            "not a port\n/devtools/browser/x",
        )
        .unwrap();
        assert_eq!(active_port(dir.path()), None);
    }
}
