// The console host behind a Windows terminal. Windows 10's own (conhost.exe in
// System32) keeps a program's mouse requests to itself and drops the mouse
// reports a terminal sends back, so a full-screen agent in a tab never gets a
// click, a wheel turn or a drag: a selection there can't scroll past the
// screen, and Ctrl+C on it reaches the agent as a quit. Windows 11's passes
// both on.
//
// Microsoft publishes a current host for apps to ship: conpty.dll, which starts
// the OpenConsole.exe beside it. A Windows build carries the pair in `conpty`
// beside the app (scripts/stage-conpty.mjs), and the copy of the app that
// terminals and services run from (daemonlaunch.rs) gets a pair of its own, so
// an installer never finds the app's in use and one build's library never
// starts another's host.
//
// portable-pty calls whichever conpty.dll the loader hands it, and a module
// already loaded wins over the search path, so loading the pair's by its full
// path before the first pty settles which. Without a pair nothing is loaded and
// the system's host runs, as it did before.
#[cfg(any(windows, test))]
use std::fs;
#[cfg(any(windows, test))]
use std::path::{Path, PathBuf};

#[cfg(any(windows, test))]
const FOLDER: &str = "conpty";
#[cfg(any(windows, test))]
const LIBRARY: &str = "conpty.dll";
#[cfg(any(windows, test))]
const FILES: [&str; 2] = [LIBRARY, "OpenConsole.exe"];

/// Every pty opens through this, so the console host is settled first.
pub fn pty_system() -> Box<dyn portable_pty::PtySystem + Send> {
    #[cfg(windows)]
    load();
    portable_pty::native_pty_system()
}

#[cfg(windows)]
fn load() {
    use std::os::windows::ffi::OsStrExt;
    use windows_sys::Win32::System::LibraryLoader::LoadLibraryW;
    static LOADED: std::sync::Once = std::sync::Once::new();
    LOADED.call_once(|| {
        let Some(dir) = std::env::current_exe().ok().and_then(|exe| pair_dir(&exe)) else {
            return;
        };
        let library: Vec<u16> = dir
            .join(LIBRARY)
            .as_os_str()
            .encode_wide()
            .chain([0])
            .collect();
        unsafe { LoadLibraryW(library.as_ptr()) };
    });
}

/// The pair `exe` runs with: its own when it is a copy, else the installed one.
/// Half a pair is none: the library alone would start the system's host.
#[cfg(any(windows, test))]
fn pair_dir(exe: &Path) -> Option<PathBuf> {
    let installed = exe.parent()?.join(FOLDER);
    [exe.with_extension(FOLDER), installed]
        .into_iter()
        .find(|dir| FILES.iter().all(|file| dir.join(file).is_file()))
}

/// Give `copy`, a copy of `exe`, the pair `exe` runs with.
#[cfg(any(windows, test))]
pub fn copy_for(exe: &Path, copy: &Path) {
    let Some(from) = pair_dir(exe) else {
        return;
    };
    let to = copy.with_extension(FOLDER);
    if from == to {
        return;
    }
    let copied = |file: &str| {
        let size = |dir: &Path| fs::metadata(dir.join(file)).map(|m| m.len()).ok();
        size(&to).is_some() && size(&to) == size(&from)
    };
    if FILES.iter().all(|file| copied(file)) || fs::create_dir_all(&to).is_err() {
        return;
    }
    for file in FILES {
        if copied(file) {
            continue;
        }
        let staging = to.join(format!("{file}.{}.tmp", std::process::id()));
        let moved =
            fs::copy(from.join(file), &staging).and_then(|_| fs::rename(&staging, to.join(file)));
        if moved.is_err() {
            let _ = fs::remove_file(&staging);
        }
    }
}

/// Delete the pairs in `dir` whose copy of the app is gone.
#[cfg(any(windows, test))]
pub fn prune(dir: &Path, prefix: &str) {
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let ours = entry.file_name().to_string_lossy().starts_with(prefix)
            && path.extension().is_some_and(|e| e == FOLDER);
        if ours && !path.with_extension("exe").exists() {
            let _ = fs::remove_dir_all(&path);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn pair(dir: &Path, bytes: &[u8]) {
        fs::create_dir_all(dir).unwrap();
        for file in FILES {
            fs::write(dir.join(file), bytes).unwrap();
        }
    }

    #[test]
    fn the_app_runs_with_the_pair_installed_beside_it() {
        let dir = tempfile::tempdir().unwrap();
        let exe = dir.path().join("lpm-desktop.exe");
        assert_eq!(pair_dir(&exe), None);
        pair(&dir.path().join("conpty"), b"installed");
        assert_eq!(pair_dir(&exe), Some(dir.path().join("conpty")));
    }

    #[test]
    fn a_copy_runs_with_its_own_pair() {
        let dir = tempfile::tempdir().unwrap();
        let copy = dir.path().join("lpm-sessiond-1-abcd.exe");
        pair(&dir.path().join("conpty"), b"another build");
        pair(
            &dir.path().join("lpm-sessiond-1-abcd.conpty"),
            b"this build",
        );
        assert_eq!(
            pair_dir(&copy),
            Some(dir.path().join("lpm-sessiond-1-abcd.conpty"))
        );
    }

    #[test]
    fn half_a_pair_is_none() {
        let dir = tempfile::tempdir().unwrap();
        let exe = dir.path().join("lpm-desktop.exe");
        fs::create_dir_all(dir.path().join("conpty")).unwrap();
        fs::write(dir.path().join("conpty").join(LIBRARY), b"library").unwrap();
        assert_eq!(pair_dir(&exe), None);
    }

    #[test]
    fn a_copy_of_the_app_gets_the_apps_pair() {
        let dir = tempfile::tempdir().unwrap();
        let exe = dir.path().join("app").join("lpm-desktop.exe");
        pair(&dir.path().join("app").join("conpty"), b"pair");
        let copy = dir.path().join("bin").join("lpm-sessiond-1-abcd.exe");
        fs::create_dir_all(copy.parent().unwrap()).unwrap();

        copy_for(&exe, &copy);
        let own = dir.path().join("bin").join("lpm-sessiond-1-abcd.conpty");
        assert_eq!(pair_dir(&copy), Some(own.clone()));
        for file in FILES {
            assert_eq!(fs::read(own.join(file)).unwrap(), b"pair");
        }

        // A second launch finds it complete and leaves it alone.
        fs::write(own.join(LIBRARY), b"kept").unwrap();
        copy_for(&exe, &copy);
        assert_eq!(fs::read(own.join(LIBRARY)).unwrap(), b"kept");
    }

    #[test]
    fn a_copy_started_by_a_copy_gets_that_copys_pair() {
        let dir = tempfile::tempdir().unwrap();
        let first = dir.path().join("lpm-sessiond-1-abcd.exe");
        pair(&dir.path().join("lpm-sessiond-1-abcd.conpty"), b"pair");
        copy_for(&first, &first);
        let second = dir.path().join("lpm-sessiond-1-ef01.exe");
        copy_for(&first, &second);
        assert_eq!(
            pair_dir(&second),
            Some(dir.path().join("lpm-sessiond-1-ef01.conpty"))
        );
    }

    #[test]
    fn an_app_without_a_pair_gives_its_copy_none() {
        let dir = tempfile::tempdir().unwrap();
        let exe = dir.path().join("app").join("lpm-desktop.exe");
        let copy = dir.path().join("bin").join("lpm-sessiond-1-abcd.exe");
        copy_for(&exe, &copy);
        assert!(!dir.path().join("bin").exists());
    }

    #[test]
    fn pruning_takes_the_pairs_whose_copy_is_gone() {
        let dir = tempfile::tempdir().unwrap();
        let at = |name: &str| dir.path().join(name);
        fs::write(at("lpm-sessiond-2-kept.exe"), b"exe").unwrap();
        pair(&at("lpm-sessiond-2-kept.conpty"), b"pair");
        pair(&at("lpm-sessiond-1-gone.conpty"), b"pair");
        pair(&at("someone-elses.conpty"), b"pair");
        pair(&at("lpm-sessiond-1-gone.other"), b"pair");

        prune(dir.path(), "lpm-sessiond-");
        assert!(at("lpm-sessiond-2-kept.conpty").exists());
        assert!(!at("lpm-sessiond-1-gone.conpty").exists());
        assert!(at("someone-elses.conpty").exists());
        assert!(at("lpm-sessiond-1-gone.other").exists());
    }
}
