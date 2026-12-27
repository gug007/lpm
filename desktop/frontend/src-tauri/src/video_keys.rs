//! The cloud voices' API keys, kept where explaincast reads them: each under its
//! provider's account, "openai", "gemini" or "google-cloud".

#[cfg(any(target_os = "macos", windows))]
const SERVICE: &str = "explaincast";

pub(crate) use store::{delete, get, has, set};

// The item explaincast's scripts read with `security find-generic-password`.
// It is written by `security` too: an item lpm wrote itself would make macOS
// ask before explaincast could read it.
#[cfg(target_os = "macos")]
mod store {
    use super::SERVICE;
    use std::io::Write;
    use std::process::Stdio;

    const SECURITY: &str = "/usr/bin/security";

    pub fn has(account: &str) -> bool {
        crate::osproc::command(SECURITY)
            .args(["find-generic-password", "-s", SERVICE, "-a", account])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status()
            .is_ok_and(|s| s.success())
    }

    // Read here only to ask Google for its voice list; never sent to the window.
    pub fn get(account: &str) -> Option<String> {
        let out = crate::osproc::command(SECURITY)
            .args(["find-generic-password", "-s", SERVICE, "-a", account, "-w"])
            .stderr(Stdio::null())
            .output()
            .ok()?;
        let key = String::from_utf8(out.stdout).ok()?.trim().to_string();
        (out.status.success() && !key.is_empty()).then_some(key)
    }

    // The key goes to `security -i` on its stdin, never in an argument a
    // process list would show.
    pub fn set(account: &str, key: &str) -> Result<(), String> {
        let mut child = crate::osproc::command(SECURITY)
            .arg("-i")
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .spawn()
            .map_err(|e| format!("couldn't run security: {e}"))?;
        let line = format!("add-generic-password -s {SERVICE} -a {account} -U -w \"{key}\"\n");
        child
            .stdin
            .take()
            .ok_or("couldn't talk to security")?
            .write_all(line.as_bytes())
            .map_err(|e| e.to_string())?;
        let out = child.wait_with_output().map_err(|e| e.to_string())?;
        if has(account) {
            return Ok(());
        }
        let said = String::from_utf8_lossy(&out.stderr).trim().to_string();
        Err(if said.is_empty() {
            "The Keychain didn't save the key".into()
        } else {
            said
        })
    }

    // `security` exits 44 when there's no such item: already gone.
    pub fn delete(account: &str) -> Result<(), String> {
        let out = crate::osproc::command(SECURITY)
            .args(["delete-generic-password", "-s", SERVICE, "-a", account])
            .stdout(Stdio::null())
            .stderr(Stdio::piped())
            .output()
            .map_err(|e| e.to_string())?;
        if out.status.success() || out.status.code() == Some(44) {
            Ok(())
        } else {
            Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
        }
    }
}

// The credential explaincast's scripts read, named "explaincast/openai".
#[cfg(windows)]
mod store {
    use super::SERVICE;
    use crate::wincred;

    pub fn has(account: &str) -> bool {
        get(account).is_some()
    }

    pub fn get(account: &str) -> Option<String> {
        let bytes = wincred::read(SERVICE, account).ok().flatten()?;
        let key = String::from_utf8(bytes).ok()?.trim().to_string();
        (!key.is_empty()).then_some(key)
    }

    pub fn set(account: &str, key: &str) -> Result<(), String> {
        let label = format!("{SERVICE} {account}");
        wincred::write(SERVICE, account, &label, key.as_bytes())
    }

    pub fn delete(account: &str) -> Result<(), String> {
        wincred::delete(SERVICE, account)
    }
}

// The file explaincast's scripts read, which only the user can.
#[cfg(all(unix, not(target_os = "macos")))]
mod store {
    use std::path::{Path, PathBuf};

    fn folder() -> Option<PathBuf> {
        Some(crate::explaincast_dirs::config()?.join("keys"))
    }

    pub fn has(account: &str) -> bool {
        get(account).is_some()
    }

    pub fn get(account: &str) -> Option<String> {
        read(&folder()?, account)
    }

    pub fn set(account: &str, key: &str) -> Result<(), String> {
        write(&folder().ok_or("No settings folder")?, account, key)
            .map_err(|e| format!("Couldn't save the key: {e}"))
    }

    pub fn delete(account: &str) -> Result<(), String> {
        let Some(file) = folder().map(|dir| dir.join(account)) else {
            return Ok(());
        };
        match std::fs::remove_file(file) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(e.to_string()),
            _ => Ok(()),
        }
    }

    fn read(folder: &Path, account: &str) -> Option<String> {
        let key = std::fs::read_to_string(folder.join(account)).ok()?;
        let key = key.trim();
        (!key.is_empty()).then(|| key.to_string())
    }

    fn write(folder: &Path, account: &str, key: &str) -> std::io::Result<()> {
        crate::fsperm::dir_mode(std::fs::DirBuilder::new().recursive(true), 0o700)
            .create(folder)?;
        let line = format!("{key}\n");
        crate::fsatomic::write(
            &folder.join(account),
            line.as_bytes(),
            crate::fsatomic::Mode::Exact(0o600),
        )
    }

    #[cfg(test)]
    mod tests {
        use super::*;

        #[test]
        fn a_key_is_kept_for_the_user_alone() {
            let home = tempfile::tempdir().unwrap();
            let folder = home.path().join("keys");
            assert_eq!(read(&folder, "openai"), None);
            write(&folder, "openai", "sk-first").unwrap();
            write(&folder, "openai", "sk-second").unwrap();
            assert_eq!(read(&folder, "openai").as_deref(), Some("sk-second"));
            let mode = |path: &Path| crate::fsperm::mode(&path.metadata().unwrap()) & 0o777;
            assert_eq!(mode(&folder.join("openai")), 0o600);
            assert_eq!(mode(&folder), 0o700);
        }
    }
}
