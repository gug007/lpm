// One MCP server's definition as every agent means it, apart from how each
// writes it down: how it's reached, and its environment or headers. A value is
// either read from the agent's shell environment or written in the file as is;
// a written one may be an API key, so nothing here ever prints it.
use crate::jsonsplice::Json;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fmt;
use std::sync::OnceLock;

#[derive(Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize, Debug, PartialOrd, Ord)]
#[serde(rename_all = "lowercase")]
pub enum Agent {
    Claude,
    Codex,
}

impl Agent {
    pub fn id(self) -> &'static str {
        match self {
            Agent::Claude => "claude",
            Agent::Codex => "codex",
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Agent::Claude => "Claude Code",
            Agent::Codex => "Codex",
        }
    }
}

/// Where a definition is kept: `User` for every project, `Local` for one
/// project in the person's own Claude settings, `Project` in the project's
/// folder, usually committed with it.
#[derive(Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Scope {
    User,
    Local,
    Project,
}

impl Scope {
    pub fn id(self) -> &'static str {
        match self {
            Scope::User => "user",
            Scope::Local => "local",
            Scope::Project => "project",
        }
    }

    pub fn group(self) -> Group {
        match self {
            Scope::User => Group::Global,
            Scope::Local | Scope::Project => Group::Project,
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Group {
    Project,
    Global,
}

impl Group {
    pub fn id(self) -> &'static str {
        match self {
            Group::Project => "project",
            Group::Global => "global",
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Debug)]
#[serde(rename_all = "lowercase")]
pub enum Transport {
    Stdio,
    Http,
    Sse,
}

/// An environment variable's or header's value.
#[derive(Clone, PartialEq)]
pub enum Val {
    /// The agent's own environment variable of this name, `${NAME}`.
    Shell(String),
    /// Written in the file as it is.
    Literal(String),
}

impl Val {
    /// `${NAME}` alone reads as the variable; anything else is the text itself.
    pub fn parse(text: &str) -> Val {
        match text.strip_prefix("${").and_then(|t| t.strip_suffix('}')) {
            Some(name) if is_var_name(name) => Val::Shell(name.to_string()),
            _ => Val::Literal(text.to_string()),
        }
    }

    pub fn text(&self) -> String {
        match self {
            Val::Shell(name) => format!("${{{name}}}"),
            Val::Literal(text) => text.clone(),
        }
    }

    /// Whether the value is in the file itself, rather than taken from the
    /// environment where the agent runs.
    pub fn is_literal(&self) -> bool {
        matches!(self, Val::Literal(text) if !text.contains("${"))
    }
}

impl fmt::Debug for Val {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        match self {
            Val::Shell(name) => write!(f, "Shell({name})"),
            Val::Literal(_) => f.write_str("Literal(<hidden>)"),
        }
    }
}

#[derive(Clone, PartialEq, Debug)]
pub struct Def {
    pub transport: Transport,
    pub command: String,
    pub args: Vec<String>,
    pub url: String,
    pub env: Vec<(String, Val)>,
    pub headers: Vec<(String, Val)>,
}

pub fn is_var_name(name: &str) -> bool {
    let mut chars = name.chars();
    chars
        .next()
        .is_some_and(|c| c.is_ascii_alphabetic() || c == '_')
        && chars.all(|c| c.is_ascii_alphanumeric() || c == '_')
}

/// A name every agent accepts as a key and a tool prefix.
pub fn is_server_name(name: &str) -> bool {
    !name.is_empty()
        && name.len() <= 64
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

fn str_list(v: Option<&Value>) -> Vec<String> {
    v.and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

fn val_map(v: Option<&Value>) -> Vec<(String, Val)> {
    v.and_then(Value::as_object)
        .map(|m| {
            m.iter()
                .map(|(k, v)| {
                    let text = v
                        .as_str()
                        .map(str::to_string)
                        .unwrap_or_else(|| v.to_string());
                    (k.clone(), Val::parse(&text))
                })
                .collect()
        })
        .unwrap_or_default()
}

/// A Claude Code (`.mcp.json` / `.claude.json`) definition, or why lpm can't
/// edit it.
pub fn from_claude(def: &Value) -> Result<Def, String> {
    let Some(obj) = def.as_object() else {
        return Err("isn't an object".into());
    };
    let kind = obj.get("type").and_then(Value::as_str);
    let has_url = obj.get("url").and_then(Value::as_str).is_some();
    let transport = match kind {
        Some("stdio") => Transport::Stdio,
        Some("http") | Some("streamable-http") => Transport::Http,
        Some("sse") => Transport::Sse,
        None if has_url => Transport::Http,
        None => Transport::Stdio,
        Some(other) => return Err(format!("lpm can't edit a {other} server")),
    };
    let text = |k: &str| obj.get(k).and_then(Value::as_str).unwrap_or("").to_string();
    Ok(Def {
        transport,
        command: text("command"),
        args: str_list(obj.get("args")),
        url: text("url"),
        env: val_map(obj.get("env")),
        headers: val_map(obj.get("headers")),
    })
}

fn val_object(vals: &[(String, Val)]) -> Json {
    Json::Object(
        vals.iter()
            .map(|(k, v)| (k.clone(), Json::Plain(Value::String(v.text()))))
            .collect(),
    )
}

/// The members Claude Code reads for `def`, in the order `claude mcp add`
/// writes them, and the ones a definition of another kind would have that this
/// one must not keep.
pub fn claude_members(def: &Def) -> (Vec<(&'static str, Json)>, &'static [&'static str]) {
    match def.transport {
        Transport::Stdio => (
            vec![
                ("type", json!("stdio").into()),
                ("command", json!(def.command).into()),
                ("args", json!(def.args).into()),
                ("env", val_object(&def.env)),
            ],
            &["url", "headers"],
        ),
        Transport::Http | Transport::Sse => {
            let kind = if def.transport == Transport::Http {
                "http"
            } else {
                "sse"
            };
            let mut members = vec![("type", json!(kind).into()), ("url", json!(def.url).into())];
            if !def.headers.is_empty() {
                members.push(("headers", val_object(&def.headers)));
            }
            (members, &["command", "args", "env", "headers"])
        }
    }
}

/// A whole new Claude Code definition.
pub fn to_claude(def: &Def) -> Json {
    let (members, _) = claude_members(def);
    Json::Object(
        members
            .into_iter()
            .map(|(k, v)| (k.to_string(), v))
            .collect(),
    )
}

/// `to_claude` with every value written in the file swapped for a `${KEY}`
/// reference, so a copied definition carries no secret.
pub fn shareable(def: &Def) -> Json {
    let hide = |vals: &[(String, Val)]| -> Vec<(String, Val)> {
        vals.iter()
            .map(|(k, v)| {
                let safe = if v.is_literal() {
                    let var: String = k
                        .chars()
                        .map(|c| {
                            if c.is_ascii_alphanumeric() {
                                c.to_ascii_uppercase()
                            } else {
                                '_'
                            }
                        })
                        .collect();
                    Val::Shell(var)
                } else {
                    v.clone()
                };
                (k.clone(), safe)
            })
            .collect()
    };
    to_claude(&Def {
        env: hide(&def.env),
        headers: hide(&def.headers),
        ..def.clone()
    })
}

/// The one-line summary a row shows: the command line, or the URL.
pub fn detail(def: &Def) -> String {
    match def.transport {
        Transport::Stdio => std::iter::once(def.command.as_str())
            .chain(def.args.iter().map(String::as_str))
            .collect::<Vec<_>>()
            .join(" ")
            .trim()
            .to_string(),
        Transport::Http | Transport::Sse => def.url.clone(),
    }
}

/// The first key holding a secret-looking value written in the file.
pub fn literal_secret(def: &Def) -> Option<String> {
    const SECRETISH: [&str; 8] = [
        "key",
        "token",
        "secret",
        "pass",
        "auth",
        "credential",
        "cookie",
        "pat",
    ];
    def.env
        .iter()
        .chain(def.headers.iter())
        .find(|(k, v)| {
            let lower = k.to_lowercase();
            v.is_literal()
                && matches!(v, Val::Literal(t) if t.len() >= 8)
                && SECRETISH.iter().any(|s| lower.contains(s))
        })
        .map(|(k, _)| k.clone())
}

/// An opaque stamp of a definition as it was read, for telling later whether
/// someone changed it. Keyed with a secret of this run, so it gives away
/// nothing about the values in it.
pub fn fingerprint(raw: &Value) -> String {
    use sha2::{Digest, Sha256};
    static KEY: OnceLock<[u8; 32]> = OnceLock::new();
    let key = KEY.get_or_init(|| {
        let mut k = [0u8; 32];
        let _ = getrandom::fill(&mut k);
        k
    });
    let mut h = Sha256::new();
    h.update(key);
    h.update(raw.to_string().as_bytes());
    hex::encode(&h.finalize()[..12])
}
