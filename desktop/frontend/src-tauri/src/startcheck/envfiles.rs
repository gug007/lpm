//! An example env file nobody copied yet, and the settings a project's env
//! files add up to. What those settings hold never leaves this folder of
//! modules: callers get a file's name, or a database's kind and port.
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

const MAX_BYTES: u64 = 256 * 1024;
const EXAMPLE: &[&str] = &["example", "sample", "template", "tmpl", "dist", "defaults"];
/// An example for something other than running the project here.
const ELSEWHERE: &[&str] = &[
    "test",
    "testing",
    "e2e",
    "ci",
    "prod",
    "production",
    "staging",
    "preview",
    "docker",
    "deploy",
];
const NOT_SETTINGS: &[&str] = &[
    "d", "vault", "schema", "keys", "enc", "age", "gpg", "swp", "bak",
];

#[derive(Debug, Clone, PartialEq)]
pub(super) struct Example {
    pub example: PathBuf,
    /// The file it's an example of.
    pub target: PathBuf,
}

fn names(dir: &Path) -> Vec<String> {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut names: Vec<String> = entries
        .flatten()
        .filter_map(|e| e.file_name().into_string().ok())
        .filter(|name| name.to_lowercase().contains("env"))
        .filter(|name| dir.join(name).is_file())
        .collect();
    names.sort();
    names
}

/// The file `name` is an example of: `.env` for `.env.example`, `.env.local`
/// for `.env.local.example`. None when it isn't an example, or not for here.
pub(super) fn target_of(name: &str) -> Option<String> {
    let lower = name.to_lowercase();
    let parts: Vec<&str> = lower
        .split(['.', '-', '_'])
        .filter(|p| !p.is_empty())
        .collect();
    let rest: Vec<&str> = parts
        .iter()
        .copied()
        .filter(|p| !EXAMPLE.contains(p))
        .collect();
    if rest.len() == parts.len() || rest.iter().any(|p| ELSEWHERE.contains(p)) {
        return None;
    }
    match rest[..] {
        ["env"] => Some(".env".into()),
        ["env", kind @ ("local" | "development" | "dev")] => Some(format!(".env.{kind}")),
        ["env", "development", "local"] => Some(".env.development.local".into()),
        _ => None,
    }
}

/// A file that sets the project up already, whatever it's for.
fn is_real(name: &str) -> bool {
    let lower = name.to_lowercase();
    if lower == ".env" || lower == ".envrc" {
        return true;
    }
    lower.strip_prefix(".env.").is_some_and(|rest| {
        rest.split(['.', '-', '_'])
            .all(|p| !EXAMPLE.contains(&p) && !NOT_SETTINGS.contains(&p))
    })
}

/// The example in `dir` with no env file beside it.
pub(super) fn uncopied(dir: &Path) -> Option<Example> {
    let names = names(dir);
    if names.iter().any(|name| is_real(name)) {
        return None;
    }
    names
        .iter()
        .filter_map(|name| {
            Some(Example {
                example: dir.join(name),
                target: dir.join(target_of(name)?),
            })
        })
        .min_by_key(|e| e.target.as_os_str().len())
}

/// Settings in the order tools read them, later ones winning; the example's
/// when there's no env file yet, since that's what a copy of it would set.
pub(super) fn settings(dir: &Path) -> BTreeMap<String, String> {
    let mut out = BTreeMap::new();
    if let Some(found) = uncopied(dir) {
        return read(&found.example);
    }
    for file in [
        ".env",
        ".env.development",
        ".env.local",
        ".env.development.local",
    ] {
        out.extend(read(&dir.join(file)));
    }
    out
}

pub(super) fn read(path: &Path) -> BTreeMap<String, String> {
    if std::fs::metadata(path).map_or(true, |m| !m.is_file() || m.len() > MAX_BYTES) {
        return BTreeMap::new();
    }
    let Ok(text) = std::fs::read_to_string(path) else {
        return BTreeMap::new();
    };
    text.lines()
        .filter_map(|line| {
            let line = line.trim();
            let line = line.strip_prefix("export ").unwrap_or(line);
            let (key, value) = line.split_once('=')?;
            let key = key.trim();
            let plain =
                !key.is_empty() && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '_');
            plain.then(|| (key.to_string(), value_of(value).to_string()))
        })
        .collect()
}

fn value_of(raw: &str) -> &str {
    let raw = raw.trim();
    for quote in ['"', '\''] {
        if let Some(inner) = raw.strip_prefix(quote) {
            return inner.split(quote).next().unwrap_or_default();
        }
    }
    raw.split(" #").next().unwrap_or_default().trim_end()
}

/// Copies the example beside itself, never over a file that's there.
pub(super) fn copy(found: &Example) -> Result<(), String> {
    let bytes = std::fs::read(&found.example).map_err(|e| e.to_string())?;
    let mut file = std::fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&found.target)
        .map_err(|e| e.to_string())?;
    std::io::Write::write_all(&mut file, &bytes).map_err(|e| e.to_string())
}
