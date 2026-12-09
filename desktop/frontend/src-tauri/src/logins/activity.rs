// Who signed in where, and who let them: ~/.lpm/sites/activity.log, one JSON
// line each. Never a password, a key or a code.
use serde::Serialize;
use std::io::Write;

const KEEP_BYTES: u64 = 512 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Entry<'a> {
    pub project: &'a str,
    pub site: &'a str,
    pub agent: &'a str,
    /// "signed_in", "denied", "timeout" or "failed".
    pub result: &'a str,
    /// "always", "mac", "touchId", "phone", "self" or "".
    pub how: &'a str,
    /// Which login: "own" or "shared", "" when none was used.
    pub login: &'a str,
}

#[derive(Serialize)]
struct Line<'a> {
    ts: i64,
    #[serde(flatten)]
    entry: Entry<'a>,
}

pub fn record(entry: Entry) {
    let path = super::root().join("activity.log");
    let Ok(line) = serde_json::to_string(&Line {
        ts: chrono::Utc::now().timestamp(),
        entry,
    }) else {
        return;
    };
    let _ = std::fs::create_dir_all(super::root());
    let _ = crate::fsperm::set_mode(&super::root(), 0o700);
    if std::fs::metadata(&path).is_ok_and(|m| m.len() > KEEP_BYTES) {
        trim(&path);
    }
    let file =
        crate::fsperm::open_mode(std::fs::OpenOptions::new().create(true).append(true), 0o600)
            .open(&path);
    if let Ok(mut file) = file {
        let _ = writeln!(file, "{line}");
    }
}

/// Keeps the newer half.
fn trim(path: &std::path::Path) {
    let Ok(text) = std::fs::read_to_string(path) else {
        return;
    };
    let lines: Vec<&str> = text.lines().collect();
    let kept = lines[lines.len() / 2..].join("\n") + "\n";
    let _ = crate::fsatomic::write(path, kept.as_bytes(), crate::fsatomic::Mode::Exact(0o600));
}
