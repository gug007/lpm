// What the edit form loads and sends back. A value written in a file goes to
// the form only as "there is one" (never its text); the form sends it back as
// null to keep it, or a new value to replace it.
use super::def::{shareable, Agent, Def, Group, Scope, Transport, Val};
use super::found::Found;
use super::list::{main_def, row_key};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fmt;

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FormEntry {
    pub key: String,
    /// The value when it isn't secret (it reads from the shell in part), else null.
    pub value: Option<String>,
    /// The shell variable it's read from, when that's all it is.
    pub from_shell: Option<String>,
    /// A value is written in the file and kept from the form.
    pub hidden: bool,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Form {
    pub key: String,
    pub name: String,
    pub group: Group,
    /// Claude Code keeps it for this person alone (local scope).
    pub private: bool,
    pub transport: Transport,
    pub command: String,
    pub args: Vec<String>,
    pub url: String,
    pub env: Vec<FormEntry>,
    pub headers: Vec<FormEntry>,
    pub agents: Vec<Agent>,
    /// Each definition's stamp as loaded, by source id, for telling on save
    /// whether someone changed it since.
    pub base: BTreeMap<String, String>,
    /// The definition as `.mcp.json` JSON, its written values swapped for
    /// `${KEY}` references.
    pub json: String,
}

fn entries(vals: &[(String, Val)]) -> Vec<FormEntry> {
    vals.iter()
        .map(|(k, v)| match v {
            Val::Shell(name) => FormEntry {
                key: k.clone(),
                value: None,
                from_shell: Some(name.clone()),
                hidden: false,
            },
            Val::Literal(text) if text.contains("${") => FormEntry {
                key: k.clone(),
                value: Some(text.clone()),
                from_shell: None,
                hidden: false,
            },
            Val::Literal(_) => FormEntry {
                key: k.clone(),
                value: None,
                from_shell: None,
                hidden: true,
            },
        })
        .collect()
}

pub fn form(sources: &[&Found]) -> Result<Form, String> {
    let Some(main) = main_def(sources) else {
        return Err("lpm can't edit this kind of server; open its file to change it.".into());
    };
    let def = main.def.as_ref().map_err(Clone::clone)?;
    let mut agents: Vec<Agent> = sources.iter().map(|f| f.agent).collect();
    agents.sort();
    agents.dedup();
    let group = main.scope.group();
    let json = crate::jsonsplice::Json::Object(vec![(
        "mcpServers".into(),
        crate::jsonsplice::Json::Object(vec![(main.name.clone(), shareable(def))]),
    )]);
    Ok(Form {
        key: row_key(group, &main.name),
        name: main.name.clone(),
        group,
        private: sources.iter().any(|f| f.scope == Scope::Local),
        transport: def.transport,
        command: def.command.clone(),
        args: def.args.clone(),
        url: def.url.clone(),
        env: entries(&def.env),
        headers: entries(&def.headers),
        agents,
        base: sources.iter().map(|f| (f.id(), f.fingerprint())).collect(),
        json: json.pretty(),
    })
}

#[derive(Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct EntryInput {
    pub key: String,
    /// A new value, or null to keep the one there (under `was`, else `key`).
    pub value: Option<String>,
    pub from_shell: Option<String>,
    #[serde(default)]
    pub was: Option<String>,
}

impl fmt::Debug for EntryInput {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        f.debug_struct("EntryInput")
            .field("key", &self.key)
            .field("value", &self.value.as_ref().map(|_| "<hidden>"))
            .field("from_shell", &self.from_shell)
            .field("was", &self.was)
            .finish()
    }
}

#[derive(Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ServerInput {
    pub name: String,
    /// The row it replaces, None for a new server.
    pub previous: Option<String>,
    pub group: Group,
    #[serde(default)]
    pub private: bool,
    pub transport: Transport,
    #[serde(default)]
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default)]
    pub url: String,
    #[serde(default)]
    pub env: Vec<EntryInput>,
    #[serde(default)]
    pub headers: Vec<EntryInput>,
    pub agents: Vec<Agent>,
    #[serde(default)]
    pub base: BTreeMap<String, String>,
}

fn is_header_name(k: &str) -> bool {
    !k.is_empty()
        && k.chars()
            .all(|c| c.is_ascii_alphanumeric() || "!#$%&'*+-.^_`|~".contains(c))
}

fn values(
    entries: &[EntryInput],
    old: &[(String, Val)],
    what: &str,
    valid_key: fn(&str) -> bool,
) -> Result<Vec<(String, Val)>, String> {
    let mut out: Vec<(String, Val)> = Vec::new();
    for e in entries {
        let key = e.key.trim();
        if key.is_empty() && e.value.as_deref().unwrap_or("").is_empty() && e.from_shell.is_none() {
            continue;
        }
        if !valid_key(key) {
            return Err(format!("{key:?} can't be the name of {what}."));
        }
        if out.iter().any(|(k, _)| k.eq_ignore_ascii_case(key)) {
            return Err(format!("{key} is there twice."));
        }
        let val = if let Some(var) = &e.from_shell {
            let var = var.trim();
            if !super::def::is_var_name(var) {
                return Err(format!(
                    "{var:?} isn't a variable name; use letters, digits and _."
                ));
            }
            Val::Shell(var.to_string())
        } else if let Some(text) = &e.value {
            Val::parse(text)
        } else {
            let was = e.was.as_deref().unwrap_or(key);
            old.iter()
                .find(|(k, _)| k == was)
                .map(|(_, v)| v.clone())
                .ok_or_else(|| format!("Type a value for {key}."))?
        };
        out.push((key.to_string(), val));
    }
    Ok(out)
}

/// The definition the form describes, with kept values filled in from `old`.
pub fn build(input: &ServerInput, old: Option<&Def>) -> Result<Def, String> {
    let no_vals: Vec<(String, Val)> = Vec::new();
    let old_env = old.map(|d| &d.env).unwrap_or(&no_vals);
    let old_headers = old.map(|d| &d.headers).unwrap_or(&no_vals);
    let def = match input.transport {
        Transport::Stdio => {
            let command = input.command.trim();
            if command.is_empty() {
                return Err("Type the command that starts the server.".into());
            }
            if command.contains('\n') || input.args.iter().any(|a| a.contains('\n')) {
                return Err("Put each argument on a line of its own.".into());
            }
            Def {
                transport: Transport::Stdio,
                command: command.to_string(),
                args: input.args.clone(),
                url: String::new(),
                env: values(
                    &input.env,
                    old_env,
                    "an environment variable",
                    super::def::is_var_name,
                )?,
                headers: Vec::new(),
            }
        }
        transport => {
            let url = input.url.trim();
            if !(url.starts_with("https://") || url.starts_with("http://"))
                || url.contains(char::is_whitespace)
            {
                return Err("Type the server's address, starting with https://.".into());
            }
            Def {
                transport,
                command: String::new(),
                args: Vec::new(),
                url: url.to_string(),
                env: Vec::new(),
                headers: values(&input.headers, old_headers, "a header", is_header_name)?,
            }
        }
    };
    Ok(def)
}
