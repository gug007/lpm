//! Which service of a folder's compose file publishes a port here.
use serde_norway::Value;
use std::path::Path;

const FILES: &[&str] = &[
    "compose.yaml",
    "compose.yml",
    "docker-compose.yaml",
    "docker-compose.yml",
];
const OVERRIDES: &[&str] = &[
    "compose.override.yaml",
    "compose.override.yml",
    "docker-compose.override.yaml",
    "docker-compose.override.yml",
];

#[derive(Debug, PartialEq)]
pub(super) enum Published {
    /// By this service, which starts on its own with `docker compose up -d`.
    By(String),
    No,
    /// The file leans on something this doesn't read.
    Unsure,
}

pub(super) fn exists(dir: &Path) -> bool {
    FILES.iter().any(|f| dir.join(f).is_file())
}

pub(super) fn publisher(dir: &Path, port: u16) -> Published {
    let Some(main) = FILES.iter().map(|f| dir.join(f)).find(|f| f.is_file()) else {
        return Published::No;
    };
    let mut unsure = false;
    let others = OVERRIDES
        .iter()
        .map(|f| dir.join(f))
        .filter(|f| f.is_file());
    for file in std::iter::once(main).chain(others) {
        let doc = std::fs::read_to_string(&file)
            .ok()
            .and_then(|text| serde_norway::from_str::<Value>(&text).ok());
        let Some(doc) = doc else {
            return Published::Unsure;
        };
        unsure |= doc.get("include").is_some();
        let services = doc.get("services").and_then(Value::as_mapping);
        for (name, service) in services.into_iter().flatten() {
            unsure |= service.get("extends").is_some();
            let host_network = service.get("network_mode").and_then(Value::as_str) == Some("host");
            unsure |= host_network;
            let ports = service.get("ports").and_then(Value::as_sequence);
            for entry in ports.into_iter().flatten() {
                match host_port(entry) {
                    Some(Some(p)) if p == port => {
                        return match (name.as_str(), service.get("profiles")) {
                            (Some(name), None) => Published::By(name.to_string()),
                            _ => Published::Unsure,
                        }
                    }
                    Some(_) => {}
                    None => unsure = true,
                }
            }
        }
    }
    if unsure {
        Published::Unsure
    } else {
        Published::No
    }
}

/// The port an entry opens on this machine. `Some(None)` for one Docker picks;
/// None when a setting decides, or it's a range.
fn host_port(entry: &Value) -> Option<Option<u16>> {
    if let Some(published) = entry.get("published") {
        return match published {
            Value::Number(n) => Some(u16::try_from(n.as_u64()?).ok()),
            Value::String(s) => Some(Some(default_of(s)?.parse().ok()?)),
            _ => None,
        };
    }
    if entry.is_mapping() || entry.is_number() {
        return Some(None);
    }
    let text = entry.as_str()?;
    let text = text.split('/').next()?;
    let parts = split_parts(text);
    match parts[..] {
        [_] => Some(None),
        [.., host, _] => Some(Some(default_of(host)?.parse().ok()?)),
        [] => None,
    }
}

/// `5432` out of `5432` or `${DB_PORT:-5432}`. One set to something else in an
/// env file isn't followed, so a setting without a default is unknown.
fn default_of(text: &str) -> Option<&str> {
    let Some(inner) = text.strip_prefix("${") else {
        return Some(text);
    };
    inner.strip_suffix('}')?.split_once(":-").map(|(_, d)| d)
}

/// Split at the colons outside `${…}`.
fn split_parts(text: &str) -> Vec<&str> {
    let (mut parts, mut start, mut depth) = (Vec::new(), 0, 0);
    for (at, c) in text.char_indices() {
        match c {
            '{' => depth += 1,
            '}' => depth -= 1,
            ':' if depth == 0 => {
                parts.push(&text[start..at]);
                start = at + 1;
            }
            _ => {}
        }
    }
    parts.push(&text[start..]);
    parts
}
