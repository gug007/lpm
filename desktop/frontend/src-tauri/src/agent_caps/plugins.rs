//! Plugins and hooks — the two capability kinds lpm reports but never touches.
//!
//! A plugin bundles skills, commands, subagents, hooks and MCP servers behind
//! one enable flag, so a disabled plugin silently takes all of them with it.
//! Hooks are read-only on purpose: `src-tauri/src/hooks/` and
//! `claude_statusline/` already own three marked regions in
//! `~/.claude/settings.json`, and a second writer would fight lpm's own features.

use super::mcp::{from_plugin_json, read_json, str_array};
use super::{AgentCapabilities, AgentCapability};
use super::{KIND_HOOK, KIND_PLUGIN};
use serde_json::Value;
use std::path::{Path, PathBuf};

/// `(plugin@marketplace, installPath, enabled)` for every installed plugin, as
/// the project at `root` sees it. The enable flag travels with the install
/// because everything a plugin ships is gated behind it — a caller that
/// enumerates its skills without the flag reports them as loading when they do
/// not.
pub fn installed_plugins(home: &Path, root: Option<&Path>) -> Vec<(String, PathBuf, bool)> {
    let Some(json) = read_json(&home.join(".claude/plugins/installed_plugins.json")) else {
        return Vec::new();
    };
    let Some(map) = json.get("plugins").and_then(Value::as_object) else {
        return Vec::new();
    };
    let settings = plugin_settings(home, root);
    map.iter()
        .filter_map(|(name, installs)| {
            let path = install_for(installs, root)?.get("installPath")?.as_str()?;
            let on = plugin_enabled(&settings, name);
            Some((name.clone(), PathBuf::from(path), on))
        })
        .collect()
}

/// The settings files that can turn a plugin on or off, strongest first: the
/// project's own answer beats the user's.
fn plugin_settings(home: &Path, root: Option<&Path>) -> Vec<Value> {
    let project = root.map(|r| r.join(".claude"));
    project
        .iter()
        .flat_map(|dir| [dir.join("settings.local.json"), dir.join("settings.json")])
        .chain([home.join(".claude/settings.json")])
        .filter_map(|path| read_json(&path))
        .collect()
}

/// Of a plugin's installs, the one made for this project, else the one made for
/// every project.
fn install_for<'a>(installs: &'a Value, root: Option<&Path>) -> Option<&'a Value> {
    let installs = installs.as_array()?;
    let project = |i: &Value| i.get("projectPath").and_then(Value::as_str).map(PathBuf::from);
    installs
        .iter()
        .find(|i| project(i).zip(root).is_some_and(|(p, r)| same_dir(&p, r)))
        .or_else(|| installs.iter().find(|i| project(i).is_none()))
        .or_else(|| installs.first())
}

fn same_dir(a: &Path, b: &Path) -> bool {
    a == b || matches!((a.canonicalize(), b.canonicalize()), (Ok(a), Ok(b)) if a == b)
}

fn plugin_enabled(settings: &[Value], name: &str) -> bool {
    settings
        .iter()
        .find_map(|s| plugin_flag(s, name))
        .unwrap_or(false)
}

/// `enabledPlugins` ships as an object map of `name -> bool`. An array of names
/// is accepted too, because being wrong here silently reports every plugin as
/// disabled — the exact failure this pane exists to catch.
fn plugin_flag(settings: &Value, name: &str) -> Option<bool> {
    let field = settings.get("enabledPlugins")?;
    match field.as_object() {
        Some(map) => map.get(name).and_then(Value::as_bool),
        None => str_array(Some(field))
            .iter()
            .any(|e| e == name)
            .then_some(true),
    }
}

fn claude_plugins(home: &Path, root: Option<&Path>, out: &mut AgentCapabilities) {
    for (name, install_path, on) in installed_plugins(home, root) {
        let marketplace = name
            .split_once('@')
            .map(|(_, m)| m.to_string())
            .unwrap_or_default();
        let mut cap = AgentCapability::new("claude", KIND_PLUGIN, "user", &name);
        cap.path = install_path.to_string_lossy().into_owned();
        cap.enabled = on;
        cap.detail = marketplace;
        // No description: enabled/disabled is what the row's state mark already
        // says, and what the plugin actually contributes is counted from the
        // items it shipped, which only the front end has in one place.
        out.items.push(cap);

        // A plugin's own servers, which `claude mcp list` prints as
        // `plugin:<plugin>:<server>`. They are a large share of the tools an
        // agent actually loads, and appear in no other config file.
        let short = name.split('@').next().unwrap_or(&name).to_string();
        let plugin_mcp = install_path.join(".mcp.json");
        let Some(json) = read_json(&plugin_mcp) else {
            continue;
        };
        for mut server in from_plugin_json(&json, &plugin_mcp.to_string_lossy()) {
            server.name = format!("plugin:{short}:{}", server.name);
            server.id = format!("claude:mcp:plugin:{}", server.name);
            server.detail = name.clone();
            server.enabled = on;
            if !on {
                server.problem = format!("{name} is not enabled, so this server never starts");
                server.blocking = true;
            }
            out.items.push(server);
        }
    }
}

/// Hooks are listed, never edited: `src-tauri/src/hooks/` and `claude_statusline/`
/// already own three marked regions in this same file, and a second writer would
/// fight them.
fn claude_hooks(home: &Path, root: Option<&Path>, out: &mut AgentCapabilities) {
    let mut files = vec![(home.join(".claude").join("settings.json"), "user")];
    if let Some(root) = root {
        files.push((root.join(".claude").join("settings.json"), "project"));
        files.push((root.join(".claude").join("settings.local.json"), "local"));
    }
    for (path, scope) in files {
        let Some(hooks) = read_json(&path).and_then(|j| j.get("hooks").cloned()) else {
            continue;
        };
        let Some(events) = hooks.as_object() else {
            continue;
        };
        for (event, matchers) in events {
            let count = matchers.as_array().map(Vec::len).unwrap_or(0);
            let lpm_owned = matchers.to_string().contains("lpm-hook");
            let mut cap = AgentCapability::new("claude", KIND_HOOK, scope, event);
            cap.path = path.to_string_lossy().into_owned();
            cap.detail = if lpm_owned {
                "installed by lpm".into()
            } else {
                String::new()
            };
            cap.description = format!("{count} matcher{}", if count == 1 { "" } else { "s" });
            out.items.push(cap);
        }
    }
}

pub fn scan(home: &Path, root: Option<&Path>, out: &mut AgentCapabilities) {
    claude_plugins(home, root, out);
    claude_hooks(home, root, out);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn enabled_plugins_reads_the_object_map_it_actually_ships_as() {
        let settings = serde_json::json!({
            "enabledPlugins": { "figma@official": true, "old@official": false }
        });
        let settings = [settings];
        assert!(plugin_enabled(&settings, "figma@official"));
        assert!(!plugin_enabled(&settings, "old@official"));
        assert!(!plugin_enabled(&settings, "absent@official"));
    }

    #[test]
    fn an_array_of_names_is_accepted_too() {
        let settings = [serde_json::json!({ "enabledPlugins": ["figma@official"] })];
        assert!(plugin_enabled(&settings, "figma@official"));
        assert!(!plugin_enabled(&settings, "other@official"));
    }

    #[test]
    fn missing_settings_disables_rather_than_panicking() {
        assert!(!plugin_enabled(&[], "figma@official"));
        assert!(!plugin_enabled(
            &[serde_json::json!({})],
            "figma@official"
        ));
    }

    #[test]
    fn a_plugin_installed_for_one_project_is_on_there_and_only_there() {
        let tmp = tempfile::tempdir().unwrap();
        let home = tmp.path().join("home");
        let shop = tmp.path().join("shop");
        let docs = tmp.path().join("docs");
        let write = |path: PathBuf, value: Value| {
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            std::fs::write(path, value.to_string()).unwrap();
        };
        std::fs::create_dir_all(&docs).unwrap();
        write(
            shop.join(".claude/settings.json"),
            serde_json::json!({ "enabledPlugins": { "kit@team": true } }),
        );
        write(
            home.join(".claude/plugins/installed_plugins.json"),
            serde_json::json!({ "plugins": { "kit@team": [
                { "scope": "user", "installPath": "/kit/1" },
                { "scope": "project", "projectPath": shop, "installPath": "/kit/2" }
            ] } }),
        );
        let seen = |root: Option<&Path>| installed_plugins(&home, root).remove(0);
        assert_eq!(
            seen(Some(&shop)),
            ("kit@team".into(), PathBuf::from("/kit/2"), true)
        );
        assert_eq!(
            seen(Some(&docs)),
            ("kit@team".into(), PathBuf::from("/kit/1"), false)
        );
        assert!(!seen(None).2);
    }

    #[test]
    fn a_projects_own_answer_beats_the_users() {
        let tmp = tempfile::tempdir().unwrap();
        let (home, root) = (tmp.path().join("home"), tmp.path().join("shop"));
        let set = |path: PathBuf, on: bool| {
            std::fs::create_dir_all(path.parent().unwrap()).unwrap();
            let value = serde_json::json!({ "enabledPlugins": { "kit@team": on } });
            std::fs::write(path, value.to_string()).unwrap();
        };
        let on = || plugin_enabled(&plugin_settings(&home, Some(&root)), "kit@team");
        set(home.join(".claude/settings.json"), true);
        assert!(on());
        set(root.join(".claude/settings.json"), false);
        assert!(!on());
        set(root.join(".claude/settings.local.json"), true);
        assert!(on());
    }

    #[test]
    fn a_plugin_mcp_file_parses_wrapped_or_flat() {
        let wrapped = serde_json::json!({
            "mcpServers": { "figma": { "type": "http", "url": "https://mcp.figma.com/mcp" } }
        });
        let flat = serde_json::json!({
            "context7": { "command": "npx", "args": ["-y", "@upstash/context7-mcp"] }
        });
        assert_eq!(from_plugin_json(&wrapped, "/p/.mcp.json")[0].name, "figma");
        assert_eq!(from_plugin_json(&flat, "/p/.mcp.json")[0].name, "context7");
    }

    #[test]
    fn a_flat_file_ignores_keys_that_are_not_server_definitions() {
        let noise = serde_json::json!({ "$schema": "https://example/schema.json", "version": 2 });
        assert!(from_plugin_json(&noise, "/p/.mcp.json").is_empty());
    }
}
