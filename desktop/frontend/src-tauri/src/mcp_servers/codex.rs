// Codex's MCP servers: `[mcp_servers.<name>]` tables in `$CODEX_HOME/config.toml`,
// and in a project's `.codex/config.toml`, which Codex reads only in a folder it
// trusts. `enabled = false` switches one off; a project's table holding only
// `enabled` switches a global one off (or on) there. Edited with toml_edit, so
// the user's comments and layout stay.
pub use super::codex_def::unsupported;
use super::codex_def::{defines, fill, from_codex, table_json};
use super::def::{Agent, Def, Scope};
use super::found::{Found, Scan};
use super::places::{shown, Places};
use crate::jsonsplice::{edit_file, Missing};
use std::collections::BTreeMap;
use std::path::Path;
use toml_edit::{DocumentMut, Item, Table, TableLike};

const NEW_USER_TOML: Missing = Missing::Create {
    mode: 0o600,
    empty: "",
};
const NEW_PROJECT_TOML: Missing = Missing::Create {
    mode: 0o644,
    empty: "",
};

fn toml_error(text: &str, e: &toml_edit::TomlError) -> String {
    let line = e
        .span()
        .map(|s| text[..s.start.min(text.len())].matches('\n').count() + 1)
        .unwrap_or(1);
    format!("isn't valid TOML (line {line})")
}

fn parse(text: &str, file: &Path) -> Result<DocumentMut, String> {
    text.parse::<DocumentMut>()
        .map_err(|e| format!("{} {}.", shown(file), toml_error(text, &e)))
}

fn read(path: &Path, errors: &mut Vec<String>) -> Option<DocumentMut> {
    let text = std::fs::read_to_string(path).ok()?;
    parse(&text, path).map_err(|e| errors.push(e)).ok()
}

fn enabled(t: &dyn TableLike) -> Option<bool> {
    t.get("enabled").and_then(Item::as_bool)
}

fn servers(doc: &DocumentMut) -> Vec<(String, &dyn TableLike)> {
    doc.get("mcp_servers")
        .and_then(Item::as_table_like)
        .map(|s| {
            s.iter()
                .filter_map(|(k, v)| Some((k.to_string(), v.as_table_like()?)))
                .collect()
        })
        .unwrap_or_default()
}

fn trusts(doc: &DocumentMut, keys: &[String]) -> bool {
    let Some(projects) = doc.get("projects").and_then(Item::as_table_like) else {
        return false;
    };
    keys.iter().any(|k| {
        projects
            .get(k)
            .and_then(Item::as_table_like)
            .and_then(|p| p.get("trust_level"))
            .and_then(Item::as_str)
            == Some("trusted")
    })
}

fn found(name: String, scope: Scope, path: &Path, t: &dyn TableLike) -> Found {
    Found {
        def: from_codex(t),
        raw: table_json(t),
        name,
        agent: Agent::Codex,
        scope,
        account: String::new(),
        path: path.to_path_buf(),
        on: enabled(t).unwrap_or(true),
        per_project: scope == Scope::Project,
        pending: false,
        rejected: false,
        override_path: None,
        problem: None,
    }
}

pub fn scan(places: &Places, out: &mut Scan) {
    let mut list = Vec::new();
    let user = places.codex_user();
    if let Some(file) = &user {
        if let Some(doc) = read(file, &mut out.errors) {
            out.codex_trusted = trusts(&doc, &places.keys);
            for (name, t) in servers(&doc) {
                if defines(t) {
                    list.push(found(name, Scope::User, file, t));
                }
            }
        }
    }
    if let Some(file) = places.codex_project() {
        if let Some(doc) = read(&file, &mut out.errors) {
            for (name, t) in servers(&doc) {
                if defines(t) {
                    let mut f = found(name, Scope::Project, &file, t);
                    if !out.codex_trusted {
                        f.problem = Some("Codex reads this project's settings only once you trust the folder in Codex.".into());
                    }
                    list.push(f);
                } else if let (Some(on), true) = (enabled(t), out.codex_trusted) {
                    if let Some(g) = list
                        .iter_mut()
                        .find(|g| g.scope == Scope::User && g.name == name)
                    {
                        g.on = on;
                        g.per_project = true;
                        g.override_path = Some(file.clone());
                    }
                }
            }
        }
    }
    out.found.extend(list);
}

fn check(current: Option<&dyn TableLike>, expected: Option<&String>) -> Result<(), String> {
    let now = current.map(|t| super::def::fingerprint(&table_json(t)));
    if now.as_ref() == expected {
        return Ok(());
    }
    Err("modified".into())
}

fn servers_mut(doc: &mut DocumentMut) -> Result<&mut dyn TableLike, String> {
    let item = doc.entry("mcp_servers").or_insert_with(|| {
        let mut t = Table::new();
        t.set_implicit(true);
        Item::Table(t)
    });
    item.as_table_like_mut()
        .ok_or_else(|| "mcp_servers isn't a table".to_string())
}

fn file_for(scope: Scope, places: &Places) -> Result<(std::path::PathBuf, Missing), String> {
    match scope {
        Scope::User => places
            .codex_user()
            .map(|f| (f, NEW_USER_TOML))
            .ok_or_else(|| "Codex's settings folder couldn't be found.".into()),
        Scope::Project => places
            .codex_project()
            .map(|f| (f, NEW_PROJECT_TOML))
            .ok_or_else(|| "Open a project to add a server to it.".into()),
        Scope::Local => Err("Codex has no servers kept just for you in one project.".into()),
    }
}

fn edit(
    file: &Path,
    missing: Missing,
    change: impl Fn(&mut DocumentMut) -> Result<bool, String>,
) -> Result<(), String> {
    edit_file(file, missing, |text| {
        let mut doc = parse(text, file)?;
        if !change(&mut doc)? {
            return Ok(None);
        }
        Ok(Some(doc.to_string()))
    })
    .map(|_| ())
    .map_err(|e| match e.as_str() {
        "kept changing while it was being updated" | "couldn't be read" | "couldn't be written" => {
            format!("{} {e}.", shown(file))
        }
        _ => e,
    })
}

pub fn upsert(
    places: &Places,
    scope: Scope,
    name: &str,
    def: &Def,
    base: &BTreeMap<String, String>,
) -> Result<(), String> {
    if let Some(why) = unsupported(def) {
        return Err(why);
    }
    let (file, missing) = file_for(scope, places)?;
    let id = super::found::source_id(Agent::Codex, scope, "");
    edit(&file, missing, |doc| {
        let servers = servers_mut(doc)?;
        let current = servers
            .get(name)
            .and_then(Item::as_table_like)
            .filter(|t| defines(*t));
        check(current, base.get(&id))?;
        if !servers.contains_key(name) {
            servers.insert(name, Item::Table(Table::new()));
        }
        let t = servers
            .get_mut(name)
            .and_then(Item::as_table_like_mut)
            .ok_or_else(|| format!("{name} isn't a table in {}", shown(&file)))?;
        fill(t, def);
        Ok(true)
    })
}

pub fn remove(found: &Found, expected: Option<&String>) -> Result<(), String> {
    edit(&found.path, Missing::Skip, |doc| {
        let servers = servers_mut(doc)?;
        check(
            servers.get(&found.name).and_then(Item::as_table_like),
            expected,
        )?;
        Ok(servers.remove(&found.name).is_some())
    })
}

/// Switches a server on or off where its switch is: a global one's project
/// setting when the project has one, else its own `enabled`.
pub fn set_enabled(found: &Found, on: bool) -> Result<(), String> {
    let overriding = found.override_path.is_some();
    let file = found
        .override_path
        .clone()
        .unwrap_or_else(|| found.path.clone());
    edit(&file, Missing::Skip, |doc| {
        let servers = servers_mut(doc)?;
        let Some(t) = servers
            .get_mut(&found.name)
            .and_then(Item::as_table_like_mut)
        else {
            return Err("modified".into());
        };
        if overriding {
            t.insert("enabled", toml_edit::value(on));
        } else if on {
            if t.remove("enabled").is_none() {
                return Ok(false);
            }
        } else {
            t.insert("enabled", toml_edit::value(false));
        }
        Ok(true)
    })
}
