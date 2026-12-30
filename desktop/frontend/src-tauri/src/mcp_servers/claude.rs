// Claude Code's MCP servers. User servers sit in each account's `.claude.json`
// under `mcpServers`, local ones under `projects[<folder>].mcpServers`, and
// project ones in the folder's `.mcp.json`. A server is switched off in one
// folder by naming it in that folder's `disabledMcpServers` (what `/mcp`
// writes); a `.mcp.json` server also waits until it's allowed, through
// `enabledMcpjsonServers` in the folder's `.claude/settings.local.json`.
use super::def::{claude_members, from_claude, to_claude, Agent, Def, Scope};
use super::found::{Found, Scan};
use super::places::{shown, Places};
use crate::jsonsplice::{edit_file, json_error, splice, Edit, Json, Missing};
use serde_json::Value;
use std::collections::{BTreeMap, HashSet};
use std::path::Path;

const DISABLED: &str = "disabledMcpServers";
const APPROVED: &str = "enabledMcpjsonServers";
const REJECTED: &str = "disabledMcpjsonServers";
const APPROVE_ALL: &str = "enableAllProjectMcpServers";
const NEW_JSON: Missing = Missing::Create {
    mode: 0o644,
    empty: "{}\n",
};
const NEW_ACCOUNT_JSON: Missing = Missing::Create {
    mode: 0o600,
    empty: "{}\n",
};

fn read(path: &Path, errors: &mut Vec<String>) -> Option<Value> {
    let text = std::fs::read_to_string(path).ok()?;
    match serde_json::from_str::<Value>(&text) {
        Ok(v) if v.is_object() => Some(v),
        Ok(_) => {
            errors.push(format!("{} isn't a JSON object.", shown(path)));
            None
        }
        Err(e) => {
            errors.push(format!("{} {}.", shown(path), json_error(&e)));
            None
        }
    }
}

fn str_set(v: Option<&Value>) -> HashSet<String> {
    v.and_then(Value::as_array)
        .map(|a| {
            a.iter()
                .filter_map(Value::as_str)
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default()
}

/// Every spelling of the project present in a `.claude.json`'s `projects`.
fn present_keys<'a>(json: &'a Value, keys: &'a [String]) -> impl Iterator<Item = &'a String> + 'a {
    keys.iter().filter(move |k| {
        json.get("projects")
            .and_then(|p| p.get(k.as_str()))
            .is_some()
    })
}

fn project_entry<'a>(json: &'a Value, keys: &[String]) -> Option<&'a Value> {
    keys.iter()
        .find_map(|k| json.get("projects")?.get(k.as_str()))
}

fn servers(json: &Value) -> Vec<(String, Value)> {
    json.get("mcpServers")
        .and_then(Value::as_object)
        .map(|m| m.iter().map(|(k, v)| (k.clone(), v.clone())).collect())
        .unwrap_or_default()
}

fn found(name: String, scope: Scope, account: &str, path: &Path, raw: Value) -> Found {
    Found {
        def: from_claude(&raw),
        name,
        agent: Agent::Claude,
        scope,
        account: account.to_string(),
        path: path.to_path_buf(),
        raw,
        on: true,
        per_project: false,
        pending: false,
        rejected: false,
        override_path: None,
        problem: None,
    }
}

struct Approvals {
    approved: HashSet<String>,
    rejected: HashSet<String>,
    all: bool,
}

fn approvals(places: &Places, errors: &mut Vec<String>) -> Approvals {
    let mut a = Approvals {
        approved: HashSet::new(),
        rejected: HashSet::new(),
        all: false,
    };
    for file in places.claude_settings() {
        let Some(json) = read(&file, errors) else {
            continue;
        };
        a.approved.extend(str_set(json.get(APPROVED)));
        a.rejected.extend(str_set(json.get(REJECTED)));
        a.all |= json.get(APPROVE_ALL).and_then(Value::as_bool) == Some(true);
    }
    a
}

pub fn scan(places: &Places, out: &mut Scan) {
    let open = places.root.is_some();
    let mut disabled = HashSet::new();
    let mut list = Vec::new();
    for (account, file) in &places.claude_accounts {
        let Some(json) = read(file, &mut out.errors) else {
            continue;
        };
        for (name, raw) in servers(&json) {
            list.push(found(name, Scope::User, account, file, raw));
        }
        let Some(entry) = project_entry(&json, &places.keys) else {
            continue;
        };
        for (name, raw) in servers(entry) {
            list.push(found(name, Scope::Local, account, file, raw));
        }
        for key in present_keys(&json, &places.keys) {
            disabled.extend(str_set(json["projects"][key.as_str()].get(DISABLED)));
        }
        out.claude_trusted |=
            entry.get("hasTrustDialogAccepted").and_then(Value::as_bool) == Some(true);
    }
    if let Some(file) = places.mcp_json() {
        if let Some(json) = read(&file, &mut out.errors) {
            for (name, raw) in servers(&json) {
                list.push(found(name, Scope::Project, "", &file, raw));
            }
        }
    }
    let ok = approvals(places, &mut out.errors);
    for f in &mut list {
        f.per_project = open;
        if f.scope == Scope::Project {
            f.rejected = ok.rejected.contains(&f.name);
            f.pending = f.rejected || !(ok.all || ok.approved.contains(&f.name));
            if f.pending {
                f.problem = Some(if f.rejected {
                    "Turned down for this project in Claude Code. Switch it on to allow it.".into()
                } else {
                    "Waiting to be allowed in Claude Code. Switch it on to allow it.".into()
                });
            }
        }
        f.on = !f.pending && !(open && disabled.contains(&f.name));
    }
    out.found.extend(list);
}

/// The definition's place inside its file.
fn def_path(scope: Scope, key: Option<&str>, name: &str) -> Vec<String> {
    match (scope, key) {
        (Scope::Local, Some(key)) => vec![
            "projects".into(),
            key.into(),
            "mcpServers".into(),
            name.into(),
        ],
        _ => vec!["mcpServers".into(), name.into()],
    }
}

fn at<'a>(json: &'a Value, path: &[String]) -> Option<&'a Value> {
    path.iter().try_fold(json, |v, k| v.get(k.as_str()))
}

fn parse(text: &str, file: &Path) -> Result<Value, String> {
    serde_json::from_str(text).map_err(|e| format!("{} {}.", shown(file), json_error(&e)))
}

/// Refuses unless what's at the definition's place is what the form loaded:
/// `expected` is its stamp then, None when there was nothing there.
pub fn check(current: Option<&Value>, expected: Option<&String>) -> Result<(), String> {
    let now = current.map(super::def::fingerprint);
    if now.as_ref() == expected {
        return Ok(());
    }
    Err("modified".into())
}

/// The members to change in a definition that's already there, leaving what
/// lpm doesn't model as it is; a whole one when there's none.
fn def_edits(path: &[String], current: Option<&Value>, def: &Def) -> Vec<Edit> {
    let Some(obj) = current.and_then(Value::as_object) else {
        return vec![Edit {
            path: path.to_vec(),
            value: Some(to_claude(def)),
        }];
    };
    let (members, drop) = claude_members(def);
    let member = |k: &str| {
        let mut p = path.to_vec();
        p.push(k.to_string());
        p
    };
    let mut edits = Vec::new();
    for (k, v) in &members {
        let implied = match (*k, v) {
            ("type", Json::Plain(v)) => v == "stdio" && obj.get("url").is_none(),
            ("args", Json::Plain(v)) => v.as_array().is_some_and(Vec::is_empty),
            ("env", Json::Object(m)) => m.is_empty(),
            _ => false,
        };
        if implied && !obj.contains_key(*k) {
            continue;
        }
        edits.push(Edit {
            path: member(k),
            value: Some(v.clone()),
        });
    }
    for k in drop {
        if obj.contains_key(*k) && !members.iter().any(|(m, _)| m == k) {
            edits.push(Edit {
                path: member(k),
                value: None,
            });
        }
    }
    edits
}

/// The key the project is filed under in this `.claude.json`: the spelling
/// already there, else the one Claude Code will look for.
fn key_in<'a>(text: &str, places: &'a Places) -> Option<&'a str> {
    let json: Value = serde_json::from_str(text).ok()?;
    places
        .keys
        .iter()
        .find(|k| {
            json.get("projects")
                .and_then(|p| p.get(k.as_str()))
                .is_some()
        })
        .map(String::as_str)
        .or_else(|| places.new_key())
}

fn missing_for(scope: Scope, places: &Places) -> Missing {
    match scope {
        Scope::Project => NEW_JSON,
        _ if places.claude_accounts.len() == 1 => NEW_ACCOUNT_JSON,
        _ => Missing::Skip,
    }
}

/// Every file a definition in `scope` is written to, with the login it's for.
fn files_for(scope: Scope, places: &Places) -> Result<Vec<(String, std::path::PathBuf)>, String> {
    match scope {
        Scope::Project => places
            .mcp_json()
            .map(|f| vec![(String::new(), f)])
            .ok_or_else(|| "Open a project to add a server to it.".into()),
        Scope::Local if places.root.is_none() => {
            Err("Open a project to add a server to it.".into())
        }
        _ => Ok(places.claude_accounts.clone()),
    }
}

/// Writes `def` as `name` in `scope`, in every account's file for user and
/// local scope. `base` holds the stamps the form loaded, by source id.
pub fn upsert(
    places: &Places,
    scope: Scope,
    name: &str,
    def: &Def,
    base: &BTreeMap<String, String>,
) -> Result<(), String> {
    for (account, file) in files_for(scope, places)? {
        let id = super::found::source_id(Agent::Claude, scope, &account);
        edit_file(&file, missing_for(scope, places), |text| {
            let json = parse(text, &file)?;
            let path = def_path(scope, key_in(text, places), name);
            let current = at(&json, &path);
            check(current, base.get(&id))?;
            splice(text, &def_edits(&path, current, def))
                .map_err(|e| format!("{} {e}.", shown(&file)))
        })
        .map_err(|e| named_error(e, &file))?;
    }
    Ok(())
}

/// Takes `found`'s definition out of its file, if it's still as loaded.
pub fn remove(places: &Places, found: &Found, expected: Option<&String>) -> Result<(), String> {
    let file = found.path.clone();
    edit_file(&file, Missing::Skip, |text| {
        let json = parse(text, &file)?;
        let key = (found.scope == Scope::Local)
            .then(|| key_in(text, places))
            .flatten();
        let path = def_path(found.scope, key, &found.name);
        let current = at(&json, &path);
        check(current, expected)?;
        splice(text, &[Edit { path, value: None }]).map_err(|e| format!("{} {e}.", shown(&file)))
    })
    .map(|_| ())
    .map_err(|e| named_error(e, &file))
}

fn named_error(e: String, file: &Path) -> String {
    match e.as_str() {
        "modified" => e,
        "kept changing while it was being updated" | "couldn't be read" | "couldn't be written" => {
            format!("{} {e}.", shown(file))
        }
        _ => e,
    }
}

/// Switches `name` off (or back on) in this project for every account.
pub fn set_disabled(places: &Places, name: &str, off: bool) -> Result<(), String> {
    if places.root.is_none() {
        return Err("Open a project to switch a server off there.".into());
    }
    for (_, file) in &places.claude_accounts {
        edit_file(file, missing_for(Scope::User, places), |text| {
            let json = parse(text, file)?;
            let mut keys: Vec<String> = present_keys(&json, &places.keys).cloned().collect();
            if keys.is_empty() {
                if !off {
                    return Ok(None);
                }
                keys.extend(places.new_key().map(str::to_string));
            }
            let edits: Vec<Edit> = keys
                .iter()
                .filter_map(|key| {
                    let list = json["projects"][key.as_str()].get(DISABLED);
                    let mut names: Vec<String> = list
                        .and_then(Value::as_array)
                        .map(|a| {
                            a.iter()
                                .filter_map(Value::as_str)
                                .map(str::to_string)
                                .collect()
                        })
                        .unwrap_or_default();
                    let had = names.iter().any(|n| n == name);
                    if had == off {
                        return None;
                    }
                    if off {
                        names.push(name.to_string());
                    } else {
                        names.retain(|n| n != name);
                    }
                    Some(Edit::set(&["projects", key, DISABLED], Value::from(names)))
                })
                .collect();
            splice(text, &edits).map_err(|e| format!("{} {e}.", shown(file)))
        })
        .map_err(|e| named_error(e, file))?;
    }
    Ok(())
}

/// Lets Claude Code start the project's `name`, as answering yes to its
/// question would.
pub fn approve(places: &Places, name: &str) -> Result<(), String> {
    let Some(file) = places.claude_local_settings() else {
        return Ok(());
    };
    edit_file(&file, NEW_JSON, |text| {
        let json = parse(text, &file)?;
        let mut ok: Vec<Value> = json
            .get(APPROVED)
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        let mut no: Vec<Value> = json
            .get(REJECTED)
            .and_then(Value::as_array)
            .cloned()
            .unwrap_or_default();
        let mut edits = Vec::new();
        if !ok.iter().any(|v| v == name) {
            ok.push(Value::from(name));
            edits.push(Edit::set(&[APPROVED], Value::Array(ok)));
        }
        if no.iter().any(|v| v == name) {
            no.retain(|v| v != name);
            edits.push(Edit::set(&[REJECTED], Value::Array(no)));
        }
        splice(text, &edits).map_err(|e| format!("{} {e}.", shown(&file)))
    })
    .map(|_| ())
    .map_err(|e| named_error(e, &file))
}
