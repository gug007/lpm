//! Agent CLIs' recent folders: every folder Claude Code has a project entry
//! for (in each config dir lpm knows), the folders Codex threads ran in, and
//! the folders Gemini CLI registered or was trusted in. Recency is the newest
//! conversation each keeps for the folder.
use super::{newest_file, Seen};
use crate::claude_dirs::{self, DirKind};
use serde_json::Value;
use std::path::{Path, PathBuf};

pub(super) fn claude(home: &Path, out: &mut Vec<Seen>) {
    for account in claude_dirs::account_dirs() {
        let file = match account.kind {
            DirKind::Home => home.join(".claude.json"),
            _ => account.dir.join(".claude.json"),
        };
        let Ok(bytes) = std::fs::read(file) else {
            continue;
        };
        for root in object_keys(&bytes, Some("projects"), |_| true) {
            let used_at = newest_file(&claude_dirs::sessions_dir(&account.dir, &root), |name| {
                name.ends_with(".jsonl")
            });
            out.push(Seen {
                path: PathBuf::from(root),
                app: "claude",
                label: "Claude Code".into(),
                used_at,
            });
        }
    }
}

pub(super) fn codex(out: &mut Vec<Seen>) {
    for home in crate::codex_accounts::homes() {
        for (cwd, used_at) in crate::agent_sessions_codex::recent_cwds(&home.dir) {
            out.push(Seen {
                path: PathBuf::from(cwd),
                app: "codex",
                label: "Codex".into(),
                used_at: Some(used_at).filter(|t| *t > 0),
            });
        }
    }
}

pub(super) fn gemini(out: &mut Vec<Seen>) {
    let Some(dir) = crate::agentdirs::gemini_dir() else {
        return;
    };
    let read = |name: &str| std::fs::read(dir.join(name)).unwrap_or_default();
    let mut roots = object_keys(&read("projects.json"), Some("projects"), |_| true);
    roots.extend(object_keys(&read("trustedFolders.json"), None, |v| {
        v.as_str() != Some("DO_NOT_TRUST")
    }));
    roots.sort();
    roots.dedup();
    for root in roots {
        let used_at = crate::agent_sessions_gemini::chats_dirs(dir, &root)
            .iter()
            .filter_map(|chats| newest_file(chats, |name| name.starts_with("session-")))
            .max();
        out.push(Seen {
            path: PathBuf::from(root),
            app: "gemini",
            label: "Gemini CLI".into(),
            used_at,
        });
    }
}

/// The keys of a JSON object (or of its `field` object) whose values `keep`.
pub(crate) fn object_keys(
    bytes: &[u8],
    field: Option<&str>,
    keep: impl Fn(&Value) -> bool,
) -> Vec<String> {
    let Ok(value) = serde_json::from_slice::<Value>(bytes) else {
        return Vec::new();
    };
    let object = match field {
        Some(f) => value.get(f),
        None => Some(&value),
    };
    object
        .and_then(Value::as_object)
        .map(|map| {
            map.iter()
                .filter(|(_, v)| keep(v))
                .map(|(k, _)| k.clone())
                .collect()
        })
        .unwrap_or_default()
}
