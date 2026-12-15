// Which Python Kokoro runs under. lpm installs it into its own environment
// (kokoro_venv.rs), but earlier versions installed it into whichever `python3`
// came first on PATH, and installing another Python (Homebrew pulls one in for
// any formula that needs it) puts a `python3` without Kokoro in front of that
// one. So every Python is asked, and the first that has Kokoro runs it.

use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::sync::{Mutex, MutexGuard};

/// Finds both modules without importing them: importing Kokoro loads torch,
/// which takes seconds.
const PROBE: &str = "import importlib.util as u, sys; sys.exit(not (u.find_spec('kokoro') and u.find_spec('soundfile')))";

/// What speaking imports: whether Kokoro runs, not only whether it's there.
pub const IMPORTS: &str = "from kokoro import KPipeline; import soundfile";

static CHANGING: Mutex<()> = Mutex::new(());

/// Held while Kokoro is installed or removed. Two pips in one environment move
/// the files the other is writing and both fail, so a second request waits.
pub fn changing() -> MutexGuard<'static, ()> {
    CHANGING.lock().unwrap_or_else(|e| e.into_inner())
}

/// python.org's Windows installer puts `python` on PATH, not `python3`.
pub const DEFAULT: &str = if cfg!(windows) { "python" } else { "python3" };

/// The first Python that has Kokoro: lpm's own environment, then the one
/// `python3` names, then every other Python on PATH.
pub fn find() -> Option<PathBuf> {
    let mut all = Vec::new();
    #[cfg(unix)]
    all.push(crate::kokoro_venv::venv_python());
    all.extend(on_path());
    all.into_iter().find(|p| p.is_file() && runs(p, PROBE))
}

/// Every Python on PATH, each binary once, the one `python3` names first.
pub fn on_path() -> Vec<PathBuf> {
    let mut found: Vec<PathBuf> = crate::sys::find_on_path(DEFAULT).into_iter().collect();
    let dirs = std::env::var_os("PATH")
        .map(|p| std::env::split_paths(&p).collect::<Vec<_>>())
        .unwrap_or_default();
    for dir in dirs {
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        let mut names: Vec<String> = entries
            .flatten()
            .filter_map(|e| e.file_name().into_string().ok())
            .filter(|n| is_python(n))
            .collect();
        names.sort();
        found.extend(names.into_iter().map(|n| dir.join(n)));
    }
    let mut seen = HashSet::new();
    found.retain(|p| {
        p.is_file()
            && usable(p)
            && seen.insert(std::fs::canonicalize(p).unwrap_or_else(|_| p.clone()))
    });
    found
}

/// `python` runs `code` and exits 0.
pub fn runs(python: &Path, code: &str) -> bool {
    crate::osproc::command(python)
        .args(["-c", code])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .is_ok_and(|s| s.success())
}

/// `(major, minor)` of `python`.
#[cfg(unix)]
pub fn version(python: &Path) -> Option<(u32, u32)> {
    let out = crate::osproc::command(python)
        .args(["-c", "import sys; print(*sys.version_info[:2])"])
        .stdin(Stdio::null())
        .stderr(Stdio::null())
        .output()
        .ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8(out.stdout).ok()?;
    let mut parts = text.split_whitespace().map(|n| n.parse().ok());
    Some((parts.next()??, parts.next()??))
}

#[cfg(unix)]
fn is_python(name: &str) -> bool {
    name == "python3"
        || name
            .strip_prefix("python3.")
            .is_some_and(|minor| !minor.is_empty() && minor.bytes().all(|b| b.is_ascii_digit()))
}

#[cfg(windows)]
fn is_python(name: &str) -> bool {
    name.eq_ignore_ascii_case("python.exe") || name.eq_ignore_ascii_case("python3.exe")
}

/// /usr/bin/python3 on a Mac is a stand-in for the developer tools' Python:
/// without them, running it opens Apple's install prompt instead.
#[cfg(target_os = "macos")]
fn usable(python: &Path) -> bool {
    if python.parent() != Some(Path::new("/usr/bin")) {
        return true;
    }
    crate::osproc::command("/usr/bin/xcode-select")
        .arg("-p")
        .stderr(Stdio::null())
        .output()
        .ok()
        .filter(|out| out.status.success())
        .and_then(|out| String::from_utf8(out.stdout).ok())
        .is_some_and(|dir| Path::new(dir.trim()).join("usr/bin/python3").exists())
}

#[cfg(not(target_os = "macos"))]
fn usable(_python: &Path) -> bool {
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(unix)]
    #[test]
    fn versioned_pythons_count_and_their_tools_do_not() {
        for name in ["python3", "python3.9", "python3.12", "python3.15"] {
            assert!(is_python(name), "{name}");
        }
        for name in [
            "python",
            "python3.",
            "python3.15t",
            "python3.13-config",
            "python3-config",
            "pip3",
        ] {
            assert!(!is_python(name), "{name}");
        }
    }

    #[cfg(windows)]
    #[test]
    fn python_exe_counts_in_any_case() {
        assert!(is_python("python.exe"));
        assert!(is_python("Python3.EXE"));
        assert!(!is_python("pythonw.exe"));
    }
}
