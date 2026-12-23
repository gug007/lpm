// Handing secrets to a shell. A service's command is a line typed into its pane,
// and an action's is an argument of its shell, so a value written there would sit
// in the scrollback, the logs, the shell's history and `ps`. The line only names
// where to read them, once:
// - on this Mac or Linux computer, a pipe only this user can open, so the values
//   never reach the disk;
// - on Windows and on an SSH project's host, a private file the line deletes as
//   it reads it, and which goes by itself when nothing does.
use crate::config::{self, SshSettings};
use std::collections::BTreeMap;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;

/// How long a line has to read what it was given: a pane's shell can take a
/// while to come up.
const WAITS: Duration = Duration::from_secs(60);

/// Where the shell that needs them runs.
#[derive(Clone, Copy)]
pub(crate) enum Place<'a> {
    Here,
    Host(&'a SshSettings),
    /// Inside a WSL distro, which reads this PC's files.
    #[cfg_attr(not(windows), allow(dead_code))]
    Distro,
}

impl<'a> Place<'a> {
    pub(crate) fn of(root: &str, ssh: Option<&'a SshSettings>) -> Self {
        match ssh {
            Some(ssh) => Place::Host(ssh),
            None if cfg!(windows) && crate::wsl::parse(root).is_some() => Place::Distro,
            None => Place::Here,
        }
    }
}

/// The start of a line for a shell at `place`, exporting `secrets` there. It
/// works once: run again it says so and fails.
pub(crate) fn line(place: Place, secrets: &BTreeMap<String, String>) -> Result<String, String> {
    let exports = config::build_local_script(secrets, "");
    let name = one_time_name()?;
    let path = match place {
        Place::Here => {
            let path = folder()?.join(name);
            offer(&path, exports)?;
            config::shell_quote(&crate::shellpath::shell_path(&path))
        }
        Place::Distro => {
            let path = folder()?.join(name);
            offer(&path, exports)?;
            let seen = crate::wsl::linux_path(&path.to_string_lossy())
                .ok_or("The project's Linux system can't read this PC's files.")?;
            config::shell_quote(&seen)
        }
        Place::Host(ssh) => {
            send(ssh, &name, &exports)?;
            format!("\"$HOME\"/{HOST_FOLDER}/{name}")
        }
    };
    Ok(reading(&path))
}

const HOST_FOLDER: &str = ".lpm/run";

fn reading(path: &str) -> String {
    format!(
        "eval \"$(command cat {path} 2>/dev/null || echo 'echo \"Start this from lpm again so it can read its secrets.\" >&2; false'; command rm -f {path})\""
    )
}

fn one_time_name() -> Result<String, String> {
    let mut raw = [0u8; 12];
    getrandom::fill(&mut raw).map_err(|e| format!("Couldn't hand over the secrets: {e}"))?;
    Ok(hex::encode(raw))
}

fn folder() -> Result<PathBuf, String> {
    let dir = if cfg!(test) {
        std::env::temp_dir().join(format!("lpm-test-run-{}", std::process::id()))
    } else {
        config::lpm_dir().join("run")
    };
    crate::fsperm::dir_mode(std::fs::DirBuilder::new().recursive(true), 0o700)
        .create(&dir)
        .map_err(|e| format!("Couldn't hand over the secrets: {e}"))?;
    Ok(dir)
}

#[cfg(unix)]
fn offer(path: &Path, exports: String) -> Result<(), String> {
    use std::os::unix::ffi::OsStrExt;
    let named = std::ffi::CString::new(path.as_os_str().as_bytes())
        .map_err(|_| "Couldn't hand over the secrets.".to_string())?;
    if unsafe { libc::mkfifo(named.as_ptr(), 0o600) } != 0 {
        let e = std::io::Error::last_os_error();
        return Err(format!("Couldn't hand over the secrets: {e}"));
    }
    let path = path.to_path_buf();
    std::thread::spawn(move || {
        feed(&path, exports.as_bytes(), WAITS);
        let _ = std::fs::remove_file(&path);
    });
    Ok(())
}

/// Writes to the pipe once something reads it. Opening one for writing without
/// waiting fails until then.
#[cfg(unix)]
fn feed(path: &Path, bytes: &[u8], waits: Duration) {
    use std::os::unix::fs::OpenOptionsExt;
    use std::os::unix::io::AsRawFd;
    let deadline = std::time::Instant::now() + waits;
    loop {
        let opened = std::fs::OpenOptions::new()
            .write(true)
            .custom_flags(libc::O_NONBLOCK)
            .open(path);
        match opened {
            Ok(mut pipe) => {
                unsafe { libc::fcntl(pipe.as_raw_fd(), libc::F_SETFL, 0) };
                let _ = pipe.write_all(bytes);
                return;
            }
            Err(e) if e.raw_os_error() != Some(libc::ENXIO) => return,
            Err(_) if std::time::Instant::now() >= deadline => return,
            Err(_) => std::thread::sleep(Duration::from_millis(30)),
        }
    }
}

#[cfg(windows)]
fn offer(path: &Path, exports: String) -> Result<(), String> {
    std::fs::write(path, exports).map_err(|e| format!("Couldn't hand over the secrets: {e}"))?;
    let path = path.to_path_buf();
    std::thread::spawn(move || {
        std::thread::sleep(WAITS);
        let _ = std::fs::remove_file(&path);
    });
    Ok(())
}

fn send(ssh: &SshSettings, name: &str, exports: &str) -> Result<(), String> {
    let failed = |e: String| format!("Couldn't hand the secrets to {}: {e}", ssh.host);
    let mut child = crate::sshexec::remote_command(ssh, "", "sh", &["-c", &keeping(name)], &[])
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| failed(e.to_string()))?;
    let written = child
        .stdin
        .take()
        .expect("piped")
        .write_all(exports.as_bytes());
    let out = child
        .wait_with_output()
        .map_err(|e| failed(e.to_string()))?;
    if !out.status.success() {
        return Err(failed(String::from_utf8_lossy(&out.stderr).trim().into()));
    }
    written.map_err(|e| failed(e.to_string()))
}

/// What keeps its input in a private file on the host, for a while at most.
fn keeping(name: &str) -> String {
    format!(
        "umask 077; d=\"$HOME/{HOST_FOLDER}\"; f=\"$d/{name}\"; mkdir -p \"$d\" && cat > \"$f\" && {{ (sleep {}; rm -f \"$f\") >/dev/null 2>&1 </dev/null & }}",
        WAITS.as_secs()
    )
}

#[cfg(all(test, unix))]
#[path = "envhand_tests.rs"]
mod tests;
