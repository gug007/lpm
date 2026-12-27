//! What the user's login shell exports. An app started from the Dock has almost
//! none of it, and the startup files that set it can take seconds, so the shell is
//! run once per launch, in the background, for everything lpm asks about. The PATH
//! it gave last time is what the next launch starts with.
use crate::sys::login_shell;
use std::collections::HashMap;
use std::io::Read;
use std::process::Stdio;
use std::sync::{mpsc, OnceLock};
use std::time::Duration;

/// All that is read: the other variables can hold secrets.
const NAMES: &[&str] = &[
    "PATH",
    "CLAUDE_CONFIG_DIR",
    "CODEX_HOME",
    "GEMINI_CLI_HOME",
    "PI_CODING_AGENT_DIR",
    "XDG_CACHE_HOME",
    "XDG_CONFIG_HOME",
    "XDG_DATA_HOME",
    "XDG_STATE_HOME",
];

/// Startup files that load version managers on a busy computer take over 5s.
const LIMIT: Duration = Duration::from_secs(15);

const START: &str = "__LPM_ENV_START__";
const NEXT: &str = "__LPM_ENV_NEXT__";
const END: &str = "__LPM_ENV_END__";

type Env = HashMap<&'static str, String>;

static ENV: OnceLock<Env> = OnceLock::new();

/// What the login shell sets `name`, one of `NAMES`, to. The first to ask waits for
/// the shell, and so does whoever asks before it has answered.
pub(crate) fn exported(name: &str) -> Option<String> {
    debug_assert!(NAMES.contains(&name), "{name} isn't read");
    let env = ENV.get_or_init(|| read_shell(&login_shell(), LIMIT).unwrap_or_default());
    env.get(name).cloned()
}

/// The login shell's PATH, once it has said. Never on Windows, where Git Bash
/// writes it in a form only its own programs read.
pub(crate) fn path() -> Option<&'static str> {
    if cfg!(windows) {
        return None;
    }
    ENV.get()?.get("PATH").map(String::as_str)
}

/// `-i` is required: volta/nvm/fnm edit ~/.zshrc, sourced only when interactive.
/// Sentinels survive rc-file banner output; reading to the closing sentinel rather
/// than EOF avoids hanging when an rc leaves a daemon holding stdout (gitstatusd,
/// atuin). `limit` bounds a pathological rc.
fn read_shell(shell: &str, limit: Duration) -> Option<Env> {
    let values: Vec<String> = NAMES.iter().map(|n| format!("\"${{{n}:-}}\"")).collect();
    let format = vec!["%s"; NAMES.len()].join(NEXT);
    let mut child = crate::osproc::command(shell)
        .arg("-ilc")
        .arg(format!(
            "printf '{START}{format}{END}' {}",
            values.join(" ")
        ))
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .ok()?;
    let mut stdout = child.stdout.take()?;
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let mut said = Vec::new();
        let mut chunk = [0u8; 4096];
        while let Ok(n) = stdout.read(&mut chunk) {
            said.extend_from_slice(&chunk[..n]);
            let ended = said.windows(END.len()).any(|w| w == END.as_bytes());
            if n == 0 || ended || said.len() > 1 << 18 {
                break;
            }
        }
        let _ = tx.send(said);
    });
    let said = rx.recv_timeout(limit).ok();
    let _ = child.kill();
    let _ = child.wait();
    parse(&String::from_utf8_lossy(&said?))
}

fn parse(said: &str) -> Option<Env> {
    let (_, rest) = said.split_once(START)?;
    let (values, _) = rest.split_once(END)?;
    let set = NAMES.iter().copied().zip(values.split(NEXT));
    Some(
        set.filter(|(_, value)| !value.is_empty())
            .map(|(name, value)| (name, value.to_string()))
            .collect(),
    )
}

/// Put the login-shell PATH first, in the shell's own order, so the app resolves
/// `codex`/`node`/… to the same binaries the user's terminal does; the hardcoded
/// dirs only fill in behind it. Otherwise /opt/homebrew/bin outranks ~/.local/bin
/// and nvm, and a stale Homebrew copy of a CLI wins. Best-effort; no-op on failure.
#[cfg(unix)]
pub(crate) fn use_login_path() {
    /// For the one launch with no PATH from before to go by.
    const FIRST_LAUNCH: Duration = Duration::from_secs(2);

    let own = std::env::var("PATH").unwrap_or_default();
    let shell = login_shell();
    let before = kept::read(&shell);
    if let Some(path) = &before {
        put_first(path, &own);
    }
    let first_launch = before.is_none();
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        if let Some(path) = exported("PATH") {
            put_first(&path, &own);
            if before.as_ref() != Some(&path) {
                kept::write(&shell, &path);
            }
        }
        let _ = tx.send(());
    });
    if first_launch {
        let _ = rx.recv_timeout(FIRST_LAUNCH);
    }
}

/// Asks the login shell for its PATH again and takes that over: a program was put
/// in a folder its startup files add only once it's there, as ~/.local/bin often is.
#[cfg(target_os = "linux")]
pub(crate) fn reread_path() {
    let shell = login_shell();
    let path = read_shell(&shell, LIMIT).and_then(|mut env| env.remove("PATH"));
    if let Some(path) = path {
        put_first(&path, &std::env::var("PATH").unwrap_or_default());
        kept::write(&shell, &path);
    }
}

/// Only ever replaces a PATH that is set, and only with a different one: changing
/// the environment beside other threads isn't safe everywhere, adding to it least.
#[cfg(unix)]
fn put_first(login: &str, own: &str) {
    let merged = login_path_first(login, own, |dir| std::path::Path::new(dir).is_dir());
    if std::env::var("PATH").is_ok_and(|now| now != merged) {
        std::env::set_var("PATH", merged);
    }
}

#[cfg(unix)]
fn login_path_first(login: &str, own: &str, is_dir: impl Fn(&str) -> bool) -> String {
    let mut seen = std::collections::HashSet::new();
    let login_dirs = login
        .split(':')
        .filter(|dir| std::path::Path::new(dir).is_absolute() && is_dir(dir));
    let own_dirs = own.split(':').filter(|dir| !dir.is_empty());
    login_dirs
        .chain(own_dirs)
        .filter(|dir| seen.insert(*dir))
        .collect::<Vec<_>>()
        .join(":")
}

/// The last PATH the shell gave, under the shell it came from.
#[cfg(unix)]
mod kept {
    use std::path::PathBuf;

    fn file() -> PathBuf {
        crate::config::lpm_dir().join("login-path")
    }

    pub(super) fn read(shell: &str) -> Option<String> {
        parse(&std::fs::read_to_string(file()).ok()?, shell)
    }

    pub(super) fn parse(text: &str, shell: &str) -> Option<String> {
        let (from, path) = text.split_once('\n')?;
        (from == shell && !path.is_empty()).then(|| path.to_string())
    }

    pub(super) fn write(shell: &str, path: &str) {
        let _ = std::fs::write(file(), format!("{shell}\n{path}"));
    }
}

#[cfg(test)]
#[path = "login_env_tests.rs"]
mod tests;
