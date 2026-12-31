//! lpm is closed and a command needs it: in a terminal, offer to open it, wait
//! until it answers and go on with what was typed.

use crate::config::Ctx;
use crate::error::RunError;
use crate::statussock::{self, Reach};
use crate::term;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

const ANSWERS_WITHIN: Duration = Duration::from_secs(30);
const LOOK_EVERY: Duration = Duration::from_millis(250);

/// Whether lpm is now open. False when nobody could be asked, or said no.
pub fn offered(ctx: &Ctx) -> Result<bool, RunError> {
    if !term::can_ask(wants_json(std::env::args())) || !has_window() || !is_the_apps_own(ctx) {
        return Ok(false);
    }
    if !term::confirmed("lpm isn't running. Open it now?", term::Default::Yes) {
        return Ok(false);
    }
    eprintln!("opening lpm…");
    if !open() {
        return Err(RunError::Internal(
            "couldn't open lpm — open it yourself, then try again".into(),
        ));
    }
    let opened = Instant::now();
    if answers(ctx, opened) {
        return Ok(true);
    }
    Err(RunError::Internal(format!(
        "lpm didn't answer within {} seconds of opening it — try again once its window is up",
        ANSWERS_WITHIN.as_secs()
    )))
}

/// What follows `--` belongs to the command that `exec` runs.
fn wants_json(args: impl Iterator<Item = String>) -> bool {
    args.take_while(|arg| arg != "--")
        .any(|arg| arg == "--json")
}

/// lpm on a server has no window for anyone to open.
fn has_window() -> bool {
    if let Ok(headless) = std::env::var("LPM_HEADLESS") {
        if matches!(headless.trim(), "1" | "true" | "yes") {
            return false;
        }
    }
    if !cfg!(all(unix, not(target_os = "macos"))) {
        return true;
    }
    let shown = ["DISPLAY", "WAYLAND_DISPLAY"]
        .iter()
        .any(|name| std::env::var_os(name).is_some_and(|value| !value.is_empty()));
    shown && !program().is_some_and(|exe| exe.starts_with("/opt/lpm"))
}

/// The installed lpm answers on its own socket only, so one that is asked for on
/// another (a build of lpm on its own data) can't be opened from here.
fn is_the_apps_own(ctx: &Ctx) -> bool {
    let home = dirs::home_dir().unwrap_or_default().join(".lpm");
    ctx.lpm_dir == home && ctx.socket_path() == home.join("lpm.sock")
}

fn program() -> Option<PathBuf> {
    dunce::canonicalize(std::env::current_exe().ok()?).ok()
}

/// The app this command came with, `…/lpm.app` around its `Contents/MacOS`.
fn bundle(program: &Path) -> Option<&Path> {
    let app = program.ancestors().nth(3)?;
    (app.extension()? == "app").then_some(app)
}

fn open() -> bool {
    let mut opener = opener();
    opener
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|status| status.success())
}

/// Leaves this terminal in front where the system lets it.
fn opener() -> Command {
    if cfg!(target_os = "macos") {
        let mut open = Command::new("open");
        open.arg("-g");
        match program().as_deref().and_then(bundle) {
            Some(app) => open.arg(app),
            None => open.args(["-b", "cx.lpm.desktop"]),
        };
        return open;
    }
    // The lpm:// links the app registers when it's installed.
    let link = "lpm://open";
    if cfg!(windows) {
        let mut open = Command::new("rundll32");
        open.args(["url.dll,FileProtocolHandler", link]);
        return open;
    }
    let mut open = Command::new("xdg-open");
    open.arg(link);
    open
}

/// Whether lpm answers in time. Its socket comes up before its window, which the
/// commands about tabs need: that gets the rest of the time, and no more.
fn answers(ctx: &Ctx, since: Instant) -> bool {
    let socket = ctx.socket_path();
    let mut up = false;
    while since.elapsed() < ANSWERS_WITHIN {
        up = up || statussock::reach(&socket, Duration::from_secs(2)) == Reach::Up;
        if up && statussock::window_ready(&socket) != Some(false) {
            return true;
        }
        std::thread::sleep(LOOK_EVERY);
    }
    up
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn json_counts_only_when_it_is_lpms_own() {
        let json = |line: &str| wants_json(line.split(' ').map(String::from));
        assert!(json("lpm start web --json"));
        assert!(!json("lpm start web"));
        assert!(!json("lpm exec --on mini -- npm ls --json"));
    }

    #[test]
    fn the_command_opens_the_app_it_came_in() {
        let of = |path: &str| bundle(Path::new(path)).map(Path::to_path_buf);
        assert_eq!(
            of("/Applications/lpm.app/Contents/MacOS/lpm-cli"),
            Some("/Applications/lpm.app".into())
        );
        assert_eq!(of("/work/lpm/cli/target/debug/lpm"), None);
    }

    #[test]
    fn another_data_folder_is_not_the_apps_own() {
        let ctx = |lpm_dir: PathBuf, socket: Option<&str>| Ctx {
            socket_override: socket.map(|name| lpm_dir.join(name)),
            lpm_dir,
        };
        let home = dirs::home_dir().unwrap().join(".lpm");
        assert!(is_the_apps_own(&ctx(home.clone(), None)));
        assert!(is_the_apps_own(&ctx(home.clone(), Some("lpm.sock"))));
        assert!(!is_the_apps_own(&ctx(home, Some("lpm-dev.sock"))));
        assert!(!is_the_apps_own(&ctx("/tmp/other".into(), None)));
    }
}
