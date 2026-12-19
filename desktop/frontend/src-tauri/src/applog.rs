// lpm's own log. What the app prints to stderr (a warning, an error, a panic's
// message) is lost when Finder or Explorer starts it, so a release build started
// that way appends it to ~/.lpm/logs/desktop.log, where support can show its
// last lines. Started from a terminal, it stays in the terminal. The file is
// written straight through stderr, with no thread or pipe that could ever hold
// up a write, and set aside once it outgrows MAX_LOG: at launch, and every
// TRIM_EVERY while the app runs.
use std::fs::{self, File, OpenOptions};
use std::io::{IsTerminal, Write};
use std::path::PathBuf;
use std::time::Duration;

const MAX_LOG: u64 = 1024 * 1024;
const TAIL_BYTES: u64 = 256 * 1024;
const TRIM_EVERY: Duration = Duration::from_secs(15 * 60);

fn path() -> PathBuf {
    crate::config::lpm_dir().join("logs").join("desktop.log")
}

fn too_big(path: &std::path::Path) -> bool {
    fs::metadata(path).is_ok_and(|m| m.len() > MAX_LOG)
}

pub fn start() {
    if cfg!(debug_assertions) || crate::sys::headless() || std::io::stderr().is_terminal() {
        return;
    }
    let path = path();
    if path
        .parent()
        .is_none_or(|dir| fs::create_dir_all(dir).is_err())
    {
        return;
    }
    // Nothing has it open yet, so it's set aside whole.
    if too_big(&path) {
        let _ = fs::rename(&path, path.with_extension("old.log"));
    }
    let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&path) else {
        return;
    };
    let _ = writeln!(
        file,
        "--- lpm {} started {} ---",
        crate::updates::current_version(),
        chrono::Local::now().format("%Y-%m-%d %H:%M:%S")
    );
    redirect_stderr(file);
    std::thread::spawn(|| loop {
        std::thread::sleep(TRIM_EVERY);
        trim();
    });
}

#[cfg(unix)]
fn redirect_stderr(file: File) {
    use std::os::fd::AsRawFd;
    unsafe {
        libc::dup2(file.as_raw_fd(), libc::STDERR_FILENO);
    }
}

// Rust asks Windows for the stderr handle on every write, so setting it here
// reaches every later eprintln. The handle stays open for the app's life.
#[cfg(windows)]
fn redirect_stderr(file: File) {
    use std::os::windows::io::IntoRawHandle;
    use windows_sys::Win32::System::Console::{SetStdHandle, STD_ERROR_HANDLE};
    unsafe {
        SetStdHandle(STD_ERROR_HANDLE, file.into_raw_handle() as _);
    }
}

/// Keeps the log under MAX_LOG while stderr has it open, its last stretch set
/// aside. Every writer appends, so the next line lands at the start of the
/// emptied file.
fn trim() {
    let path = path();
    if !too_big(&path) {
        return;
    }
    let _ = fs::copy(&path, path.with_extension("old.log"));
    if let Ok(file) = OpenOptions::new().write(true).open(&path) {
        let _ = file.set_len(0);
    }
}

/// The log's last `lines` lines, oldest first; empty when nothing was logged.
#[tauri::command(async)]
pub fn read_app_log(lines: usize) -> String {
    tail(&path(), lines)
}

/// Another log's last `lines` lines, such as one dropped on a support chat.
#[tauri::command(async)]
pub fn read_log_file(path: String, lines: usize) -> String {
    tail(std::path::Path::new(&path), lines)
}

fn tail(path: &std::path::Path, lines: usize) -> String {
    let text = crate::jobs::read_log_tail(path, TAIL_BYTES);
    let all: Vec<&str> = text.lines().collect();
    all[all.len().saturating_sub(lines)..].join("\n")
}

#[cfg(test)]
mod tests {
    use super::{tail, TAIL_BYTES};

    #[test]
    fn reads_the_last_whole_lines() {
        let dir = std::env::temp_dir().join(format!("lpm-applog-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let log = dir.join("desktop.log");
        assert_eq!(tail(&log, 5), "");
        let line = "x".repeat(99);
        let lines = (TAIL_BYTES as usize / 100) * 2;
        let body: String = (0..lines).map(|n| format!("{n:05}{line}\n")).collect();
        std::fs::write(&log, body).unwrap();
        let last = tail(&log, 3);
        let want: Vec<String> = (lines - 3..lines)
            .map(|n| format!("{n:05}{line}"))
            .collect();
        assert_eq!(last, want.join("\n"));
        let every = tail(&log, usize::MAX);
        assert!(every.lines().all(|l| l.len() == 104));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
