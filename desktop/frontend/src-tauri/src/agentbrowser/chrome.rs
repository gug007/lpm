// The Chromium-family browser an agent browser runs in: the person's installed
// Chrome (or Chromium, Edge, Brave) on a profile folder of lpm's own, driven
// over a pipe only lpm holds (pipe.rs). Windows' gets a debugging port on
// loopback instead. Chrome refuses both on its default profile, and a separate
// profile keeps the person's everyday browsing out of reach.

use super::reach::Reach;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::time::{Duration, Instant};

/// A Chromium-family binary to use instead of the ones lpm looks for.
const BIN_ENV: &str = "LPM_BROWSER_BIN";
/// Chrome writes its debugging port and browser path here once it listens.
const PORT_FILE: &str = "DevToolsActivePort";
/// A desktop's, so a site draws its sign-in form as it would in a window.
const HIDDEN_SIZE: &str = "--window-size=1280,900";
const START_LIMIT: Duration = Duration::from_secs(20);
const CLOSE_LIMIT: Duration = Duration::from_secs(5);
const POLL: Duration = Duration::from_millis(100);
const ANSWER_WAIT: Duration = Duration::from_secs(3);

pub struct Running {
    pub reach: Reach,
    life: Life,
}

enum Life {
    Started(Child),
    /// A Chrome an earlier run of lpm left open, known by its port and its
    /// `/devtools/browser/<id>`: a port another browser took over since answers
    /// with a different one.
    Found(u16, String),
}

impl Running {
    pub fn alive(&mut self) -> bool {
        match &mut self.life {
            Life::Started(child) => matches!(child.try_wait(), Ok(None)),
            Life::Found(port, path) => is_ours(*port, path),
        }
    }

    /// None for one an earlier run of lpm started.
    pub fn pid(&self) -> Option<u32> {
        match &self.life {
            Life::Started(child) => Some(child.id()),
            Life::Found(..) => None,
        }
    }
}

/// The Chrome already running on `dir`, as when lpm quit without closing it.
/// One with a port open to every program here is closed instead where lpm has a
/// better way to reach it.
pub fn adopt(dir: &Path) -> Option<Running> {
    let found = left_running(dir)?;
    if cfg!(unix) {
        close(found);
        return None;
    }
    Some(found)
}

pub fn left_running(dir: &Path) -> Option<Running> {
    let (port, path) = active_port(dir).filter(|(port, path)| is_ours(*port, path))?;
    Some(Running {
        reach: Reach::Port(port),
        life: Life::Found(port, path),
    })
}

/// How a Chrome is started.
#[derive(Default)]
pub struct Start<'a> {
    pub url: Option<&'a str>,
    /// With no window, whether or not this computer has a screen.
    pub hidden: bool,
    /// What the browser calls itself, when that isn't what it is.
    pub user_agent: Option<&'a str>,
}

pub fn launch(dir: &Path, start: Start) -> Result<Running, String> {
    let bin = find().ok_or(
        "no Chrome found: install Google Chrome (or Chromium, Microsoft Edge or Brave) for agents to use",
    )?;
    let _ = std::fs::remove_file(dir.join(PORT_FILE));
    super::prefs::no_saved_passwords(dir);
    let mut command = crate::osproc::command(&bin);
    command
        .arg(format!("--user-data-dir={}", dir.display()))
        .args(["--no-first-run", "--no-default-browser-check"]);
    if start.hidden || no_screen() {
        command.arg("--headless=new");
    }
    if start.hidden {
        command.arg(HIDDEN_SIZE);
    }
    if as_root() {
        command.arg("--no-sandbox");
    }
    if let Some(name) = start.user_agent {
        command.arg(format!("--user-agent={name}"));
    }
    command.args(start.url);
    command
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    start_up(command, dir).map_err(|why| match why {
        Failed::ToStart(e) => format!("start {}: {e}", bin.display()),
        Failed::Quit(status) => format!("Chrome quit as it started ({status})"),
        Failed::ToAnswer => "Chrome didn't answer lpm in time".into(),
    })
}

enum Failed {
    ToStart(std::io::Error),
    Quit(std::process::ExitStatus),
    ToAnswer,
}

#[cfg(unix)]
fn start_up(mut command: Command, _dir: &Path) -> Result<Running, Failed> {
    let (mut child, link) = super::pipe::spawn(&mut command).map_err(Failed::ToStart)?;
    if link
        .call("Browser.getVersion", serde_json::json!({}), START_LIMIT)
        .is_ok()
    {
        return Ok(Running {
            reach: Reach::Pipe(link),
            life: Life::Started(child),
        });
    }
    // It answers nothing once it's gone, a moment before it can be reaped.
    std::thread::sleep(POLL);
    if let Ok(Some(status)) = child.try_wait() {
        return Err(Failed::Quit(status));
    }
    let _ = child.kill();
    let _ = child.wait();
    Err(Failed::ToAnswer)
}

#[cfg(windows)]
fn start_up(mut command: Command, dir: &Path) -> Result<Running, Failed> {
    let mut child = command
        .arg("--remote-debugging-port=0")
        .spawn()
        .map_err(Failed::ToStart)?;
    let started = Instant::now();
    while started.elapsed() < START_LIMIT {
        if let Ok(Some(status)) = child.try_wait() {
            return Err(Failed::Quit(status));
        }
        if let Some(Running { reach, .. }) = left_running(dir) {
            return Ok(Running {
                reach,
                life: Life::Started(child),
            });
        }
        std::thread::sleep(POLL);
    }
    let _ = child.kill();
    let _ = child.wait();
    Err(Failed::ToAnswer)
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
pub fn show(dir: &Path, reach: &Reach, url: Option<&str>) -> Result<(), String> {
    if no_screen() {
        return match url {
            Some(url) => reach.open(url, false).map(|_| ()),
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
    let _ = running
        .reach
        .call("Browser.close", serde_json::json!({}), ANSWER_WAIT);
    let deadline = Instant::now() + CLOSE_LIMIT;
    while Instant::now() < deadline && running.alive() {
        std::thread::sleep(POLL);
    }
    if let Life::Started(child) = &mut running.life {
        if matches!(child.try_wait(), Ok(None)) {
            let _ = child.kill();
        }
        let _ = child.wait();
    }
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
    super::byport::browser_path(port).is_some_and(|now| now == path)
}

pub fn find() -> Option<PathBuf> {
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
