//! Editors' recent folders. VS Code and its forks keep a `workspaceStorage`
//! folder per opened folder, whose `state.vscdb` is written while it is open;
//! JetBrains IDEs list projects with timestamps in `recentProjects.xml`. Both
//! live in the platform's config folder (Application Support, ~/.config,
//! %APPDATA%).
use super::{modified_ms, Seen};
use serde_json::Value;
use std::path::{Path, PathBuf};

const VSCODE_FAMILY: [(&str, &str, &str); 5] = [
    ("Cursor", "cursor", "Cursor"),
    ("Code", "vscode", "VS Code"),
    ("Code - Insiders", "vscode", "VS Code Insiders"),
    ("Windsurf", "windsurf", "Windsurf"),
    ("VSCodium", "vscodium", "VSCodium"),
];

pub(super) fn vscode_family(out: &mut Vec<Seen>) {
    let Some(base) = dirs::config_dir() else {
        return;
    };
    for (dir, app, label) in VSCODE_FAMILY {
        let Ok(entries) = std::fs::read_dir(base.join(dir).join("User").join("workspaceStorage"))
        else {
            continue;
        };
        for entry in entries.flatten() {
            let workspace = entry.path();
            let Some(path) = std::fs::read(workspace.join("workspace.json"))
                .ok()
                .and_then(|bytes| workspace_folder(&bytes))
            else {
                continue;
            };
            out.push(Seen {
                path,
                app,
                label: label.to_string(),
                used_at: modified_ms(&workspace.join("state.vscdb"))
                    .or_else(|| modified_ms(&workspace)),
            });
        }
    }
}

/// The local folder a `workspace.json` names; nothing for a multi-root
/// workspace file or a remote folder.
pub(crate) fn workspace_folder(bytes: &[u8]) -> Option<PathBuf> {
    let value: Value = serde_json::from_slice(bytes).ok()?;
    file_uri_path(value.get("folder")?.as_str()?, cfg!(windows)).map(PathBuf::from)
}

/// `file:///Users/me/app` as a path; on Windows `file:///c%3A/me/app` is
/// `c:\me/app` before normalizing. Other schemes and hosts aren't local.
pub(crate) fn file_uri_path(uri: &str, windows: bool) -> Option<String> {
    let rest = uri.strip_prefix("file://")?;
    if !rest.starts_with('/') {
        return None;
    }
    let decoded = urlencoding::decode(rest).ok()?.into_owned();
    if !windows {
        return Some(decoded);
    }
    let drive = decoded.trim_start_matches('/');
    let bytes = drive.as_bytes();
    (bytes.len() >= 2 && bytes[0].is_ascii_alphabetic() && bytes[1] == b':')
        .then(|| drive.replace('/', "\\"))
}

pub(super) fn jetbrains(home: &Path, out: &mut Vec<Seen>) {
    let Some(base) = dirs::config_dir().map(|d| d.join("JetBrains")) else {
        return;
    };
    let Ok(entries) = std::fs::read_dir(base) else {
        return;
    };
    for entry in entries.flatten() {
        let Some(label) = jetbrains_label(&entry.file_name().to_string_lossy()) else {
            continue;
        };
        let Ok(xml) =
            std::fs::read_to_string(entry.path().join("options").join("recentProjects.xml"))
        else {
            continue;
        };
        for (path, used_at) in recent_projects(&xml, home) {
            out.push(Seen {
                path,
                app: "jetbrains",
                label: label.clone(),
                used_at,
            });
        }
    }
}

/// The IDE a config folder like `WebStorm2024.3` belongs to; nothing for the
/// unversioned folders JetBrains keeps beside them.
pub(crate) fn jetbrains_label(folder: &str) -> Option<String> {
    let product: String = folder.chars().take_while(|c| !c.is_ascii_digit()).collect();
    if product.is_empty() || product.len() == folder.len() {
        return None;
    }
    Some(
        match product.as_str() {
            "IntelliJIdea" | "IdeaIC" => "IntelliJ IDEA",
            "PyCharmCE" => "PyCharm",
            other => other,
        }
        .to_string(),
    )
}

/// Each project in a `recentProjects.xml`, with when it was last brought to
/// the front (or else opened).
pub(crate) fn recent_projects(xml: &str, home: &Path) -> Vec<(PathBuf, Option<i64>)> {
    const KEY: &str = "<entry key=\"";
    let home = home.to_string_lossy();
    let mut out = Vec::new();
    let mut rest = xml;
    while let Some(at) = rest.find(KEY) {
        rest = &rest[at + KEY.len()..];
        let Some(end) = rest.find('"') else {
            break;
        };
        let key = unescape(&rest[..end]).replace("$USER_HOME$", &home);
        let block_end = rest.find("</entry>").unwrap_or(rest.len());
        let block = &rest[..block_end];
        let used_at = ["activationTimestamp", "projectOpenTimestamp"]
            .iter()
            .find_map(|name| {
                option_value(block, name)?
                    .parse::<i64>()
                    .ok()
                    .filter(|v| *v > 0)
            });
        out.push((PathBuf::from(key), used_at));
        rest = &rest[block_end..];
    }
    out
}

fn option_value<'a>(block: &'a str, name: &str) -> Option<&'a str> {
    let marker = format!("name=\"{name}\" value=\"");
    let start = block.find(&marker)? + marker.len();
    let len = block[start..].find('"')?;
    Some(&block[start..start + len])
}

fn unescape(text: &str) -> String {
    text.replace("&quot;", "\"")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&amp;", "&")
}
