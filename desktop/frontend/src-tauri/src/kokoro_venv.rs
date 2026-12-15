// Kokoro on macOS and Linux lives in its own Python virtual environment in the
// lpm directory. Homebrew's Python and the distributions' mark themselves
// externally managed (PEP 668), so `pip3 install` into them is refused, and
// pip itself is often missing on Linux.

use crate::kokoro_python;
use std::ops::RangeInclusive;
use std::path::PathBuf;
use std::process::Output;

/// The Pythons Kokoro's releases install on: 3.10 to 3.12 for the current
/// ones, 3.9 for the last that still took it. Past 3.12 its pinned packages
/// have nothing to install.
const SUPPORTED: RangeInclusive<(u32, u32)> = (3, 9)..=(3, 12);

fn venv_dir() -> PathBuf {
    crate::config::lpm_dir().join("kokoro")
}

pub fn venv_python() -> PathBuf {
    venv_dir().join("bin").join("python3")
}

pub fn install() -> Result<(), String> {
    let python = venv_python();
    // A request that waited for another's install finds Kokoro there.
    if kokoro_python::runs(&python, kokoro_python::IMPORTS) {
        return Ok(());
    }
    // Anything else there is an install that didn't finish, or a copy whose
    // base Python was removed since: pip would build on its half-written packages.
    let dir = venv_dir();
    let _ = std::fs::remove_dir_all(&dir);
    let pythons: Vec<_> = kokoro_python::on_path()
        .into_iter()
        .map(|p| {
            let version = kokoro_python::version(&p);
            (p, version)
        })
        .collect();
    let base = pick_base(&pythons).ok_or_else(no_python)?;
    let out = crate::osproc::command(&base)
        .arg("-m")
        .arg("venv")
        .arg(&dir)
        .output()
        .map_err(|e| format!("start {}: {e}", base.display()))?;
    if !out.status.success() {
        let _ = std::fs::remove_dir_all(&dir);
        return Err(venv_failed(&combined(&out)));
    }
    let out = crate::osproc::command(&python)
        .args([
            "-m",
            "pip",
            "install",
            "--disable-pip-version-check",
            "kokoro",
            "soundfile",
        ])
        .output()
        .map_err(|e| e.to_string())?;
    if !out.status.success() {
        let _ = std::fs::remove_dir_all(&dir);
        return Err(format!(
            "pip install failed: {}\n{}",
            out.status,
            combined(&out)
        ));
    }
    Ok(())
}

pub fn uninstall() -> Result<(), String> {
    match std::fs::remove_dir_all(venv_dir()) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(e) => Err(format!("remove {}: {e}", venv_dir().display())),
    }
}

/// The newest Python Kokoro supports, the earliest on PATH among equals; with
/// none, the first one, and pip says what's missing.
fn pick_base(pythons: &[(PathBuf, Option<(u32, u32)>)]) -> Option<PathBuf> {
    pythons
        .iter()
        .filter_map(|(p, v)| Some((p, (*v)?)))
        .filter(|(_, v)| SUPPORTED.contains(v))
        .min_by_key(|(_, v)| std::cmp::Reverse(*v))
        .map(|(p, _)| p.clone())
        .or_else(|| pythons.first().map(|(p, _)| p.clone()))
}

fn no_python() -> String {
    if cfg!(target_os = "macos") {
        "Kokoro needs Python 3. Install it (brew install python@3.12), then try again.".into()
    } else {
        "Kokoro needs Python 3. Install python3 and python3-venv with your package manager, then try again.".into()
    }
}

fn venv_failed(output: &str) -> String {
    if output.contains("ensurepip") {
        "Python can't create the environment Kokoro installs into. Install python3-venv with your package manager (on Debian and Ubuntu: sudo apt install python3-venv), then try again.".into()
    } else {
        format!("python3 -m venv failed:\n{output}")
    }
}

fn combined(out: &Output) -> String {
    let mut s = String::from_utf8_lossy(&out.stdout).into_owned();
    s.push_str(&String::from_utf8_lossy(&out.stderr));
    s
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn no_python_says_what_to_install() {
        let want = if cfg!(target_os = "macos") {
            "python@3.12"
        } else {
            "python3-venv"
        };
        assert!(no_python().contains(want));
    }

    #[test]
    fn a_missing_venv_module_says_what_to_install() {
        let ubuntu = "The virtual environment was not created successfully because ensurepip is not\navailable.";
        assert!(venv_failed(ubuntu).contains("sudo apt install python3-venv"));
        assert!(venv_failed("Error: [Errno 13] Permission denied")
            .starts_with("python3 -m venv failed"));
    }

    fn py(path: &str, version: Option<(u32, u32)>) -> (PathBuf, Option<(u32, u32)>) {
        (PathBuf::from(path), version)
    }

    #[test]
    fn the_base_is_the_newest_python_kokoro_supports() {
        let homebrew_only = [
            py("/opt/homebrew/bin/python3", Some((3, 15))),
            py("/opt/homebrew/bin/python3.13", Some((3, 13))),
            py("/usr/bin/python3", Some((3, 9))),
        ];
        assert_eq!(pick_base(&homebrew_only), Some("/usr/bin/python3".into()));

        let with_312 = [
            py("/opt/homebrew/bin/python3", Some((3, 15))),
            py("/opt/homebrew/bin/python3.12", Some((3, 12))),
            py("/usr/local/bin/python3.12", Some((3, 12))),
            py("/usr/bin/python3", Some((3, 9))),
        ];
        assert_eq!(
            pick_base(&with_312),
            Some("/opt/homebrew/bin/python3.12".into())
        );
    }

    #[test]
    fn with_no_supported_python_the_first_one_is_tried() {
        let pythons = [
            py("/usr/bin/python3", Some((3, 13))),
            py("/broken/python3", None),
        ];
        assert_eq!(pick_base(&pythons), Some("/usr/bin/python3".into()));
        assert_eq!(pick_base(&[]), None);
    }
}
