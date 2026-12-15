// How a Codex `[mcp_servers.<name>]` table reads as a server definition, and
// how a definition is written back into one, keeping the keys lpm doesn't model.
use super::def::{Def, Transport, Val};
use serde_json::{Map, Value};
use toml_edit::{Array, InlineTable, Item, TableLike};

fn value_json(v: &toml_edit::Value) -> Value {
    match v {
        toml_edit::Value::String(s) => Value::from(s.value().as_str()),
        toml_edit::Value::Integer(i) => Value::from(*i.value()),
        toml_edit::Value::Float(f) => Value::from(*f.value()),
        toml_edit::Value::Boolean(b) => Value::from(*b.value()),
        toml_edit::Value::Datetime(d) => Value::from(d.value().to_string()),
        toml_edit::Value::Array(a) => Value::Array(a.iter().map(value_json).collect()),
        toml_edit::Value::InlineTable(t) => table_json(t),
    }
}

/// A table as JSON, for stamping and copying.
pub fn table_json(t: &dyn TableLike) -> Value {
    let mut m = Map::new();
    for (k, item) in t.iter() {
        let v = match item {
            Item::Value(v) => value_json(v),
            Item::Table(t) => table_json(t),
            Item::ArrayOfTables(a) => Value::Array(a.iter().map(|t| table_json(t)).collect()),
            Item::None => continue,
        };
        m.insert(k.to_string(), v);
    }
    Value::Object(m)
}

pub fn defines(t: &dyn TableLike) -> bool {
    t.contains_key("command") || t.contains_key("url")
}

fn string_of(t: &dyn TableLike, k: &str) -> String {
    t.get(k).and_then(Item::as_str).unwrap_or("").to_string()
}

fn pairs(t: &dyn TableLike, k: &str) -> Vec<(String, String)> {
    t.get(k)
        .and_then(Item::as_table_like)
        .map(|m| {
            m.iter()
                .filter_map(|(k, v)| Some((k.to_string(), v.as_str()?.to_string())))
                .collect()
        })
        .unwrap_or_default()
}

/// What Codex runs for a `[mcp_servers.<name>]` table.
pub fn from_codex(t: &dyn TableLike) -> Result<Def, String> {
    let url = string_of(t, "url");
    let transport = if url.is_empty() {
        Transport::Stdio
    } else {
        Transport::Http
    };
    let mut env: Vec<(String, Val)> = pairs(t, "env")
        .into_iter()
        .map(|(k, v)| (k, Val::Literal(v)))
        .collect();
    if let Some(vars) = t.get("env_vars").and_then(Item::as_array) {
        for var in vars {
            let name = var.as_str().map(str::to_string).or_else(|| {
                var.as_inline_table()?
                    .get("name")?
                    .as_str()
                    .map(str::to_string)
            });
            if let Some(name) = name {
                env.push((name.clone(), Val::Shell(name)));
            }
        }
    }
    let mut headers: Vec<(String, Val)> = Vec::new();
    let bearer = string_of(t, "bearer_token_env_var");
    if !bearer.is_empty() {
        headers.push((
            "Authorization".into(),
            Val::Literal(format!("Bearer ${{{bearer}}}")),
        ));
    }
    headers.extend(
        pairs(t, "http_headers")
            .into_iter()
            .map(|(k, v)| (k, Val::Literal(v))),
    );
    headers.extend(
        pairs(t, "env_http_headers")
            .into_iter()
            .map(|(k, v)| (k, Val::Shell(v))),
    );
    Ok(Def {
        transport,
        command: string_of(t, "command"),
        args: t
            .get("args")
            .and_then(Item::as_array)
            .map(|a| {
                a.iter()
                    .filter_map(|v| v.as_str().map(str::to_string))
                    .collect()
            })
            .unwrap_or_default(),
        url,
        env,
        headers,
    })
}

fn set_map(t: &mut dyn TableLike, key: &str, entries: &[(String, String)]) {
    if entries.is_empty() {
        t.remove(key);
        return;
    }
    if let Some(existing) = t.get_mut(key).and_then(Item::as_table_like_mut) {
        let keys: Vec<String> = existing.iter().map(|(k, _)| k.to_string()).collect();
        for k in keys {
            if !entries.iter().any(|(e, _)| *e == k) {
                existing.remove(&k);
            }
        }
        for (k, v) in entries {
            existing.insert(k, toml_edit::value(v.as_str()));
        }
        return;
    }
    let mut inline = InlineTable::new();
    for (k, v) in entries {
        inline.insert(k, v.as_str().into());
    }
    t.insert(key, toml_edit::value(inline));
}

fn set_list(t: &mut dyn TableLike, key: &str, items: &[String]) {
    let mut a = Array::new();
    for i in items {
        a.push(i.as_str());
    }
    t.insert(key, toml_edit::value(a));
}

/// Why Codex can't hold `def`, if it can't.
pub fn unsupported(def: &Def) -> Option<String> {
    if def.transport == Transport::Sse {
        return Some("Codex doesn't support SSE servers.".into());
    }
    for (k, v) in &def.env {
        if matches!(v, Val::Shell(name) if name != k) {
            return Some(format!("Codex passes a shell variable only under its own name: set {k} from ${k}, or type its value."));
        }
    }
    for (k, v) in &def.headers {
        if let Val::Literal(text) = v {
            if text.contains("${") && bearer_var(k, text).is_none() {
                return Some(format!(
                    "Codex can't fill in part of the {k} header from your shell."
                ));
            }
        }
    }
    None
}

fn bearer_var(key: &str, text: &str) -> Option<String> {
    if !key.eq_ignore_ascii_case("authorization") {
        return None;
    }
    let name = text.strip_prefix("Bearer ${")?.strip_suffix('}')?;
    super::def::is_var_name(name).then(|| name.to_string())
}

/// Writes `def` into a server table, keeping what lpm doesn't model.
pub fn fill(t: &mut dyn TableLike, def: &Def) {
    let literal = |vals: &[(String, Val)]| -> Vec<(String, String)> {
        vals.iter()
            .filter_map(|(k, v)| match v {
                Val::Literal(text) => Some((k.clone(), text.clone())),
                Val::Shell(_) => None,
            })
            .collect()
    };
    match def.transport {
        Transport::Stdio => {
            for k in [
                "url",
                "bearer_token_env_var",
                "http_headers",
                "env_http_headers",
            ] {
                t.remove(k);
            }
            t.insert("command", toml_edit::value(def.command.as_str()));
            if !def.args.is_empty() || t.contains_key("args") {
                set_list(t, "args", &def.args);
            }
            set_map(t, "env", &literal(&def.env));
            let vars: Vec<String> = def
                .env
                .iter()
                .filter_map(|(_, v)| match v {
                    Val::Shell(name) => Some(name.clone()),
                    Val::Literal(_) => None,
                })
                .collect();
            if vars.is_empty() {
                t.remove("env_vars");
            } else {
                set_list(t, "env_vars", &vars);
            }
        }
        Transport::Http | Transport::Sse => {
            for k in ["command", "args", "env", "env_vars", "cwd"] {
                t.remove(k);
            }
            t.insert("url", toml_edit::value(def.url.as_str()));
            let bearer = def.headers.iter().find_map(|(k, v)| match v {
                Val::Literal(text) => bearer_var(k, text),
                Val::Shell(_) => None,
            });
            match &bearer {
                Some(var) => {
                    t.insert("bearer_token_env_var", toml_edit::value(var.as_str()));
                }
                None => {
                    t.remove("bearer_token_env_var");
                }
            }
            let plain: Vec<(String, String)> = literal(&def.headers)
                .into_iter()
                .filter(|(k, v)| bearer_var(k, v).is_none())
                .collect();
            set_map(t, "http_headers", &plain);
            let from_env: Vec<(String, String)> = def
                .headers
                .iter()
                .filter_map(|(k, v)| match v {
                    Val::Shell(name) => Some((k.clone(), name.clone())),
                    Val::Literal(_) => None,
                })
                .collect();
            set_map(t, "env_http_headers", &from_env);
        }
    }
}
