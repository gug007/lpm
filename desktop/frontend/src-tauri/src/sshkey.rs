//! lpm's own SSH key, for servers someone first reaches with a password.
//!
//! The password is used once, to add this key to the server's
//! `authorized_keys`; every connection after that — the forward, updates,
//! reconnects after a restart — signs in with the key and nobody is asked
//! again. One key for every server, kept under `~/.lpm/ssh` with no passphrase,
//! because the app has to use it unattended.

use std::path::PathBuf;
use std::sync::Mutex;

const FILE: &str = "lpm_ed25519";

static CREATING: Mutex<()> = Mutex::new(());

pub fn path() -> PathBuf {
    crate::config::lpm_dir().join("ssh").join(FILE)
}

/// The key's public line (`ssh-ed25519 AAAA… comment`), creating the key first
/// when there isn't one yet.
pub fn ensure() -> Result<String, String> {
    let _guard = CREATING.lock().unwrap_or_else(|e| e.into_inner());
    let key = path();
    let public = key.with_extension("pub");
    if !key.exists() {
        create(&key)?;
    } else if !public.exists() {
        let out = crate::osproc::command("ssh-keygen")
            .arg("-y")
            .arg("-f")
            .arg(&key)
            .output()
            .map_err(|e| format!("could not run ssh-keygen: {e}"))?;
        if !out.status.success() {
            return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
        }
        std::fs::write(&public, &out.stdout).map_err(|e| e.to_string())?;
    }
    let line = std::fs::read_to_string(&public).map_err(|e| e.to_string())?;
    let line = line.trim().to_string();
    if blob(&line).is_none() {
        return Err(format!("{} is not a public key", public.display()));
    }
    Ok(line)
}

fn create(key: &std::path::Path) -> Result<(), String> {
    let dir = key.parent().ok_or("no folder for lpm's SSH key")?;
    let mut builder = std::fs::DirBuilder::new();
    crate::fsperm::dir_mode(builder.recursive(true), 0o700)
        .create(dir)
        .map_err(|e| format!("could not create {}: {e}", dir.display()))?;
    let comment = format!("lpm@{}", crate::sys::machine_name());
    let out = crate::osproc::command("ssh-keygen")
        .args(["-q", "-t", "ed25519", "-N", "", "-C", &comment, "-f"])
        .arg(key)
        .stdin(std::process::Stdio::null())
        .output()
        .map_err(|e| format!("could not run ssh-keygen: {e}"))?;
    if !out.status.success() {
        return Err(format!(
            "could not create lpm's SSH key: {}",
            String::from_utf8_lossy(&out.stderr).trim()
        ));
    }
    Ok(())
}

/// The base64 part, which is the key itself: the comment differs between
/// machines and can be edited by hand on the server.
fn blob(line: &str) -> Option<&str> {
    let mut parts = line.split_whitespace();
    let kind = parts.next()?;
    let blob = parts.next()?;
    (kind.starts_with("ssh-") || kind.starts_with("ecdsa-")).then_some(blob)
}

/// Add `line` to the login's `authorized_keys` unless it is already there. Runs
/// under `sh` whatever the login shell is, and with umask 077 so a `.ssh` it
/// has to create gets the permissions sshd insists on. A file that doesn't end
/// in a newline gets one first, or the key would be glued to the last line.
pub fn authorize_command(line: &str) -> String {
    let blob = blob(line).unwrap_or(line);
    let script = format!(
        "umask 077; mkdir -p \"$HOME/.ssh\" && f=\"$HOME/.ssh/authorized_keys\"; \
         if ! grep -qF {blob} \"$f\" 2>/dev/null; then \
         if [ -s \"$f\" ] && [ -n \"$(tail -c 1 \"$f\")\" ]; then echo >> \"$f\"; fi; \
         printf '%s\\n' {line} >> \"$f\"; fi",
        blob = crate::config::shell_quote(blob),
        line = crate::config::shell_quote(line),
    );
    format!("sh -c {}", crate::config::shell_quote(&script))
}

#[cfg(test)]
mod tests {
    use super::*;

    const LINE: &str = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl lpm@Alex's MacBook";

    #[test]
    fn the_key_is_matched_by_its_blob_not_its_comment() {
        assert_eq!(
            blob(LINE),
            Some("AAAAC3NzaC1lZDI1NTE5AAAAIOMqqnkVzrm0SdG6UOoqKLsabgH5C9okWi0dh2l9GKJl")
        );
        assert_eq!(blob("not a key"), None);
    }

    #[cfg(unix)]
    fn authorize_in(home: &std::path::Path) {
        let status = std::process::Command::new("/bin/sh")
            .arg("-c")
            .arg(authorize_command(LINE))
            .env("HOME", home)
            .status()
            .unwrap();
        assert!(status.success());
    }

    // What actually runs on the server, against a fake home: created with the
    // modes sshd accepts, added once however often setup runs, and never glued
    // onto a last line that had no newline.
    #[cfg(unix)]
    #[test]
    fn the_key_is_added_once_and_on_its_own_line() {
        use std::os::unix::fs::PermissionsExt;
        let home = tempfile::tempdir().unwrap();
        authorize_in(home.path());
        authorize_in(home.path());
        let file = home.path().join(".ssh/authorized_keys");
        assert_eq!(std::fs::read_to_string(&file).unwrap(), format!("{LINE}\n"));
        let mode = |p: &std::path::Path| std::fs::metadata(p).unwrap().permissions().mode() & 0o777;
        assert_eq!(mode(&home.path().join(".ssh")), 0o700);
        assert_eq!(mode(&file), 0o600);

        std::fs::write(&file, "ssh-rsa AAAAB3Nza other@box").unwrap();
        authorize_in(home.path());
        assert_eq!(
            std::fs::read_to_string(&file).unwrap(),
            format!("ssh-rsa AAAAB3Nza other@box\n{LINE}\n")
        );
    }
}
