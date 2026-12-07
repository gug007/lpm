//! Services another dev tool's file in the repo already lists: Solo's
//! `solo.yml`, Claude's `.claude/launch.json` and Paradev's
//! `.paradev/config.json` (`.superset/` from before its rename). Offered to the
//! user, never written by themselves: they're the repo's own commands.

use std::collections::{BTreeMap, HashSet};
use std::path::Path;

/// Larger than any hand-written config; Solo refuses a `solo.yml` past this too.
const MAX_BYTES: u64 = 1024 * 1024;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ToolSetup {
    /// Relative to the project root, as the user would look for it.
    pub file: &'static str,
    pub tool: &'static str,
    pub services: Vec<ToolService>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ToolService {
    pub name: String,
    pub cmd: String,
    /// Relative to the project root; empty at the root itself.
    pub cwd: String,
    pub port: Option<u16>,
    pub env: BTreeMap<String, String>,
}

type Reader = fn(&str) -> Vec<ToolService>;

const FILES: &[(&str, &str, Reader)] = &[
    ("solo.yml", "Solo", solo),
    (".claude/launch.json", "Claude", claude_launch),
    (".paradev/config.json", "Paradev", paradev),
    (".superset/config.json", "Paradev", paradev),
];

/// The first of those files in `root` that lists something to run.
pub fn read(root: &Path) -> Option<ToolSetup> {
    FILES.iter().find_map(|&(file, tool, parse)| {
        let path = root.join(file);
        let size = std::fs::metadata(&path).ok()?.len();
        if size > MAX_BYTES {
            return None;
        }
        let mut services = parse(&std::fs::read_to_string(&path).ok()?);
        if services.is_empty() && file.ends_with("config.json") {
            services = paradev_script(root, file);
        }
        (!services.is_empty()).then(|| ToolSetup {
            file,
            tool,
            services: named(services),
        })
    })
}

/// Names safe as config keys, each used once.
fn named(services: Vec<ToolService>) -> Vec<ToolService> {
    let mut taken = HashSet::new();
    services
        .into_iter()
        .map(|mut s| {
            s.name = super::unique(super::sanitize(&s.name), &mut taken);
            s
        })
        .collect()
}

fn service(name: &str, cmd: String, cwd: &str, port: Option<u16>) -> ToolService {
    let cwd = cwd
        .trim()
        .trim_start_matches("${workspaceFolder}")
        .trim_start_matches(['/', '\\'])
        .trim_start_matches("./")
        .trim_end_matches(['/', '\\']);
    ToolService {
        name: name.to_string(),
        port: port.or_else(|| super::port_in_command(&cmd)),
        cmd,
        cwd: if cwd == "." {
            String::new()
        } else {
            cwd.to_string()
        },
        env: BTreeMap::new(),
    }
}

fn env_of(v: Option<&serde_json::Value>) -> BTreeMap<String, String> {
    v.and_then(serde_json::Value::as_object)
        .map(|m| {
            m.iter()
                .filter_map(|(k, v)| {
                    let value = match v {
                        serde_json::Value::String(s) => s.clone(),
                        serde_json::Value::Number(n) => n.to_string(),
                        serde_json::Value::Bool(b) => b.to_string(),
                        _ => return None,
                    };
                    Some((k.clone(), value))
                })
                .collect()
        })
        .unwrap_or_default()
}

/// `processes:` keyed by the name Solo shows, each with a `command`, an
/// optional `working_dir` and `env`, in the file's order.
fn solo(text: &str) -> Vec<ToolService> {
    use serde_norway::Value;
    let Ok(doc) = serde_norway::from_str::<Value>(text) else {
        return vec![];
    };
    let Some(processes) = doc.get("processes").and_then(Value::as_mapping) else {
        return vec![];
    };
    let text_of = |v: &Value| match v {
        Value::String(s) => Some(s.clone()),
        Value::Number(n) => Some(n.to_string()),
        Value::Bool(b) => Some(b.to_string()),
        _ => None,
    };
    processes
        .iter()
        .filter_map(|(name, p)| {
            let cmd = p.get("command")?.as_str()?.trim();
            if cmd.is_empty() {
                return None;
            }
            let cwd = p.get("working_dir").and_then(Value::as_str).unwrap_or("");
            let env = p
                .get("env")
                .and_then(Value::as_mapping)
                .map(|m| {
                    m.iter()
                        .filter_map(|(k, v)| Some((text_of(k)?, text_of(v)?)))
                        .collect()
                })
                .unwrap_or_default();
            Some(ToolService {
                env,
                ..service(&text_of(name)?, cmd.to_string(), cwd, None)
            })
        })
        .collect()
}

/// `configurations:` each running `runtimeExecutable` with `runtimeArgs`, or
/// `node` on a `program` with `args`; one with only a `url` runs nothing.
fn claude_launch(text: &str) -> Vec<ToolService> {
    let Ok(doc) = serde_json::from_str::<serde_json::Value>(&strip_jsonc(text)) else {
        return vec![];
    };
    let Some(configs) = doc.get("configurations").and_then(|c| c.as_array()) else {
        return vec![];
    };
    configs
        .iter()
        .filter_map(|c| {
            let str_of = |k: &str| {
                c.get(k)
                    .and_then(|v| v.as_str())
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
            };
            let words = |k: &str| -> Vec<String> {
                c.get(k)
                    .and_then(|v| v.as_array())
                    .map(|a| {
                        a.iter()
                            .filter_map(|w| w.as_str())
                            .map(shell_word)
                            .collect()
                    })
                    .unwrap_or_default()
            };
            let cmd: Vec<String> = if let Some(exe) = str_of("runtimeExecutable") {
                std::iter::once(shell_word(exe))
                    .chain(words("runtimeArgs"))
                    .collect()
            } else if let Some(program) = str_of("program") {
                ["node".to_string(), shell_word(program)]
                    .into_iter()
                    .chain(words("args"))
                    .collect()
            } else {
                return None;
            };
            let port = c
                .get("port")
                .and_then(|p| p.as_u64())
                .and_then(|p| u16::try_from(p).ok());
            Some(ToolService {
                env: env_of(c.get("env")),
                ..service(
                    str_of("name").unwrap_or("dev"),
                    cmd.join(" "),
                    str_of("cwd").unwrap_or(""),
                    port,
                )
            })
        })
        .collect()
}

/// `run:` the commands Paradev's Run button starts, from `cwd`.
fn paradev(text: &str) -> Vec<ToolService> {
    let Ok(doc) = serde_json::from_str::<serde_json::Value>(&strip_jsonc(text)) else {
        return vec![];
    };
    let cwd = doc.get("cwd").and_then(|c| c.as_str()).unwrap_or("");
    doc.get("run")
        .and_then(|r| r.as_array())
        .map(|run| {
            run.iter()
                .filter_map(|cmd| cmd.as_str().map(str::trim).filter(|c| !c.is_empty()))
                .map(|cmd| service("dev", cmd.to_string(), cwd, None))
                .collect()
        })
        .unwrap_or_default()
}

/// With no `run` commands, Paradev runs the folder's `run.sh`.
fn paradev_script(root: &Path, config: &str) -> Vec<ToolService> {
    let dir = config.trim_end_matches("/config.json");
    let script = format!("{dir}/run.sh");
    if root.join(&script).is_file() {
        vec![service("dev", format!("bash {script}"), "", None)]
    } else {
        vec![]
    }
}

/// An argument as the shell should see it: quoted only when it has to be.
fn shell_word(word: &str) -> String {
    let plain = !word.is_empty()
        && word
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || "-_./:=@%+,".contains(c));
    if plain {
        word.to_string()
    } else {
        crate::config::shell_quote(word)
    }
}

/// JSON with comments, as VS Code-style files allow: `//` and `/* */` dropped,
/// and a comma before a closing bracket.
pub(crate) fn strip_jsonc(text: &str) -> String {
    let uncommented = outside_strings(text, |chars, i, out| match (chars[i], chars.get(i + 1)) {
        ('/', Some('/')) => chars[i..]
            .iter()
            .position(|&c| c == '\n')
            .map_or(chars.len(), |n| i + n),
        ('/', Some('*')) => chars[i + 2..]
            .windows(2)
            .position(|w| w == ['*', '/'])
            .map_or(chars.len(), |n| i + 2 + n + 2),
        (c, _) => {
            out.push(c);
            i + 1
        }
    });
    outside_strings(&uncommented, |chars, i, out| {
        let next = chars[i + 1..].iter().find(|c| !c.is_whitespace());
        if chars[i] != ',' || !matches!(next, Some('}') | Some(']')) {
            out.push(chars[i]);
        }
        i + 1
    })
}

/// Copies `text`, string literals as they are, and hands every other position
/// to `step`, which writes what it keeps and says where to go on from.
fn outside_strings(text: &str, step: impl Fn(&[char], usize, &mut String) -> usize) -> String {
    let chars: Vec<char> = text.chars().collect();
    let mut out = String::with_capacity(text.len());
    let mut i = 0;
    while i < chars.len() {
        if chars[i] != '"' {
            i = step(&chars, i, &mut out);
            continue;
        }
        out.push('"');
        i += 1;
        while i < chars.len() {
            out.push(chars[i]);
            if chars[i] == '\\' && i + 1 < chars.len() {
                out.push(chars[i + 1]);
                i += 2;
                continue;
            }
            i += 1;
            if chars[i - 1] == '"' {
                break;
            }
        }
    }
    out
}

#[cfg(test)]
#[path = "other_tools_tests.rs"]
mod tests;
